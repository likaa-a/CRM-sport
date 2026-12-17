from pathlib import Path
from uuid import uuid4
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from fastapi import APIRouter, Depends, HTTPException, Request, UploadFile, File as Upload, Form
from fastapi.responses import FileResponse
from pydantic import Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session
from app import models as m
from app.core.db import get_db
from app.core.config import settings
from app.core.security import current_user, require
from app.schemas import Input, PublicApplication
from app.services.access import get, serialize, audit
from app.api.auth import throttle
from app.integrations.providers import LocalFileStorage, DaDataGateway, IntegrationDisabled

router=APIRouter(tags=['Организация и публичная запись'])

class SettingsInput(Input):
    name: str = Field(min_length=2,max_length=200)
    timezone: str
    description: str = Field(default='',max_length=5000)
    phone: str = Field(default='',max_length=30)
    email: str = Field(default='',max_length=254)
    address: str = Field(default='',max_length=500)
    @field_validator('timezone')
    @classmethod
    def zone(cls,value):
        try:
            ZoneInfo(value)
        except ZoneInfoNotFoundError:
            raise ValueError('Неизвестный часовой пояс IANA')
        return value

@router.get('/settings')
def organization(user=Depends(current_user),db: Session=Depends(get_db, scope='function')):
    org=serialize(db.get(m.Organization,user.organization_id))
    org['integrations']={'max':False,'dadata':bool(settings().dadata_token),'yandex_maps':bool(settings().yandex_maps_key),'smtp':bool(settings().smtp_host)}
    return org

@router.patch('/settings')
def update_settings(data: SettingsInput,user=Depends(current_user),db: Session=Depends(get_db, scope='function')):
    require(user,'ADMIN')
    org=db.get(m.Organization,user.organization_id)
    for key,value in data.model_dump().items():
        setattr(org,key,value)
    audit(db,user,'update','settings',org.id)
    return serialize(org)

@router.get('/public/{slug}')
def public_school(slug: str,db: Session=Depends(get_db, scope='function')):
    org=db.scalar(select(m.Organization).where(m.Organization.slug==slug))
    if not org:
        raise HTTPException(404,'Спортивная школа не найдена')
    def rows(model,*conditions):
        return db.scalars(select(model).where(model.organization_id==org.id,*conditions)).all()
    return {'organization':serialize(org),'directions':[serialize(x) for x in rows(m.Direction)],'groups':[{'id':x.id,'name':x.name,'direction_id':x.direction_id,'age_category':x.age_category,'level':x.level,'price':x.price,'capacity':x.capacity} for x in rows(m.Group,m.Group.status=='active')],'coaches':[{'id':x.id,'name':x.name,'specialization':x.specialization,'qualification':x.qualification} for x in rows(m.Coach,m.Coach.status=='active')],'schedule':[{'id':x.id,'group_id':x.group_id,'starts_at':x.starts_at,'ends_at':x.ends_at} for x in rows(m.TrainingSession,m.TrainingSession.starts_at>=m.now(),m.TrainingSession.status!='cancelled')][:100],'news':[serialize(x) for x in rows(m.News,m.News.audience.in_(['public','all']),m.News.publish_at<=m.now())],'maps_key':settings().yandex_maps_key}

@router.post('/public/{slug}/applications',status_code=201)
def public_application(slug: str,data: PublicApplication,request: Request,db: Session=Depends(get_db, scope='function')):
    throttle(db,'public:'+request.client.host,5)
    if data.website:
        raise HTTPException(422,'Форма не принята')
    org=db.scalar(select(m.Organization).where(m.Organization.slug==slug))
    if not org:
        raise HTTPException(404,'Школа не найдена')
    return persist_application(db,org,data)

