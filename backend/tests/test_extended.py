from datetime import date,timedelta
from sqlalchemy import select
from app import models as m
from app.core.config import settings
from app.tasks import run
from conftest import setup_school,create,login,training


def test_family_shares_balance_and_rejects_unrelated_child(world):
    c,coach,hall,group,student,other,tariff=setup_school(world)
    family=create(c,'subscription-types',name='Семейный',kind='family',price='8000',duration_days=30,visits=12,freeze_days=7)
    sub=create(c,'subscriptions',student_id=student['id'],type_id=family['id'],starts_on=(date.today()-timedelta(days=2)).isoformat())
    assert c.post(f"/api/v1/subscriptions/{sub['id']}/members",json={'student_id':other['id']}).status_code==409
    parent=c.get('/api/v1/parents').json()['items'][0]
    create(c,'parent-links',parent_id=parent['id'],student_id=other['id'])
    assert c.post(f"/api/v1/subscriptions/{sub['id']}/members",json={'student_id':other['id']}).status_code==201
    assert c.post(f"/api/v1/groups/{group['id']}/enroll",json={'student_id':other['id']}).status_code==200
    _,session=training(c,coach,hall,group)
    marks={'marks':[{'student_id':x['id'],'status':'present'} for x in [student,other]]}
    result=c.put('/api/v1/attendance/'+session['id'],json=marks)
    assert result.status_code==200,result.text
    assert c.get('/api/v1/subscriptions/'+sub['id']).json()['remaining']==10
    assert c.post('/api/v1/subscriptions',json={'student_id':other['id'],'type_id':tariff['id'],'starts_on':date.today().isoformat()}).status_code==409


def test_yandex_forms_secret_and_idempotency(world,monkeypatch):
    config=settings();monkeypatch.setattr(config,'yandex_forms_secret','only-test-secret');monkeypatch.setattr(config,'yandex_forms_slug',world['org'].slug)
    c=world['client'];body={'submission_id':'form-answer-1','parent_name':'Родитель','phone':'+79990000000','child_name':'Ребёнок','child_age':9,'consent':True}
    assert c.post('/api/v1/integrations/yandex-forms',json=body).status_code==403
    headers={'X-Forms-Secret':'only-test-secret'}
    first=c.post('/api/v1/integrations/yandex-forms',headers=headers,json=body)
    second=c.post('/api/v1/integrations/yandex-forms',headers=headers,json=body)
    assert first.status_code==second.status_code==201
    assert first.json()['id']==second.json()['id']
    assert second.json()['duplicate'] is True


def test_internal_reminders_are_idempotent(world):
    c,coach,hall,group,student,other,tariff=setup_school(world)
    sub=create(c,'subscriptions',student_id=student['id'],type_id=tariff['id'],starts_on=(date.today()-timedelta(days=28)).isoformat())
    create(c,'news',title='Новость',body='Текст',audience='all')
    db=world['db'];count=run(db);db.commit()
    assert count==6
    assert run(db)==0
    db.commit()
    assert len(db.scalars(select(m.Notification)).all())==6


def test_settings_and_session_are_committed_before_response(world):
    c=login(world)
    assert c.get('/api/v1/settings').status_code==200
    assert c.get('/api/v1/settings').json()['name']=='Тестовая школа'
    assert c.patch('/api/v1/settings',json={'name':'Школа','timezone':'Unknown/Zone'}).status_code==422


def test_invalid_foreign_identifier_returns_unified_error(world):
    c=login(world)
    response=c.post('/api/v1/coaches',json={'name':'Тренер','user_id':'not-a-uuid'})
    assert response.status_code==422
    assert 'error' in response.json()
    assert 'password_hash' not in response.text
