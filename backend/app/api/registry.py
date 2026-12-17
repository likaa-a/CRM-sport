from datetime import date
from decimal import Decimal
from typing import Any
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import create_model, Field
from sqlalchemy import select, func, or_, inspect
from sqlalchemy.orm import Session
from app import models as m
from app.core.db import get_db
from app.core.security import current_user, require, hasher
from app.schemas import Input, UserCreate
from app.services.access import scoped, get, tenant_ref, serialize, audit, group_ids

router=APIRouter(tags=['Справочники'])
RESOURCES={
 'students':m.Student,'parents':m.Parent,'parent-links':m.ParentStudent,
 'coaches':m.Coach,'groups':m.Group,'memberships':m.GroupStudent,
 'directions':m.Direction,'halls':m.Hall,'branches':m.Branch,
 'subscription-types':m.SubscriptionType,'subscriptions':m.Subscription,
 'subscription-members':m.SubscriptionMember,'files':m.File,'freezes':m.SubscriptionFreeze,'payments':m.Payment,'refunds':m.Refund,
 'schedule':m.TrainingSession,'attendance':m.Attendance,'applications':m.Application,
 'application-history':m.ApplicationHistory,'competitions':m.Competition,
 'participants':m.CompetitionParticipant,'achievements':m.Achievement,
 'news':m.News,'notifications':m.Notification,'audit':m.AuditLog,'appeals':m.Appeal,
 'users':m.User
}
EDITABLE={'students','parents','parent-links','coaches','groups','directions','halls','branches','subscription-types','competitions','participants','achievements','news','appeals'}
ENUMS={
 ('students','status'):{'active','paused','archived'},('groups','status'):{'active','archived'},
 ('coaches','status'):{'active','archived'},('subscription-types','status'):{'active','archived'},
 ('subscription-types','kind'):{'visits','unlimited','family','individual'},
 ('news','audience'):{'all','public','parent','coach','accountant','admin'},
 ('competitions','status'):{'planned','completed','cancelled'},
 ('participants','status'):{'requested','approved','rejected'},('appeals','status'):{'new','processing','closed','rejected'},
 ('appeals','kind'):{'message','enroll','absence','transfer','freeze','payment'},
 ('students','gender'):{'unspecified','female','male'}
}

def input_schema(resource,model,partial=False):
    fields={}
    for c in inspect(model).columns:
        if c.key in {'id','organization_id','created_at','updated_at'}:
            continue
        typ=c.type.python_type
        if c.nullable:
            typ=typ | None
        default=None if partial or c.nullable else ...
        if c.default is not None and not partial:
            default=None if callable(c.default.arg) else c.default.arg
        kwargs={}
        if c.type.python_type is str:
            kwargs['max_length']=getattr(c.type,'length',None) or 5000
            if default is ...:
                kwargs['min_length']=1
        if c.key in {'capacity','duration_days'}:
            kwargs.update(ge=1,le=10000)
        if c.key in {'visits'}:
            kwargs.update(ge=1,le=10000)
        if c.key in {'freeze_days','price'}:
            kwargs['ge']=0
        if c.type.python_type is Decimal:
            kwargs.update(max_digits=12,decimal_places=2)
        fields[c.key]=(typ,Field(default=default,**kwargs))
    return create_model(model.__name__+('Update' if partial else 'Create'),__base__=Input,**fields)

def validate(db,user,resource,model,values,row=None):
    for c in inspect(model).columns:
        if c.key not in values:
            continue
        value=values[c.key]
        if not c.nullable and value is None:
            raise HTTPException(422,f'Поле {c.key} обязательно')
        allowed=ENUMS.get((resource,c.key))
        if allowed and value not in allowed:
            raise HTTPException(422,'Недопустимый статус или тип')
        for fk in c.foreign_keys:
            target=next((mapper.class_ for mapper in m.Base.registry.mappers if mapper.local_table.name==fk.column.table.name),None)
            if target and value:
                tenant_ref(db,user,target,value)
    merged={**(serialize(row) if row else {}),**values}
    if model is m.Student:
        if merged.get('birth_date') and merged['birth_date']>date.today():
            raise HTTPException(422,'Дата рождения не может быть в будущем')
        if merged.get('medical_issued') and merged.get('medical_until') and merged['medical_until']<merged['medical_issued']:
            raise HTTPException(422,'Дата окончания допуска раньше даты выдачи')
    if model in {m.Coach,m.Parent} and merged.get('user_id'):
        account=tenant_ref(db,user,m.User,merged['user_id'])
        if account.role!=('COACH' if model is m.Coach else 'PARENT'):
            raise HTTPException(422,'Роль учётной записи не соответствует карточке')
    if model is m.Group and row:
        count=db.scalar(select(func.count()).select_from(m.GroupStudent).where(m.GroupStudent.group_id==row.id,m.GroupStudent.status=='active'))
        if merged.get('capacity',row.capacity)<count:
            raise HTTPException(409,'Вместимость меньше текущего состава')
    if model is m.CompetitionParticipant:
        student=get(db,user,m.Student,merged['student_id'])
        competition=tenant_ref(db,user,m.Competition,merged['competition_id'])
        if merged.get('status')=='approved' and (not student.medical_until or student.medical_until<competition.date):
            raise HTTPException(409,'Для допуска нужна действующая медицинская справка')
    if model is m.SubscriptionType and merged.get('kind')=='visits' and not merged.get('visits'):
        raise HTTPException(422,'Укажите количество занятий')

