from typing import Literal
from datetime import timedelta, date
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, func
from sqlalchemy.orm import Session
from app.core.db import get_db
from app.core.security import current_user, require
from app import models as m, schemas as s
from app.services import billing, schedule as scheduling
from app.services.access import get, tenant_ref, serialize, audit

router=APIRouter(tags=['Бизнес-операции'])

@router.post('/groups/{id}/enroll')
def enroll(id: str,data: s.Enrollment,user=Depends(current_user),db: Session=Depends(get_db, scope='function')):
    require(user,'ADMIN')
    return serialize(scheduling.enroll(db,user,id,data))

@router.post('/groups/{id}/remove/{student_id}')
def remove_member(id: str,student_id: str,user=Depends(current_user),db: Session=Depends(get_db, scope='function')):
    require(user,'ADMIN')
    get(db,user,m.Group,id)
    row=db.scalar(select(m.GroupStudent).where(m.GroupStudent.group_id==id,m.GroupStudent.student_id==student_id))
    if not row:
        raise HTTPException(404,'Участник не найден')
    row.status='left'
    audit(db,user,'remove_member','groups',id,{'student_id':student_id})
    return {'ok':True}

@router.post('/schedule',status_code=201)
def create_schedule(data: s.ScheduleInput,user=Depends(current_user),db: Session=Depends(get_db, scope='function')):
    require(user,'ADMIN')
    return [serialize(x) for x in scheduling.schedule(db,user,data)]

@router.patch('/schedule/{id}')
def change_schedule(id: str,data: s.ScheduleInput,scope: Literal['one','future','all']='one',
                    user=Depends(current_user),db: Session=Depends(get_db, scope='function')):
    require(user,'ADMIN')
    return serialize(scheduling.reschedule(db,user,id,data,scope))


@router.post('/schedule/{id}/cancel')
def cancel_schedule(id: str,user=Depends(current_user),db: Session=Depends(get_db, scope='function')):
    require(user,'ADMIN')
    row=get(db,user,m.TrainingSession,id)
    if db.scalar(select(m.Attendance.id).where(m.Attendance.session_id==id)):
        raise HTTPException(409,'Занятие с посещаемостью нельзя отменить')
    row.status='cancelled'
    audit(db,user,'cancel','schedule',id)
    scheduling.notify_group(db,user,row.group_id,'Тренировка отменена','Проверьте расписание вашей группы.')
    return serialize(row)

@router.put('/attendance/{session_id}')
def mark_attendance(session_id: str,data: s.AttendanceBatch,user=Depends(current_user),db: Session=Depends(get_db, scope='function')):
    require(user,'ADMIN','COACH')
    return [serialize(x) for x in billing.attendance(db,user,session_id,data)]

@router.post('/subscriptions',status_code=201)
def purchase(data: s.Purchase,user=Depends(current_user),db: Session=Depends(get_db, scope='function')):
    require(user,'ADMIN','ACCOUNTANT')
    return serialize(billing.purchase(db,user,data))

@router.post('/subscriptions/{id}/renew',status_code=201)
def renew(id: str,user=Depends(current_user),db: Session=Depends(get_db, scope='function')):
    require(user,'ADMIN','ACCOUNTANT')
    sub=get(db,user,m.Subscription,id)
    start=max(sub.ends_on+timedelta(days=1),billing.today(db,user.organization_id))
    renewed=billing.purchase(db,user,s.Purchase(student_id=sub.student_id,type_id=sub.type_id,starts_on=start))
    for member in db.scalars(select(m.SubscriptionMember).where(m.SubscriptionMember.subscription_id==id,m.SubscriptionMember.student_id!=sub.student_id)):
        billing.add_family_member(db,user,renewed.id,member.student_id)
    return serialize(renewed)

@router.post('/subscriptions/{id}/freeze')
def freeze(id: str,data: s.FreezeInput,user=Depends(current_user),db: Session=Depends(get_db, scope='function')):
    require(user,'ADMIN','ACCOUNTANT')
    return serialize(billing.freeze(db,user,id,data))

@router.post('/subscriptions/{id}/resume')
def resume(id: str,user=Depends(current_user),db: Session=Depends(get_db, scope='function')):
    require(user,'ADMIN','ACCOUNTANT')
    sub=get(db,user,m.Subscription,id)
    on=billing.today(db,user.organization_id)
    item=db.scalar(select(m.SubscriptionFreeze).where(m.SubscriptionFreeze.subscription_id==id,m.SubscriptionFreeze.starts_on<=on,m.SubscriptionFreeze.ends_on>=on))
    if not item:
        raise HTTPException(409,'Абонемент сейчас не заморожен')
    unused=(item.ends_on-on).days+1
    sub.ends_on-=timedelta(days=unused)
    if item.starts_on==on:
        db.delete(item)
    else:
        item.ends_on=on-timedelta(days=1)
    audit(db,user,'resume','subscriptions',id)
    return serialize(sub)

