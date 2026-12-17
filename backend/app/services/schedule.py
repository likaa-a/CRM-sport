from datetime import timedelta, datetime, time
from zoneinfo import ZoneInfo
from sqlalchemy import select, func, or_
from fastapi import HTTPException
from app import models as m
from app.services.access import get, tenant_ref, audit


def enroll(db,user,group_id,data):
    group=get(db,user,m.Group,group_id)
    student=get(db,user,m.Student,data.student_id)
    if group.status!='active' or student.status!='active':
        raise HTTPException(409,'Группа и ученик должны быть активны')
    link=db.scalar(select(m.GroupStudent).where(m.GroupStudent.group_id==group_id,m.GroupStudent.student_id==student.id))
    count=db.scalar(select(func.count()).select_from(m.GroupStudent).where(m.GroupStudent.group_id==group_id,m.GroupStudent.status=='active'))
    if not data.waitlist and (not link or link.status!='active') and count>=group.capacity:
        raise HTTPException(409,'В группе нет свободных мест. Добавьте ученика в лист ожидания')
    if data.transfer_from and not data.waitlist:
        tenant_ref(db,user,m.Group,data.transfer_from)
        old=db.scalar(select(m.GroupStudent).where(m.GroupStudent.group_id==data.transfer_from,m.GroupStudent.student_id==student.id))
        if old:
            old.status='transferred'
    if not link:
        link=m.GroupStudent(organization_id=user.organization_id,group_id=group_id,student_id=student.id)
        db.add(link)
    link.status='waiting' if data.waitlist else 'active'
    db.flush()
    audit(db,user,'enroll' if not data.waitlist else 'waitlist','groups',group_id,{'student_id':student.id})
    return link


def check_conflict(db,user,values,exclude=None):
    if values['ends_at']<=values['starts_at']:
        raise HTTPException(422,'Окончание должно быть позже начала')
    if (values['ends_at']-values['starts_at']).total_seconds()>86400:
        raise HTTPException(422,'Занятие не может длиться больше суток')
    for key,model in [('group_id',m.Group),('coach_id',m.Coach),('hall_id',m.Hall)]:
        tenant_ref(db,user,model,values[key])
    q=select(m.TrainingSession).where(m.TrainingSession.organization_id==user.organization_id,m.TrainingSession.status!='cancelled',m.TrainingSession.starts_at<values['ends_at'],m.TrainingSession.ends_at>values['starts_at'],or_(m.TrainingSession.group_id==values['group_id'],m.TrainingSession.coach_id==values['coach_id'],m.TrainingSession.hall_id==values['hall_id']))
    if exclude:
        q=q.where(m.TrainingSession.id.not_in(exclude))
    conflict=db.scalar(q)
    if conflict:
        occupied=[label for key,label in [('coach_id','тренер'),('hall_id','зал'),('group_id','группа')]
                  if getattr(conflict,key)==values[key]]
        when=values['starts_at'].strftime('%d.%m.%Y %H:%M')
        raise HTTPException(409,f"{when} · Время занято ({', '.join(occupied)}). Выберите другое время или измените назначение")


def schedule(db,user,data):
    values=data.model_dump(exclude={'repeat_weeks'})
    org=db.get(m.Organization,user.organization_id)
    zone=ZoneInfo(org.timezone)
    start=data.starts_at.astimezone(zone)
    end=data.ends_at.astimezone(zone)
    recurring=None
    if data.repeat_weeks>1:
        recurring=m.RecurringSchedule(organization_id=user.organization_id,group_id=data.group_id,weekday=start.weekday(),local_time=start.strftime('%H:%M'),duration_minutes=int((end-start).total_seconds()/60),until_date=(start+timedelta(weeks=data.repeat_weeks-1)).date())
        db.add(recurring)
        db.flush()
    rows=[]
    for week in range(data.repeat_weeks):
        current={**values,'starts_at':start+timedelta(weeks=week),'ends_at':end+timedelta(weeks=week)}
        check_conflict(db,user,current)
        row=m.TrainingSession(organization_id=user.organization_id,recurring_id=recurring.id if recurring else None,**current)
        db.add(row)
        db.flush()
        rows.append(row)
        audit(db,user,'create','schedule',row.id)
    return rows