def visible(row,user):
    data=serialize(row)
    if user.role=='ACCOUNTANT' and isinstance(row,m.Student):
        for key in ('medical_issued','medical_until','address','gender','rank'):
            data.pop(key,None)
    if user.role=='COACH' and isinstance(row,m.Group):
        data.pop('price',None)
    if user.role=='COACH' and isinstance(row,m.Attendance):
        data.pop('subscription_id',None)
    if user.role!='ADMIN' and isinstance(row,(m.Payment,m.Refund)):
        data.pop('idempotency_key',None)
    return data


def filtered(db,user,model,request,q,sort,order):
    query=scoped(db,user,model)
    if q:
        search=[getattr(model,k).ilike('%'+q+'%') for k in ('name','title','parent_name','child_name','phone','email','subject') if hasattr(model,k)]
        if model is m.Student:
            search.append(model.id.in_(select(m.ParentStudent.student_id).join(m.Parent,m.Parent.id==m.ParentStudent.parent_id).where(m.Parent.phone.ilike('%'+q+'%'),m.Parent.organization_id==user.organization_id)))
        if hasattr(model,'student_id'):
            search.append(model.student_id.in_(select(m.Student.id).where(m.Student.organization_id==user.organization_id,m.Student.name.ilike('%'+q+'%'))))
        if model is m.Refund:
            search.extend([model.reason.ilike('%'+q+'%'), model.payment_id.in_(
                select(m.Payment.id).join(m.Student,m.Student.id==m.Payment.student_id).where(m.Student.name.ilike('%'+q+'%')))])
        if search:
            query=query.where(or_(*search))
    for key in ('status','student_id','group_id','coach_id','hall_id','direction_id','session_id','subscription_id','competition_id','application_id','entity_id','method'):
        value=request.query_params.get(key)
        if not value:
            continue
        if key.endswith('_id'):
            from uuid import UUID
            try:
                UUID(value)
            except ValueError:
                raise HTTPException(422,'Некорректный идентификатор фильтра')
        if model is m.TrainingSession and key=='student_id':
            get(db,user,m.Student,value)
            query=query.where(model.group_id.in_(select(m.GroupStudent.group_id).where(
                m.GroupStudent.student_id==value,m.GroupStudent.status=='active')))
        elif model is m.Subscription and key=='student_id':
            query=query.where(or_(model.student_id==value,model.id.in_(select(m.SubscriptionMember.subscription_id).where(m.SubscriptionMember.student_id==value))))
        elif model is m.Refund and key=='method':
            query=query.where(model.payment_id.in_(select(m.Payment.id).where(m.Payment.method==value)))
        elif hasattr(model,key):
            query=query.where(getattr(model,key)==value)
        elif model is m.Student and key in {'group_id','coach_id'}:
            sub=select(m.GroupStudent.student_id).where(m.GroupStudent.status=='active')
            sub=sub.where(m.GroupStudent.group_id==value) if key=='group_id' else sub.join(m.Group,m.Group.id==m.GroupStudent.group_id).where(m.Group.coach_id==value)
            query=query.where(model.id.in_(sub))
    if model in {m.TrainingSession,m.Payment,m.Refund}:
        from datetime import datetime
        date_column=model.starts_at if model is m.TrainingSession else model.created_at
        try:
            if request.query_params.get('from'):
                query=query.where(date_column>=datetime.fromisoformat(request.query_params['from']))
            if request.query_params.get('to'):
                query=query.where(date_column<datetime.fromisoformat(request.query_params['to']))
        except ValueError:
            raise HTTPException(422,'Неверный формат даты')
    column=getattr(model,sort,None)
    if sort not in {c.key for c in inspect(model).columns} or sort in {'password_hash'}:
        raise HTTPException(422,'Недопустимое поле сортировки')
    if model is m.Subscription and request.query_params.get('debt')=='1':
        from app.services.billing import debt
        outstanding=[sub.id for sub in db.scalars(query) if debt(db,sub)>0]
        query=query.where(model.id.in_(outstanding))
    return query.order_by(column.asc() if order=='asc' else column.desc(),model.id)


