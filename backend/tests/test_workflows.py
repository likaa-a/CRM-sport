from datetime import date, timedelta
from sqlalchemy import select
from app import models as m
from app.core.security import hasher, digest
from conftest import login,create,setup_school,training,PASSWORD


def test_real_auth_csrf_sessions_logout(world):
    c=world['client']
    assert c.get('/api/v1/students').status_code==401
    assert c.post('/api/v1/auth/login',json={'email':world['users']['ADMIN'].email,'password':'wrong'}).status_code==401
    c=login(world)
    assert 'HttpOnly' in c.cookies.jar._cookies['testserver.local']['/']['sektsiya_session']._rest
    assert c.get('/api/v1/auth/me').json()['role']=='ADMIN'
    assert 'password_hash' not in c.get('/api/v1/auth/me').json()
    token=c.headers.pop('X-CSRF-Token')
    assert c.post('/api/v1/students',json={'name':'Ученик','birth_date':'2016-01-01'}).status_code==403
    c.headers['X-CSRF-Token']=token
    assert len(c.get('/api/v1/auth/sessions').json())==1
    assert c.post('/api/v1/auth/logout').status_code==200
    assert c.get('/api/v1/auth/me').status_code==401


def test_bruteforce_throttle(world):
    c=world['client']
    for _ in range(8):
        assert c.post('/api/v1/auth/login',json={'email':world['users']['ADMIN'].email,'password':'wrong'}).status_code==401
    assert c.post('/api/v1/auth/login',json={'email':world['users']['ADMIN'].email,'password':PASSWORD}).status_code==429


def test_origin_validation(world):
    c=login(world)
    assert c.post('/api/v1/students',headers={'Origin':'https://evil.example'},json={'name':'Ученик','birth_date':'2016-01-01'}).status_code==403


def test_student_crud_validation_and_tenant_isolation(world):
    c=login(world)
    s=create(c,'students',name='Тестовый спортсмен',birth_date='2016-01-01')
    assert c.get('/api/v1/students?q=спортсмен').json()['total']==1
    assert c.patch('/api/v1/students/'+s['id'],json={'rank':'III юношеский'}).status_code==200
    assert c.get('/api/v1/students/'+world['foreign'].id).status_code==404
    assert c.patch('/api/v1/students/'+s['id'],json={'organization_id':world['other'].id}).status_code==422
    assert c.post('/api/v1/students',json={'name':'Тест','birth_date':'2099-01-01'}).status_code==422
    assert c.delete('/api/v1/students/'+s['id']).status_code==200


def test_parent_and_coach_access(world):
    c,coach,hall,group,student,other,tariff=setup_school(world)
    c=login(world,'PARENT')
    assert [x['id'] for x in c.get('/api/v1/students').json()['items']]==[student['id']]
    assert c.get('/api/v1/students/'+other['id']).status_code==404
    assert c.post('/api/v1/students',json={'name':'Запрещено','birth_date':'2016-01-01'}).status_code==403
    assert c.get('/api/v1/users').status_code==403
    c=login(world,'COACH')
    assert c.get('/api/v1/students').json()['total']==1
    assert c.get('/api/v1/payments').status_code==403
    assert c.post('/api/v1/groups',json={'name':'Нет','capacity':2}).status_code==403


def test_cross_tenant_foreign_key_rejected(world):
    c,coach,hall,group,student,other,tariff=setup_school(world)
    assert c.post(f"/api/v1/groups/{group['id']}/enroll",json={'student_id':world['foreign'].id}).status_code==404
    assert c.post('/api/v1/parent-links',json={'parent_id':'missing','student_id':student['id']}).status_code==422


def test_group_capacity_waitlist_and_dependencies(world):
    c,coach,hall,group,student,other,tariff=setup_school(world)
    assert c.patch('/api/v1/groups/'+group['id'],json={'capacity':1}).status_code==200
    assert c.post(f"/api/v1/groups/{group['id']}/enroll",json={'student_id':other['id']}).status_code==409
    result=c.post(f"/api/v1/groups/{group['id']}/enroll",json={'student_id':other['id'],'waitlist':True})
    assert result.status_code==200 and result.json()['status']=='waiting'
    assert c.delete('/api/v1/groups/'+group['id']).status_code==409


