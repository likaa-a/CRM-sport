import csv
import io
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo
from fastapi import APIRouter, Request, Depends, HTTPException, Query
from fastapi.responses import Response
from sqlalchemy import select, func
from sqlalchemy.orm import Session
from app.core.db import get_db
from app.core.security import current_user, require
from app import models as m
from app.services.access import scoped, serialize
from app.services.billing import debt

router=APIRouter(tags=['Аналитика'])

@router.get('/analytics')
def analytics(start: date | None=None,end: date | None=None,user=Depends(current_user),db: Session=Depends(get_db, scope='function')):
    zone=ZoneInfo(db.get(m.Organization,user.organization_id).timezone)
    today=m.now().astimezone(zone).date()
    start=start or today.replace(day=1)
    end=end or today
    if end<start or (end-start).days>366:
        raise HTTPException(422,'Выберите период не более года')
    begin=datetime.combine(start,time.min,zone)
    finish=datetime.combine(end+timedelta(days=1),time.min,zone)
    def rows(model):
        return db.scalars(scoped(db,user,model)).all()
    students=rows(m.Student)
    groups=rows(m.Group)
    schedule=rows(m.TrainingSession) if user.role!='ACCOUNTANT' else []
    attendance=rows(m.Attendance) if user.role!='ACCOUNTANT' else []
    sessions={x.id:x for x in schedule}
    period_att=[x for x in attendance if x.session_id in sessions and begin<=sessions[x.session_id].starts_at<finish]
    present=sum(x.status in {'present','late'} for x in period_att)
    payments=rows(m.Payment) if user.role in {'ADMIN','ACCOUNTANT','PARENT'} else []
    refunds=rows(m.Refund) if user.role in {'ADMIN','ACCOUNTANT','PARENT'} else []
    apps=rows(m.Application) if user.role=='ADMIN' else []
    period_pay=[p for p in payments if begin<=p.created_at<finish]
    period_ref=[r for r in refunds if begin<=r.created_at<finish]
    series=[]
    day=start
    while day<=end:
        marked=[a for a in period_att if sessions[a.session_id].starts_at.astimezone(zone).date()==day]
        series.append({'date':day.isoformat(),'marked':len(marked),'attendance':round(100*sum(a.status in {'present','late'} for a in marked)/len(marked),1) if marked else 0,'revenue':str(sum((p.amount for p in period_pay if p.created_at.astimezone(zone).date()==day),Decimal(0))-sum((r.amount for r in period_ref if r.created_at.astimezone(zone).date()==day),Decimal(0))),'applications':sum(a.created_at.astimezone(zone).date()==day for a in apps)})
        day+=timedelta(days=1)
    memberships=rows(m.GroupStudent)
    occupancy=[{'id':g.id,'name':g.name,'capacity':g.capacity,'count':sum(x.group_id==g.id and x.status=='active' for x in memberships)} for g in groups]
    upcoming=sorted([x for x in schedule if x.starts_at>=m.now() and x.status!='cancelled'],key=lambda x:x.starts_at)[:6]
    subs=rows(m.Subscription) if user.role in {'ADMIN','ACCOUNTANT','PARENT'} else []
    previous_start=begin-(finish-begin)
    previous_pay=sum((p.amount for p in payments if previous_start<=p.created_at<begin),Decimal(0))-sum((r.amount for r in refunds if previous_start<=r.created_at<begin),Decimal(0))
    revenue=sum((p.amount for p in period_pay),Decimal(0))-sum((r.amount for r in period_ref),Decimal(0))
    active_students=sum(x.status=='active' for x in students)
    new_students=sum(start<=x.enrolled_on<=end for x in students)
    return {'start':start,'end':end,'today':today,'students':len(students),'active_students':active_students,'new_students':new_students,'archived_students':sum(x.status=='archived' for x in students),'groups':sum(g.status=='active' for g in groups),'today_sessions':sum(x.starts_at.astimezone(zone).date()==today and x.status!='cancelled' for x in schedule),'attendance':round(100*present/len(period_att),1) if period_att else None,'new_applications':sum(begin<=x.created_at<finish for x in apps),'revenue':str(revenue),'revenue_change':str(revenue-previous_pay),'debt':str(sum((debt(db,s) for s in subs),Decimal(0))),'sold_subscriptions':sum(begin<=s.created_at<finish for s in subs),'series':series,'occupancy':occupancy,'upcoming':[serialize(x) for x in upcoming],'recent_applications':[serialize(x) for x in sorted(apps,key=lambda x:x.created_at,reverse=True)[:5]],'funnel':[{'name':label,'value':sum(x.status in statuses and begin<=x.created_at<finish for x in apps)} for label,statuses in [('Заявка',{'new','processing','contacted','trial','enrolled','rejected','closed'}),('Контакт',{'contacted','trial','enrolled'}),('Пробное',{'trial','enrolled'}),('Зачисление',{'enrolled'})]],'recent_actions':[serialize(x) for x in db.scalars(select(m.AuditLog).where(m.AuditLog.organization_id==user.organization_id).order_by(m.AuditLog.created_at.desc()).limit(6))] if user.role=='ADMIN' else [],'competitions':[serialize(x) for x in rows(m.Competition) if x.date>=today][:5] if user.role!='ACCOUNTANT' else []}

