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
        q=q.where(m.TrainingSession.id!=exclude)
    if db.scalar(q):
        raise HTTPException(409,'В это время тренер, зал или группа уже заняты')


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