@router.post('/subscriptions/{id}/cancel')
def cancel_subscription(id: str,user=Depends(current_user),db: Session=Depends(get_db, scope='function')):
    require(user,'ADMIN','ACCOUNTANT')
    sub=get(db,user,m.Subscription,id)
    sub.status='cancelled'
    audit(db,user,'cancel','subscriptions',id)
    return serialize(sub)

@router.post('/payments',status_code=201)
def pay(data: s.PaymentInput,user=Depends(current_user),db: Session=Depends(get_db, scope='function')):
    require(user,'ADMIN','ACCOUNTANT')
    return serialize(billing.pay(db,user,data))

@router.post('/payments/{id}/refund',status_code=201)
def refund(id: str,data: s.RefundInput,user=Depends(current_user),db: Session=Depends(get_db, scope='function')):
    require(user,'ADMIN','ACCOUNTANT')
    return serialize(billing.refund(db,user,id,data))

@router.patch('/applications/{id}')
def update_application(id: str,data: s.ApplicationUpdate,user=Depends(current_user),db: Session=Depends(get_db, scope='function')):
    require(user,'ADMIN')
    row=get(db,user,m.Application,id)
    if data.status=='enrolled' and not row.student_id:
        raise HTTPException(409,'Используйте действие «Зачислить» для создания ученика')
    if data.owner_id:
        owner=tenant_ref(db,user,m.User,data.owner_id)
        if owner.role!='ADMIN':
            raise HTTPException(422,'Ответственным может быть администратор')
    if data.trial_session_id:
        training=tenant_ref(db,user,m.TrainingSession,data.trial_session_id)
        if training.status=='cancelled':
            raise HTTPException(409,'Занятие отменено')
    for key,value in data.model_dump().items():
        setattr(row,key,value)
    db.add(m.ApplicationHistory(organization_id=user.organization_id,application_id=id,status=data.status,comment=data.comment))
    audit(db,user,'status','applications',id,{'status':data.status})
    return serialize(row)

def parent_matches(db,user,row):
    def phone(value):
        digits=''.join(c for c in (value or '') if c.isdigit())
        if len(digits)==11 and digits[0] in '78':
            return digits[1:]
        return digits
    mail=(row.email or '').strip().casefold()
    number=phone(row.phone)
    return [p for p in db.scalars(select(m.Parent).where(m.Parent.organization_id==user.organization_id))
            if (number and number==phone(p.phone)) or (mail and mail==(p.email or '').strip().casefold())]


@router.get('/applications/{id}/parent-matches')
def matches(id: str,user=Depends(current_user),db: Session=Depends(get_db, scope='function')):
    require(user,'ADMIN')
    return [{'id':p.id,'name':p.name,'phone':p.phone,'email':p.email}
            for p in parent_matches(db,user,get(db,user,m.Application,id))]


@router.post('/applications/{id}/convert')
def convert(id: str,data: s.ConvertApplication,user=Depends(current_user),db: Session=Depends(get_db, scope='function')):
    require(user,'ADMIN')
    row=get(db,user,m.Application,id)
    if row.student_id:
        raise HTTPException(409,'Ученик уже создан из этой заявки')
    if data.birth_date>date.today():
        raise HTTPException(422,'Дата рождения не может быть в будущем')
    student=m.Student(organization_id=user.organization_id,name=row.child_name,birth_date=data.birth_date,phone=row.phone)
    candidates={p.id:p for p in parent_matches(db,user,row)}
    if data.parent_id:
        if data.parent_id not in candidates or data.create_new_parent:
            raise HTTPException(409,'Проверьте совпадение контактов и выберите родителя заново')
        parent=candidates[data.parent_id]
    else:
        if candidates and not data.create_new_parent:
            raise HTTPException(409,'Найдены похожие контакты. Подтвердите выбор родителя')
        parent=m.Parent(organization_id=user.organization_id,name=row.parent_name,phone=row.phone,email=row.email)
        db.add(parent)
    db.add(student)
    db.flush()
    db.add(m.ParentStudent(organization_id=user.organization_id,parent_id=parent.id,student_id=student.id))
    if row.group_id:
        scheduling.enroll(db,user,row.group_id,s.Enrollment(student_id=student.id))
    row.student_id=student.id
    row.status='enrolled'
    db.add(m.ApplicationHistory(organization_id=user.organization_id,application_id=id,status='enrolled',comment='Ученик связан с выбранным родителем' if data.parent_id else 'Созданы карточки ученика и родителя'))
    audit(db,user,'convert','applications',id,{'student_id':student.id,'parent_id':parent.id})
    return serialize(student)


class FamilyMember(s.Input):
    student_id: str

@router.post('/subscriptions/{id}/members',status_code=201)
def add_family_member(id: str,data: FamilyMember,user=Depends(current_user),db: Session=Depends(get_db, scope='function')):
    require(user,'ADMIN','ACCOUNTANT')
    return serialize(billing.add_family_member(db,user,id,data.student_id))