@router.get('/exports/{resource}')
def export(resource: str,request: Request,q: str='',sort: str='created_at',order: str='desc',user=Depends(current_user),db: Session=Depends(get_db, scope='function')):
    from app.api.registry import RESOURCES, filtered
    if resource not in {'students','payments','refunds','applications','groups','subscriptions'}:
        raise HTTPException(404,'Экспорт не найден')
    require(user,'ADMIN','ACCOUNTANT')
    if user.role=='ACCOUNTANT' and resource not in {'payments','refunds','subscriptions'}:
        raise HTTPException(403,'Недостаточно прав')
    records=[serialize(r) for r in db.scalars(filtered(db,user,RESOURCES[resource],request,q,sort,order))]
    for record in records:
        record.pop('idempotency_key',None)
        if resource=='subscriptions':
            record['debt']=str(debt(db,db.get(m.Subscription,record['id'])))
    out=io.StringIO()
    if records:
        writer=csv.DictWriter(out,fieldnames=records[0].keys(),delimiter=';')
        writer.writeheader()
        for row in records:
            writer.writerow({k:("'"+v if isinstance(v,str) and v.startswith(('=','+','-','@','\t','\r')) else v) for k,v in row.items()})
    return Response('\ufeff'+out.getvalue(),media_type='text/csv; charset=utf-8',headers={'Content-Disposition':f'attachment; filename="{resource}.csv"'})


@router.get('/workday')
def workday(user=Depends(current_user),db: Session=Depends(get_db, scope='function')):
    """Actionable rows for today, independent of the historical chart period."""
    require(user,'ADMIN','COACH')
    from app.services.billing import subscription_status
    org=db.get(m.Organization,user.organization_id)
    zone=ZoneInfo(org.timezone)
    now=m.now()
    today=now.astimezone(zone).date()
    until=today+timedelta(days=7)

    def rows(model):
        return db.scalars(scoped(db,user,model)).all()

    students={s.id:s.name for s in rows(m.Student)}
    groups={g.id:g for g in rows(m.Group) if g.status=='active'}
    halls={h.id:h.name for h in rows(m.Hall)}
    roster={gid:set() for gid in groups}
    waiting=[]
    for link in rows(m.GroupStudent):
        if link.group_id not in groups:
            continue
        if link.status=='active':
            roster[link.group_id].add(link.student_id)
        elif link.status=='waiting':
            waiting.append({'id':link.group_id,'label':groups[link.group_id].name+' · '+students.get(link.student_id,'')})
    start=datetime.combine(today-timedelta(days=30),time.min,zone)
    upcoming=[]
    pending=[]
    sessions=db.scalars(scoped(db,user,m.TrainingSession).where(m.TrainingSession.starts_at>=start,
        m.TrainingSession.status!='cancelled').order_by(m.TrainingSession.starts_at)).all()
    marks={}
    for sid,student in db.execute(scoped(db,user,m.Attendance).with_only_columns(m.Attendance.session_id,m.Attendance.student_id)):
        marks.setdefault(sid,set()).add(student)
    for lesson in sessions:
        group=groups.get(lesson.group_id)
        if not group:
            continue
        time_local=lesson.starts_at.astimezone(zone)
        missing=roster[group.id]-marks.get(lesson.id,set())
        row={'id':lesson.id,'label':group.name,'date':time_local.date(),'time':time_local.strftime('%H:%M'),
             'hall':halls.get(lesson.hall_id,''),'count':len(roster[group.id]),'missing':len(missing)}
        if lesson.starts_at<=now and missing:
            pending.append(row)
        if time_local.date()==today or lesson.starts_at>now:
            upcoming.append(row)
    if user.role=='COACH':
        return {'today':[x for x in upcoming if x['date']==today],
                'next':next((r for r in upcoming if r['time']>=now.astimezone(zone).strftime('%H:%M') or r['date']>today),None),
                'pending':pending[::-1]}
    subs=[s for s in rows(m.Subscription) if s.status!='cancelled']
    tasks={
        'applications':[{'id':a.id,'label':a.child_name} for a in rows(m.Application) if a.status=='new'],
        'debts':[{'id':s.id,'label':f"{students.get(s.student_id,'')} · {amount:.2f} ₽"} for s in subs if (amount:=debt(db,s))>0],
        'expires':[{'id':s.id,'label':students.get(s.student_id,'')+' · '+s.ends_on.strftime('%d.%m.%Y')} for s in subs
                   if today<=s.ends_on<=until and subscription_status(db,s,today) in ('active','frozen')],
        'pending':pending[::-1],
        'medical':[{'id':s.id,'label':s.name+' · '+s.medical_until.strftime('%d.%m.%Y')} for s in rows(m.Student)
                   if s.status=='active' and s.medical_until and today<=s.medical_until<=until],
        'places':[{'id':g.id,'label':g.name+' · '+str(g.capacity-len(roster[g.id])),'count':g.capacity-len(roster[g.id])}
                  for g in groups.values() if g.capacity>len(roster[g.id])],
        'waiting':waiting,
    }
    return {'tasks':tasks,'setup':{'halls':bool(halls),'coaches':bool(rows(m.Coach)),'groups':bool(groups),
                                  'students':bool(students),'schedule':bool(sessions)}}