def present(db,user,model,rows):
    items=[visible(x,user) for x in rows]
    if model is m.Student:
        coach_groups=set(group_ids(db,user)) if user.role=='COACH' else None
        from app.services.billing import today
        on=today(db,user.organization_id)
        for row,item in zip(rows,items):
            groups=db.scalars(select(m.Group).join(m.GroupStudent,m.GroupStudent.group_id==m.Group.id).where(m.GroupStudent.student_id==row.id,m.GroupStudent.status=='active')).all()
            parents=db.scalars(select(m.Parent).join(m.ParentStudent,m.ParentStudent.parent_id==m.Parent.id).where(m.ParentStudent.student_id==row.id)).all()
            item['age']=on.year-row.birth_date.year-((on.month,on.day)<(row.birth_date.month,row.birth_date.day))
            if user.role=='PARENT':
                parents=[p for p in parents if p.user_id==user.id]
            if coach_groups is not None:
                groups=[g for g in groups if g.id in coach_groups]
            item['group_names']=', '.join(g.name for g in groups)
            item['coach_names']=', '.join(db.get(m.Coach,g.coach_id).name for g in groups if g.coach_id)
            item['parent_names']=', '.join(p.name for p in parents)
            item['parent_phone']=', '.join(p.phone for p in parents)
    if model is m.Coach:
        from datetime import timedelta
        for row,item in zip(rows,items):
            gids=list(db.scalars(select(m.Group.id).where(m.Group.coach_id==row.id)))
            item['group_count']=len(gids)
            item['student_count']=db.scalar(select(func.count(func.distinct(m.GroupStudent.student_id))).where(m.GroupStudent.group_id.in_(gids),m.GroupStudent.status=='active'))
            sessions=db.scalars(select(m.TrainingSession).where(m.TrainingSession.coach_id==row.id,m.TrainingSession.starts_at>=m.now(),m.TrainingSession.starts_at<m.now()+timedelta(days=7),m.TrainingSession.status!='cancelled')).all()
            item['workload']=round(sum((x.ends_at-x.starts_at).total_seconds()/3600 for x in sessions),1)
    if model is m.Group:
        for item in items:
            item['student_count']=db.scalar(select(func.count()).select_from(m.GroupStudent).where(m.GroupStudent.group_id==item['id'],m.GroupStudent.status=='active'))
            item['free_places']=max(0,item['capacity']-item['student_count'])
    if model is m.Subscription:
        from app.services.billing import subscription_status, debt
        for row,item in zip(rows,items):
            item['effective_status']=subscription_status(db,row)
            item['debt']=str(debt(db,row))
    return items