def notify_group(db,user,group_id,title,body):
    recipients=set(db.scalars(select(m.Parent.user_id).join(m.ParentStudent,m.Parent.id==m.ParentStudent.parent_id).join(m.GroupStudent,m.ParentStudent.student_id==m.GroupStudent.student_id).where(m.GroupStudent.group_id==group_id,m.GroupStudent.status=='active',m.Parent.user_id.is_not(None))))
    coach=db.scalar(select(m.Coach).join(m.Group,m.Group.coach_id==m.Coach.id).where(m.Group.id==group_id))
    if coach and coach.user_id:
        recipients.add(coach.user_id)
    for uid in recipients:
        db.add(m.Notification(organization_id=user.organization_id,user_id=uid,title=title,body=body))


def reschedule(db,user,id,data,scope):
    anchor=get(db,user,m.TrainingSession,id)
    if anchor.status=='cancelled':
        raise HTTPException(409,'Отменённое занятие нельзя переносить')
    series=None
    rows=[anchor]
    if scope!='one':
        if not anchor.recurring_id:
            raise HTTPException(422,'Тренировка не входит в серию')
        series=tenant_ref(db,user,m.RecurringSchedule,anchor.recurring_id)
        q=select(m.TrainingSession).where(m.TrainingSession.organization_id==user.organization_id,
            m.TrainingSession.recurring_id==series.id,m.TrainingSession.status!='cancelled')
        if scope=='future':
            q=q.where(m.TrainingSession.starts_at>=anchor.starts_at)
        rows=list(db.scalars(q.order_by(m.TrainingSession.starts_at)))
    ids=[r.id for r in rows]
    if db.scalar(select(m.Attendance.id).where(m.Attendance.session_id.in_(ids))):
        raise HTTPException(409,'Есть занятия с отметками посещаемости. Выберите только ещё не отмеченные занятия')
    zone=ZoneInfo(db.get(m.Organization,user.organization_id).timezone)
    start,end=data.starts_at.astimezone(zone),data.ends_at.astimezone(zone)
    shift=start-anchor.starts_at.astimezone(zone)
    duration=end-start
    changes=[]
    for row in rows:
        target=row.starts_at.astimezone(zone)+shift
        values=dict(starts_at=target,ends_at=target+duration)
        for key in ('group_id','coach_id','hall_id','note'):
            new=getattr(data,key)
            values[key]=new if row is anchor or new!=getattr(anchor,key) else getattr(row,key)
        check_conflict(db,user,values,ids)
        changes.append((row,values))
    for (_,left),(_,right) in zip(changes,changes[1:]):
        if left['ends_at']>right['starts_at']:
            raise HTTPException(409,'После переноса занятия серии пересекаются')
    if series:
        if scope=='future':
            last=db.scalar(select(func.max(m.TrainingSession.starts_at)).where(
                m.TrainingSession.recurring_id==series.id,m.TrainingSession.starts_at<anchor.starts_at))
            if last:
                series.until_date=last.astimezone(zone).date()
                series=m.RecurringSchedule(organization_id=user.organization_id)
                db.add(series)
        series.group_id=data.group_id
        series.weekday=start.weekday()
        series.local_time=start.strftime('%H:%M')
        series.duration_minutes=int(duration.total_seconds()/60)
        series.until_date=changes[-1][1]['starts_at'].date()
        db.flush()
    groups=set()
    for row,values in changes:
        groups.update([row.group_id,values['group_id']])
        previous={k:str(getattr(row,k)) for k in values}
        for key,value in values.items():
            setattr(row,key,value)
        if series:
            row.recurring_id=series.id
        audit(db,user,'reschedule','schedule',row.id,{'scope':scope,'previous':previous,
              'new':{k:str(v) for k,v in values.items()}})
    for gid in groups:
        notify_group(db,user,gid,'Расписание изменено','Проверьте дату, время и тренера в расписании.')
    return anchor