def test_schedule_conflicts_each_resource_and_adjacency(world):
    c,coach,hall,group,student,other,tariff=setup_school(world)
    data,session=training(c,coach,hall,group)
    assert c.post('/api/v1/schedule',json=data).status_code==409
    coach2=create(c,'coaches',name='Второй тренер')
    hall2=create(c,'halls',name='Второй зал',capacity=10)
    group2=create(c,'groups',name='Вторая группа',capacity=10)
    for payload in [{**data,'group_id':group2['id'],'hall_id':hall2['id']},{**data,'group_id':group2['id'],'coach_id':coach2['id']},{**data,'hall_id':hall2['id'],'coach_id':coach2['id']}]:
        assert c.post('/api/v1/schedule',json=payload).status_code==409
    start=m.now()+timedelta(days=2)
    data.update(starts_at=start.isoformat(),ends_at=(start+timedelta(hours=1)).isoformat(),repeat_weeks=3)
    assert len(create(c,'schedule',**data))==3
    data.update(starts_at=data['ends_at'],ends_at=(start+timedelta(hours=2)).isoformat(),repeat_weeks=1)
    assert c.post('/api/v1/schedule',json=data).status_code==201


def test_attendance_debits_once_and_reverses(world):
    c,coach,hall,group,student,other,tariff=setup_school(world)
    data,session=training(c,coach,hall,group)
    sub=create(c,'subscriptions',student_id=student['id'],type_id=tariff['id'],starts_on=(date.today()-timedelta(days=3)).isoformat())
    c=login(world,'COACH')
    payload={'marks':[{'student_id':student['id'],'status':'present'}]}
    assert c.put('/api/v1/attendance/'+session['id'],json=payload).status_code==200
    assert c.put('/api/v1/attendance/'+session['id'],json=payload).status_code==200
    world['db'].expire_all()
    assert world['db'].get(m.Subscription,sub['id']).remaining==7
    payload['marks'][0]['status']='absent'
    assert c.put('/api/v1/attendance/'+session['id'],json=payload).status_code==200
    world['db'].expire_all()
    assert world['db'].get(m.Subscription,sub['id']).remaining==8
    series=c.get('/api/v1/analytics',params={'start':(date.today()-timedelta(days=4)).isoformat()}).json()['series']
    marked_days=[d for d in series if d['marked']]
    assert len(marked_days)==1
    assert marked_days[0]['marked']==1 and marked_days[0]['attendance']==0
    payload['marks'][0]['student_id']=other['id']
    assert c.put('/api/v1/attendance/'+session['id'],json=payload).status_code==404


def test_subscription_freeze_renew_boundaries(world):
    c,coach,hall,group,student,other,tariff=setup_school(world)
    from zoneinfo import ZoneInfo
    today=m.now().astimezone(ZoneInfo(world['org'].timezone)).date()
    sub=create(c,'subscriptions',student_id=student['id'],type_id=tariff['id'],starts_on=today.isoformat())
    assert c.post('/api/v1/subscriptions',json={'student_id':student['id'],'type_id':tariff['id'],'starts_on':today.isoformat()}).status_code==409
    payload={'starts_on':today.isoformat(),'ends_on':(today+timedelta(days=2)).isoformat()}
    assert c.post(f"/api/v1/subscriptions/{sub['id']}/freeze",json=payload).status_code==200
    assert c.post(f"/api/v1/subscriptions/{sub['id']}/freeze",json=payload).status_code==409
    assert c.get('/api/v1/subscriptions').json()['items'][0]['effective_status']=='frozen'
    assert c.post(f"/api/v1/subscriptions/{sub['id']}/resume").status_code==200
    r=c.post(f"/api/v1/subscriptions/{sub['id']}/renew")
    assert r.status_code==201
    assert r.json()['starts_on']==(date.fromisoformat(sub['ends_on'])+timedelta(days=1)).isoformat()
    assert c.post(f"/api/v1/subscriptions/{sub['id']}/freeze",json=payload).status_code==409