def register(resource,model):
    def listing(request: Request,q: str='',page: int=Query(1,ge=1),page_size: int=Query(20,ge=1,le=200),sort: str='created_at',order: str='desc',user=Depends(current_user),db: Session=Depends(get_db, scope='function')):
        query=filtered(db,user,model,request,q,sort,order)
        total=db.scalar(select(func.count()).select_from(query.subquery()))
        rows=db.scalars(query.offset((page-1)*page_size).limit(page_size)).all()
        items=present(db,user,model,rows)
        return {'items':items,'total':total,'page':page,'page_size':page_size}
    router.add_api_route('/'+resource,listing,methods=['GET'],name='list_'+resource)
    def detail(id: str,user=Depends(current_user),db: Session=Depends(get_db, scope='function')):
        return present(db,user,model,[get(db,user,model,id)])[0]
    router.add_api_route('/'+resource+'/{id}',detail,methods=['GET'],name='get_'+resource)
    if resource not in EDITABLE:
        return
    schema=input_schema(resource,model)
    update_schema=input_schema(resource,model,True)
    def create(data,user=Depends(current_user),db: Session=Depends(get_db, scope='function')):
        if resource=='achievements':
            require(user,'ADMIN','COACH')
            get(db,user,m.Student,data.student_id)
        elif resource in {'participants','appeals'}:
            require(user,'ADMIN','PARENT')
        else:
            require(user,'ADMIN')
        values=data.model_dump(exclude_unset=True)
        if model is m.Appeal:
            values.update(user_id=user.id,status='new',result='')
            kind=values.get('kind','message')
            if kind!='message' and not values.get('student_id'):
                raise HTTPException(422,'Выберите ребёнка')
            if values.get('student_id'):
                get(db,user,m.Student,values['student_id'])
            if kind in {'absence','freeze'} and not values.get('requested_on'):
                raise HTTPException(422,'Выберите дату')
            if kind in {'enroll','transfer'}:
                group=tenant_ref(db,user,m.Group,values.get('group_id'))
                if not group or group.status!='active':
                    raise HTTPException(422,'Выберите действующую группу')
            elif values.get('group_id'):
                raise HTTPException(422,'Для этого обращения группа не нужна')
        if model is m.CompetitionParticipant and user.role=='PARENT':
            values['status']='requested'
            values['result']=''
        validate(db,user,resource,model,values)
        row=model(organization_id=user.organization_id,**values)
        db.add(row)
        db.flush()
        audit(db,user,'create',resource,row.id)
        return serialize(row)
    create.__annotations__['data']=schema
    router.add_api_route('/'+resource,create,methods=['POST'],status_code=201,name='create_'+resource)
    def update(id: str,data,user=Depends(current_user),db: Session=Depends(get_db, scope='function')):
        require(user,'ADMIN')
        row=get(db,user,model,id)
        values=data.model_dump(exclude_unset=True)
        if model is m.Appeal:
            if set(values)-{'status','result'}:
                raise HTTPException(422,'Изменить можно только статус и ответ')
            if values.get('status',row.status) in ('closed','rejected') and not (values.get('result',row.result) or '').strip():
                raise HTTPException(422,'Укажите результат рассмотрения')
            db.add(m.Notification(organization_id=user.organization_id,user_id=row.user_id,
                                  title='Ответ школы',body=values.get('result') or 'Обращение принято в работу'))
        validate(db,user,resource,model,values,row)
        for key,value in values.items():
            setattr(row,key,value)
        db.flush()
        audit(db,user,'update',resource,id,{'fields':list(values)})
        return serialize(row)
    update.__annotations__['data']=update_schema
    router.add_api_route('/'+resource+'/{id}',update,methods=['PATCH'],name='update_'+resource)
    def remove(id: str,user=Depends(current_user),db: Session=Depends(get_db, scope='function')):
        require(user,'ADMIN')
        row=get(db,user,model,id)
        if model is m.Appeal:
            raise HTTPException(409,'Завершите рассмотрение обращения')
        db.delete(row)
        db.flush()
        audit(db,user,'delete',resource,id)
        return {'ok':True}
    router.add_api_route('/'+resource+'/{id}',remove,methods=['DELETE'],name='delete_'+resource)

for resource,model in RESOURCES.items():
    register(resource,model)

@router.post('/users',status_code=201)
def create_user(data: UserCreate,user=Depends(current_user),db: Session=Depends(get_db, scope='function')):
    require(user,'ADMIN')
    row=m.User(organization_id=user.organization_id,name=data.name,email=data.email.lower(),role=data.role,password_hash=hasher.hash(data.password))
    db.add(row)
    db.flush()
    audit(db,user,'create','users',row.id)
    return serialize(row)

@router.post('/users/{id}/toggle')
def toggle_user(id: str,user=Depends(current_user),db: Session=Depends(get_db, scope='function')):
    require(user,'ADMIN')
    row=get(db,user,m.User,id)
    if row.id==user.id:
        raise HTTPException(409,'Нельзя отключить свою учётную запись')
    row.active=not row.active
    if not row.active:
        from sqlalchemy import delete
        db.execute(delete(m.UserSession).where(m.UserSession.user_id==row.id))
    audit(db,user,'toggle_access','users',row.id)
    return serialize(row)

@router.post('/notifications/{id}/read')
def mark_read(id: str,user=Depends(current_user),db: Session=Depends(get_db, scope='function')):
    item=get(db,user,m.Notification,id)
    item.read=True
    return {'ok':True}
