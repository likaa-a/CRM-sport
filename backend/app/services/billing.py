from datetime import timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo
from sqlalchemy import select, func, or_
from fastapi import HTTPException
from app import models as m
from app.services.access import get, tenant_ref, audit


def today(db,org_id):
    return m.now().astimezone(ZoneInfo(db.get(m.Organization,org_id).timezone)).date()

def subscription_status(db,sub,on=None):
    on=on or today(db,sub.organization_id)
    if sub.status!='active':
        return sub.status
    if sub.ends_on<on or sub.remaining==0:
        return 'expired'
    if sub.starts_on>on:
        return 'upcoming'
    if db.scalar(select(m.SubscriptionFreeze.id).where(m.SubscriptionFreeze.subscription_id==sub.id,m.SubscriptionFreeze.starts_on<=on,m.SubscriptionFreeze.ends_on>=on)):
        return 'frozen'
    return 'active'

def debt(db,sub):
    paid=db.scalar(select(func.coalesce(func.sum(m.Payment.amount),0)).where(m.Payment.subscription_id==sub.id))
    returned=db.scalar(select(func.coalesce(func.sum(m.Refund.amount),0)).join(m.Payment,m.Refund.payment_id==m.Payment.id).where(m.Payment.subscription_id==sub.id))
    return max(Decimal(0),sub.price-paid+returned) if sub.status!='cancelled' else Decimal(0)

def purchase(db,user,data):
    get(db,user,m.Student,data.student_id)
    kind=tenant_ref(db,user,m.SubscriptionType,data.type_id)
    if kind.status!='active':
        raise HTTPException(409,'Тариф больше не продаётся')
    end=data.starts_on+timedelta(days=kind.duration_days-1)
    existing=db.scalar(select(m.Subscription).where(m.Subscription.organization_id==user.organization_id,or_(m.Subscription.student_id==data.student_id,m.Subscription.id.in_(select(m.SubscriptionMember.subscription_id).where(m.SubscriptionMember.student_id==data.student_id))),m.Subscription.status=='active',m.Subscription.starts_on<=end,m.Subscription.ends_on>=data.starts_on))
    if existing:
        raise HTTPException(409,'Период пересекается с действующим абонементом. Продлите его после окончания')
    sub=m.Subscription(organization_id=user.organization_id,student_id=data.student_id,type_id=kind.id,starts_on=data.starts_on,ends_on=end,remaining=kind.visits,price=kind.price,freeze_limit=kind.freeze_days)
    db.add(sub)
    db.flush()
    db.add(m.SubscriptionMember(organization_id=user.organization_id,subscription_id=sub.id,student_id=sub.student_id))
    audit(db,user,'purchase','subscriptions',sub.id)
    return sub

def freeze(db,user,id,data):
    sub=get(db,user,m.Subscription,id)
    if sub.status!='active' or data.ends_on<data.starts_on or data.starts_on<today(db,user.organization_id) or data.starts_on<sub.starts_on or data.starts_on>sub.ends_on:
        raise HTTPException(422,'Некорректный период заморозки')
    freezes=db.scalars(select(m.SubscriptionFreeze).where(m.SubscriptionFreeze.subscription_id==id)).all()
    days=(data.ends_on-data.starts_on).days+1
    if days+sum((x.ends_on-x.starts_on).days+1 for x in freezes)>sub.freeze_limit:
        raise HTTPException(409,'Превышен лимит дней заморозки')
    if any(x.starts_on<=data.ends_on and x.ends_on>=data.starts_on for x in freezes):
        raise HTTPException(409,'Периоды заморозки пересекаются')
    end=sub.ends_on+timedelta(days=days)
    affected={sub.student_id,*db.scalars(select(m.SubscriptionMember.student_id).where(m.SubscriptionMember.subscription_id==id))}
    if db.scalar(select(m.Subscription.id).where(or_(m.Subscription.student_id.in_(affected),m.Subscription.id.in_(select(m.SubscriptionMember.subscription_id).where(m.SubscriptionMember.student_id.in_(affected)))),m.Subscription.id!=id,m.Subscription.status=='active',m.Subscription.starts_on<=end,m.Subscription.ends_on>=sub.starts_on)):
        raise HTTPException(409,'Продление после заморозки пересечёт следующий абонемент')
    item=m.SubscriptionFreeze(organization_id=user.organization_id,subscription_id=id,starts_on=data.starts_on,ends_on=data.ends_on)
    sub.ends_on=end
    db.add(item)
    db.flush()
    audit(db,user,'freeze','subscriptions',id)
    return item

