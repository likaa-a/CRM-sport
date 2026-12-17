import os
from datetime import date, timedelta
from uuid import uuid4
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from app.main import app
from app.core.db import get_db
from app.core.security import hasher
from app import models as m

PASSWORD='Only-for-isolated-tests-2026!'

@pytest.fixture
def world():
    url=os.environ.get('TEST_DATABASE_URL','postgresql+psycopg://sektsiya:sektsiya@localhost:55432/sektsiya_test')
    assert url.rsplit('/',1)[-1].endswith('_test'), 'Tests require a dedicated database ending in _test'
    engine=create_engine(url)
    connection=engine.connect()
    outer=connection.begin()
    db=Session(bind=connection,join_transaction_mode='create_savepoint',expire_on_commit=False)
    for role in ['ADMIN','COACH','ACCOUNTANT','PARENT']:
        if not db.get(m.Role,role):db.add(m.Role(name=role))
    db.flush()
    org=m.Organization(name='Тестовая школа',slug='test-'+uuid4().hex[:8])
    other=m.Organization(name='Другая школа',slug='other-'+uuid4().hex[:8])
    db.add_all([org,other]);db.flush()
    users={}
    for role in ['ADMIN','COACH','ACCOUNTANT','PARENT']:
        row=m.User(organization_id=org.id,name=role,email=role.lower()+uuid4().hex[:6]+'@example.com',role=role,password_hash=hasher.hash(PASSWORD))
        db.add(row);db.flush();users[role]=row
    foreign=m.Student(organization_id=other.id,name='Чужой ученик',birth_date=date(2016,1,1))
    db.add(foreign);db.commit()
    def override():
        try:
            yield db
            db.commit()
        except Exception:
            db.rollback()
            raise
    app.dependency_overrides[get_db]=override
    with TestClient(app) as client:
        yield {'db':db,'client':client,'org':org,'other':other,'users':users,'foreign':foreign}
    app.dependency_overrides.clear()
    db.close();outer.rollback();connection.close();engine.dispose()


def login(w,role='ADMIN'):
    c=w['client'];c.cookies.clear()
    r=c.post('/api/v1/auth/login',json={'email':w['users'][role].email,'password':PASSWORD})
    assert r.status_code==200,r.text
    c.headers['X-CSRF-Token']=c.cookies['sektsiya_csrf']
    return c


def create(c,resource,**data):
    r=c.post('/api/v1/'+resource,json=data)
    assert r.status_code==201,r.text
    return r.json()


def setup_school(w):
    c=login(w)
    coach=create(c,'coaches',name='Тренер',user_id=w['users']['COACH'].id)
    hall=create(c,'halls',name='Зал',capacity=12)
    group=create(c,'groups',name='Группа',coach_id=coach['id'],hall_id=hall['id'],capacity=2)
    student=create(c,'students',name='Первый ученик',birth_date='2016-01-01')
    student2=create(c,'students',name='Второй ученик',birth_date='2016-02-01')
    parent=create(c,'parents',name='Родитель',phone='+79990000000',user_id=w['users']['PARENT'].id)
    create(c,'parent-links',parent_id=parent['id'],student_id=student['id'])
    assert c.post(f"/api/v1/groups/{group['id']}/enroll",json={'student_id':student['id']}).status_code==200
    tariff=create(c,'subscription-types',name='8 занятий',kind='visits',price='4800.00',duration_days=30,visits=8,freeze_days=7)
    return c,coach,hall,group,student,student2,tariff


def training(c,coach,hall,group,offset=-1):
    start=m.now()+timedelta(days=offset)
    data={'group_id':group['id'],'coach_id':coach['id'],'hall_id':hall['id'],'starts_at':start.isoformat(),'ends_at':(start+timedelta(hours=1)).isoformat()}
    return data,create(c,'schedule',**data)[0]