def test_payment_decimal_idempotency_refund_and_immutability(world):
    c,coach,hall,group,student,other,tariff=setup_school(world)
    sub=create(c,'subscriptions',student_id=student['id'],type_id=tariff['id'],starts_on=date.today().isoformat())
    c=login(world,'ACCOUNTANT')
    payload={'student_id':student['id'],'subscription_id':sub['id'],'amount':'4799.99','method':'cash','idempotency_key':'test-payment-1'}
    payment=create(c,'payments',**payload)
    again=create(c,'payments',**payload)
    assert payment['id']==again['id']
    assert c.patch('/api/v1/payments/'+payment['id'],json={'amount':'1'}).status_code==405
    assert c.delete('/api/v1/payments/'+payment['id']).status_code==405
    assert c.get('/api/v1/subscriptions').json()['items'][0]['debt']=='0.01'
    assert c.post(f"/api/v1/payments/{payment['id']}/refund",json={'amount':'4800','reason':'Проверка'}).status_code==409
    assert c.post(f"/api/v1/payments/{payment['id']}/refund",json={'amount':'100.01','reason':'Частичный возврат'}).status_code==201
    assert c.get('/api/v1/subscriptions').json()['items'][0]['debt']=='100.02'
    assert c.post('/api/v1/payments',json={**payload,'amount':'1'}).status_code==409


def test_public_form_consent_conversion_and_notifications(world):
    c=world['client'];slug=world['org'].slug
    data={'parent_name':'Родитель','phone':'+79990000000','child_name':'Ребёнок','child_age':9,'consent':True}
    assert c.post(f'/api/v1/public/{slug}/applications',json={**data,'consent':False}).status_code==422
    assert c.post(f'/api/v1/public/{slug}/applications',json={**data,'website':'spam'}).status_code==422
    result=c.post(f'/api/v1/public/{slug}/applications',json=data)
    assert result.status_code==201
    c=login(world)
    aid=result.json()['id']
    assert c.get('/api/v1/notifications').json()['total']==1
    converted=c.post(f'/api/v1/applications/{aid}/convert',json={'birth_date':'2016-01-01'})
    assert converted.status_code==200
    assert c.get('/api/v1/parent-links').json()['total']==1
    assert c.post(f'/api/v1/applications/{aid}/convert',json={'birth_date':'2016-01-01'}).status_code==409


def test_password_reset_single_use_revokes_sessions(world):
    c=login(world)
    reset=m.PasswordReset(organization_id=world['org'].id,user_id=world['users']['ADMIN'].id,token_hash=digest('test-reset-token'),expires_at=m.now()+timedelta(minutes=15))
    world['db'].add(reset);world['db'].commit()
    data={'token':'test-reset-token','password':'Brand-new-strong-password!'}
    assert c.post('/api/v1/auth/reset-password',json=data).status_code==200
    assert c.get('/api/v1/auth/me').status_code==401
    assert c.post('/api/v1/auth/reset-password',json=data).status_code==400


def test_private_file_validation_and_parent_scope(world):
    c,coach,hall,group,student,other,tariff=setup_school(world)
    assert c.post('/api/v1/files',files={'file':('bad.html',b'<script>x</script>','text/html')}).status_code==422
    r=c.post('/api/v1/files',data={'student_id':other['id']},files={'file':('document.pdf',b'%PDF-1.7\nTest','application/pdf')})
    assert r.status_code==201
    file_id=r.json()['id']
    assert 'storage_key' not in r.json()
    c=login(world,'PARENT')
    assert c.get('/api/v1/files/'+file_id).status_code==404


def test_competition_medical_admission(world):
    c,coach,hall,group,student,other,tariff=setup_school(world)
    comp=create(c,'competitions',name='Кубок',date=date.today().isoformat(),location='Зал')
    payload={'competition_id':comp['id'],'student_id':student['id'],'status':'approved'}
    assert c.post('/api/v1/participants',json=payload).status_code==409
    assert c.patch('/api/v1/students/'+student['id'],json={'medical_until':(date.today()+timedelta(days=10)).isoformat()}).status_code==200
    assert c.post('/api/v1/participants',json=payload).status_code==201


def test_analytics_empty_real_zero_and_export_formula_safety(world):
    c=login(world)
    stats=c.get('/api/v1/analytics')
    assert stats.status_code==200,stats.text
    assert stats.json()['students']==0
    assert all(d['marked']==0 for d in stats.json()['series'])
    assert stats.json()['revenue']=='0'
    create(c,'students',name='=SUM(A1)',birth_date='2016-01-01')
    assert "'=SUM(A1)" in c.get('/api/v1/exports/students').text