def attendance(db,user,session_id,data):
    session=get(db,user,m.TrainingSession,session_id)
    if session.status=='cancelled':
        raise HTTPException(409,'Занятие отменено')
    if session.starts_at>m.now():
        raise HTTPException(409,'Нельзя отметить ещё не начавшееся занятие')
    on=session.starts_at.astimezone(ZoneInfo(db.get(m.Organization,user.organization_id).timezone)).date()
    result=[]
    if len({x.student_id for x in data.marks})!=len(data.marks):
        raise HTTPException(422,'Ученик указан несколько раз')
    for mark in data.marks:
        get(db,user,m.Student,mark.student_id)
        member=db.scalar(select(m.GroupStudent).where(m.GroupStudent.group_id==session.group_id,m.GroupStudent.student_id==mark.student_id,m.GroupStudent.status=='active'))
        if not member:
            raise HTTPException(409,'Ученик не состоит в группе занятия')
        row=db.scalar(select(m.Attendance).where(m.Attendance.session_id==session_id,m.Attendance.student_id==mark.student_id))
        if not row:
            row=m.Attendance(organization_id=user.organization_id,session_id=session_id,student_id=mark.student_id,status=mark.status,comment=mark.comment)
            db.add(row)
        consume=mark.status in {'present','late'}
        if row.subscription_id and not consume:
            previous=db.get(m.Subscription,row.subscription_id)
            if previous.remaining is not None:
                previous.remaining+=1
            row.subscription_id=None
        if consume and not row.subscription_id:
            options=db.scalars(select(m.Subscription).where(or_(m.Subscription.student_id==mark.student_id,m.Subscription.id.in_(select(m.SubscriptionMember.subscription_id).where(m.SubscriptionMember.student_id==mark.student_id))),m.Subscription.status=='active',m.Subscription.starts_on<=on,m.Subscription.ends_on>=on).order_by(m.Subscription.ends_on)).all()
            sub=next((s for s in options if subscription_status(db,s,on)=='active'),None)
            if sub:
                if sub.remaining is not None:
                    sub.remaining-=1
                row.subscription_id=sub.id
        row.status=mark.status
        row.comment=mark.comment
        db.flush()
        result.append(row)
    audit(db,user,'mark','attendance',session_id,{'count':len(result)})
    return result

def pay(db,user,data):
    existing=db.scalar(select(m.Payment).where(m.Payment.organization_id==user.organization_id,m.Payment.idempotency_key==data.idempotency_key))
    if existing:
        if existing.amount!=data.amount or existing.student_id!=data.student_id or existing.subscription_id!=data.subscription_id or existing.method!=data.method or existing.comment!=data.comment:
            raise HTTPException(409,'Ключ повторного запроса уже использован для другой операции')
        return existing
    get(db,user,m.Student,data.student_id)
    if data.subscription_id:
        sub=get(db,user,m.Subscription,data.subscription_id)
        if sub.student_id!=data.student_id:
            raise HTTPException(422,'Абонемент принадлежит другому ученику')
        if data.amount>debt(db,sub):
            raise HTTPException(409,'Сумма превышает задолженность по абонементу')
    row=m.Payment(organization_id=user.organization_id,**data.model_dump())
    db.add(row)
    db.flush()
    audit(db,user,'payment','payments',row.id,{'amount':str(row.amount)})
    return row

def refund(db,user,id,data):
    payment=get(db,user,m.Payment,id)
    if data.idempotency_key:
        existing=db.scalar(select(m.Refund).where(m.Refund.organization_id==user.organization_id,
                                                m.Refund.idempotency_key==data.idempotency_key))
        if existing:
            if (existing.payment_id, existing.amount, existing.reason)!=(id,data.amount,data.reason):
                raise HTTPException(409,'Запрос возврата уже использован с другими данными')
            return existing
    total=db.scalar(select(func.coalesce(func.sum(m.Refund.amount),0)).where(m.Refund.payment_id==id))
    if total+data.amount>payment.amount:
        raise HTTPException(409,'Возврат превышает остаток платежа')
    row=m.Refund(organization_id=user.organization_id,payment_id=id,**data.model_dump())
    db.add(row)
    db.flush()
    audit(db,user,'refund','payments',id,{'amount':str(row.amount),'reason':row.reason})
    return row


def add_family_member(db,user,id,student_id):
    sub=get(db,user,m.Subscription,id)
    kind=db.get(m.SubscriptionType,sub.type_id)
    if kind.kind!='family' or sub.status!='active':
        raise HTTPException(409,'Добавление детей доступно только для действующего семейного абонемента')
    get(db,user,m.Student,student_id)
    primary_parents=set(db.scalars(select(m.ParentStudent.parent_id).where(m.ParentStudent.student_id==sub.student_id)))
    child_parents=set(db.scalars(select(m.ParentStudent.parent_id).where(m.ParentStudent.student_id==student_id)))
    if not primary_parents.intersection(child_parents):
        raise HTTPException(409,'У детей должен быть общий законный представитель')
    exists=db.scalar(select(m.SubscriptionMember).where(m.SubscriptionMember.subscription_id==id,m.SubscriptionMember.student_id==student_id))
    if exists:
        return exists
    overlap=db.scalar(select(m.Subscription).where(or_(m.Subscription.student_id==student_id,m.Subscription.id.in_(select(m.SubscriptionMember.subscription_id).where(m.SubscriptionMember.student_id==student_id))),m.Subscription.id!=id,m.Subscription.status=='active',m.Subscription.starts_on<=sub.ends_on,m.Subscription.ends_on>=sub.starts_on))
    if overlap:
        raise HTTPException(409,'У ребёнка уже есть абонемент на этот период')
    row=m.SubscriptionMember(organization_id=user.organization_id,subscription_id=id,student_id=student_id)
    db.add(row)
    db.flush()
    audit(db,user,'family_member','subscriptions',id,{'student_id':student_id})
    return row
