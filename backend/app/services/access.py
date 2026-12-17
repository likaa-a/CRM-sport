from decimal import Decimal
from uuid import UUID
from sqlalchemy import select, or_, inspect
from fastapi import HTTPException
from app import models as m

SENSITIVE={'password_hash','token_hash','csrf_hash','storage_key'}

def serialize(row):
    return {c.key:(str(getattr(row,c.key)) if isinstance(getattr(row,c.key),Decimal) else getattr(row,c.key)) for c in inspect(type(row)).columns if c.key not in SENSITIVE}

def audit(db,user,action,entity,entity_id,changes=None):
    db.add(m.AuditLog(organization_id=user.organization_id,user_id=user.id,action=action,entity=entity,entity_id=entity_id,changes=changes or {}))

def student_ids(db,user):
    if user.role=='PARENT':
        return list(db.scalars(select(m.ParentStudent.student_id).join(m.Parent,m.Parent.id==m.ParentStudent.parent_id).where(m.Parent.user_id==user.id,m.Parent.organization_id==user.organization_id)))
    if user.role=='COACH':
        return list(db.scalars(select(m.GroupStudent.student_id).join(m.Group,m.Group.id==m.GroupStudent.group_id).join(m.Coach,m.Coach.id==m.Group.coach_id).where(m.Coach.user_id==user.id,m.GroupStudent.status=='active',m.Group.organization_id==user.organization_id)))
    return list(db.scalars(select(m.Student.id).where(m.Student.organization_id==user.organization_id)))

def group_ids(db,user):
    if user.role=='COACH':
        return list(db.scalars(select(m.Group.id).join(m.Coach,m.Coach.id==m.Group.coach_id).where(m.Coach.user_id==user.id,m.Group.organization_id==user.organization_id)))
    return list(db.scalars(select(m.GroupStudent.group_id).where(m.GroupStudent.student_id.in_(student_ids(db,user)),m.GroupStudent.status=='active')))

def scoped(db,user,model):
    q=select(model).where(model.organization_id==user.organization_id)
    if model is m.Notification:
        return q.where(model.user_id==user.id)
    if user.role=='ADMIN':
        return q
    if user.role=='ACCOUNTANT':
        if model not in {m.Student,m.Parent,m.ParentStudent,m.Subscription,m.SubscriptionType,m.SubscriptionFreeze,m.SubscriptionMember,m.Payment,m.Refund,m.Group,m.GroupStudent,m.Direction}:
            raise HTTPException(403,'Раздел недоступен бухгалтеру')
        return q
    allowed={m.Student,m.Parent,m.ParentStudent,m.Group,m.GroupStudent,m.Coach,m.TrainingSession,m.Attendance,m.Subscription,m.SubscriptionType,m.SubscriptionFreeze,m.SubscriptionMember,m.Payment,m.Refund,m.Competition,m.CompetitionParticipant,m.Achievement,m.News,m.Direction,m.Hall,m.Appeal,m.File}
    if model not in allowed or (user.role=='COACH' and model in {m.Payment,m.Refund,m.Subscription,m.SubscriptionType,m.SubscriptionFreeze,m.SubscriptionMember}):
        raise HTTPException(403,'Раздел недоступен')
    ids=student_ids(db,user)
    gids=group_ids(db,user)
    if model is m.Student:
        q=q.where(model.id.in_(ids))
    elif model is m.Attendance:
        q=q.where(model.student_id.in_(ids))
        if user.role=='COACH':
            q=q.where(model.session_id.in_(scoped(db,user,m.TrainingSession).with_only_columns(m.TrainingSession.id)))
    elif model is m.GroupStudent:
        q=q.where(model.student_id.in_(ids))
        if user.role=='COACH':
            q=q.where(model.group_id.in_(gids))
    elif model is m.ParentStudent and user.role=='PARENT':
        q=q.where(model.student_id.in_(ids),model.parent_id.in_(select(m.Parent.id).where(m.Parent.user_id==user.id)))
    elif model is m.Parent and user.role=='PARENT':
        q=q.where(model.user_id==user.id)
    elif model is m.Parent:
        q=q.where(model.id.in_(select(m.ParentStudent.parent_id).where(m.ParentStudent.student_id.in_(ids))))
    elif model is m.Group:
        q=q.where(model.id.in_(gids))
    elif model is m.Coach:
        q=q.where(model.id.in_(select(m.Group.coach_id).where(m.Group.id.in_(gids))))
    elif model is m.TrainingSession:
        q=q.where(model.group_id.in_(gids))
        if user.role=='COACH':
            q=q.where(model.coach_id.in_(select(m.Coach.id).where(m.Coach.user_id==user.id)))
    elif model is m.Subscription:
        q=q.where(or_(model.student_id.in_(ids),model.id.in_(select(m.SubscriptionMember.subscription_id).where(m.SubscriptionMember.student_id.in_(ids)))))
    elif model is m.Refund:
        q=q.where(model.payment_id.in_(select(m.Payment.id).where(m.Payment.student_id.in_(ids))))
    elif model is m.SubscriptionFreeze:
        q=q.where(model.subscription_id.in_(select(m.Subscription.id).where(m.Subscription.student_id.in_(ids))))
    elif model is m.News:
        q=q.where(model.publish_at<=m.now(),model.audience.in_(['all',user.role.lower()]))
    elif model is m.Appeal:
        q=q.where(model.user_id==user.id)
    elif hasattr(model,'student_id'):
        q=q.where(model.student_id.in_(ids))
    return q

def get(db,user,model,id):
    try:
        UUID(str(id))
    except (ValueError,TypeError):
        raise HTTPException(404,'Запись не найдена')
    row=db.scalar(scoped(db,user,model).where(model.id==id))
    if not row:
        raise HTTPException(404,'Запись не найдена')
    return row

def tenant_ref(db,user,model,id):
    if not id:
        return None
    try:
        UUID(str(id))
    except (ValueError,TypeError):
        raise HTTPException(422,'Некорректный идентификатор связанной записи')
    row=db.get(model,id)
    if not row or row.organization_id!=user.organization_id:
        raise HTTPException(422,'Связанная запись не найдена в организации')
    return row