def persist_application(db,org,data):
    for value,model in [(data.direction_id,m.Direction),(data.group_id,m.Group)]:
        if value:
            ref=db.get(model,value)
            if not ref or ref.organization_id!=org.id:
                raise HTTPException(422,'Направление или группа не найдены')
    row=m.Application(organization_id=org.id,**data.model_dump(exclude={'consent','website'}))
    db.add(row)
    db.flush()
    db.add(m.ApplicationHistory(organization_id=org.id,application_id=row.id,status='new',comment='Публичная форма; согласие получено'))
    for uid in db.scalars(select(m.User.id).where(m.User.organization_id==org.id,m.User.role=='ADMIN',m.User.active.is_(True))):
        db.add(m.Notification(organization_id=org.id,user_id=uid,title='Новая заявка на тренировку',body=f'{row.child_name} — свяжитесь с родителем в разделе заявок.'))
    return {'id':row.id,'message':'Заявка принята. Администратор школы свяжется с вами.'}

@router.post('/files',status_code=201)
async def upload(file: UploadFile=Upload(...),student_id: str | None=Form(None),user=Depends(current_user),db: Session=Depends(get_db, scope='function')):
    require(user,'ADMIN')
    if student_id:
        get(db,user,m.Student,student_id)
    content=await file.read(5*1024*1024+1)
    if len(content)>5*1024*1024:
        raise HTTPException(413,'Максимальный размер файла — 5 МБ')
    mime='application/pdf' if content.startswith(b'%PDF-') else 'image/png' if content.startswith(b'\x89PNG\r\n\x1a\n') else 'image/jpeg' if content.startswith(b'\xff\xd8\xff') else None
    if not mime or mime!=file.content_type:
        raise HTTPException(422,'Разрешены PDF, PNG и JPEG с корректным форматом')
    key=str(uuid4())
    LocalFileStorage(settings().upload_dir).put(key,content)
    row=m.File(organization_id=user.organization_id,name=Path(file.filename or 'document').name[:200],storage_key=key,content_type=mime,size=len(content),student_id=student_id,owner_id=user.id)
    db.add(row)
    db.flush()
    audit(db,user,'upload','files',row.id)
    return serialize(row)

@router.get('/files/{id}')
def download(id: str,user=Depends(current_user),db: Session=Depends(get_db, scope='function')):
    row=get(db,user,m.File,id)
    path=LocalFileStorage(settings().upload_dir).path(row.storage_key)
    if not path.is_file():
        raise HTTPException(404,'Файл отсутствует в хранилище')
    return FileResponse(path,media_type=row.content_type,filename=row.name,headers={'X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store'})


@router.get('/settings/address-suggestions')
def addresses(q: str, user=Depends(current_user)):
    require(user,'ADMIN')
    if len(q)<3 or len(q)>300:
        raise HTTPException(422,'Введите от 3 до 300 символов')
    import httpx
    try:
        return DaDataGateway(settings().dadata_token).suggest(q)
    except IntegrationDisabled:
        raise HTTPException(503,'DaData не подключена')
    except httpx.HTTPError:
        raise HTTPException(502,'Сервис адресов временно недоступен')


class FormsSubmission(PublicApplication):
    submission_id: str = Field(min_length=1,max_length=200)

@router.post('/integrations/yandex-forms',status_code=201)
def yandex_forms(data: FormsSubmission,request: Request,db: Session=Depends(get_db, scope='function')):
    import secrets
    config=settings()
    if not config.yandex_forms_secret or not config.yandex_forms_slug:
        raise HTTPException(503,'Приём заявок из Яндекс Форм не настроен')
    if not secrets.compare_digest(request.headers.get('x-forms-secret',''),config.yandex_forms_secret):
        raise HTTPException(403,'Неверный ключ интеграции')
    org=db.scalar(select(m.Organization).where(m.Organization.slug==config.yandex_forms_slug).with_for_update())
    if not org:
        raise HTTPException(503,'Организация интеграции не найдена')
    existing=db.scalar(select(m.IntegrationReceipt).where(m.IntegrationReceipt.organization_id==org.id,m.IntegrationReceipt.source=='yandex-forms',m.IntegrationReceipt.external_id==data.submission_id))
    if existing:
        return {'id':existing.application_id,'duplicate':True}
    payload=PublicApplication(**data.model_dump(exclude={'submission_id'}))
    if payload.website:
        raise HTTPException(422,'Форма не принята')
    result=persist_application(db,org,payload)
    db.add(m.IntegrationReceipt(organization_id=org.id,source='yandex-forms',external_id=data.submission_id,application_id=result['id']))
    return result
