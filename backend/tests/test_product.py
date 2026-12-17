from datetime import datetime, timedelta

import pytest
from conftest import setup_school, create, login, training
from app.api.registry import RESOURCES
from app import models as m

API = '/api/v1/'


def test_confirm_parent_reuse(world):
    c, *_ = setup_school(world)
    parent = c.get(API+'parents').json()['items'][0]
    app = create(c,'public/'+world['org'].slug+'/applications',parent_name='Ирина',
                 phone='8 (999) 000-00-00',child_name='Мария',child_age=9,consent=True)
    url = API+'applications/'+app['id']
    assert [r['id'] for r in c.get(url+'/parent-matches').json()] == [parent['id']]
    body = {'birth_date':'2017-04-01'}
    assert c.post(url+'/convert',json=body).status_code == 409
    assert c.post(url+'/convert',json=dict(body,parent_id=world['foreign'].id)).status_code == 409
    student = c.post(url+'/convert',json=dict(body,parent_id=parent['id'])).json()
    assert c.get(API+'parents').json()['total']==1
    assert c.get(API+'parent-links?student_id='+student['id']).json()['items'][0]['parent_id']==parent['id']
    assert c.post(url+'/convert',json=body).status_code==409
    assert login(world,'PARENT').get(url+'/parent-matches').status_code == 403


def test_retry_finance_and_filtered_export(world):
    c, _, _, _, student, *_ = setup_school(world)
    c = login(world,'ACCOUNTANT')
    data=dict(student_id=student['id'],method='cash',amount='700',idempotency_key='test-payment')
    payment=create(c,'payments',**data)
    assert create(c,'payments',**data)['id']==payment['id']
    create(c,'payments',**dict(data,method='transfer',idempotency_key='test-payment2'))
    assert 'transfer' not in c.get(API+'exports/payments?method=cash').text
    assert payment['id'] in c.get(API+'exports/payments?q=Первый&method=cash').text
    path='payments/'+payment['id']+'/refund'
    refund=dict(amount='100',reason='Коррекция',idempotency_key='test-refund')
    original=create(c,path,**refund)
    assert create(c,path,**refund)['id']==original['id']
    assert c.post(API+path,json=dict(refund,amount=50)).status_code==409
    assert c.get(API+'refunds').json()['total']==1
    assert not c.get(API+'refunds?method=transfer').json()['items']
    for resource,row in [('payments',payment),('refunds',original)]:
        assert c.patch(API+resource+'/'+row['id'],json={'amount':20}).status_code==405
        assert c.delete(API+resource+'/'+row['id']).status_code==405


def test_series_transaction(world):
    c, coach, hall, group, *_=setup_school(world)
    data,_=training(c,coach,hall,group,30)
    start=m.now()+timedelta(days=1)
    def slot(days):
        t=start+timedelta(days=days)
        return dict(data,starts_at=t.isoformat(),ends_at=(t+timedelta(hours=1)).isoformat())
    series=create(c,'schedule',**slot(0),repeat_weeks=3)
    create(c,'schedule',**slot(15))
    url=API+'schedule/'+series[1]['id']
    assert c.patch(url+'?scope=all',json=slot(8)).status_code==409
    def stamp(row): return datetime.fromisoformat(row['starts_at'])
    assert stamp(c.get(url).json())==stamp(series[1])
    assert c.patch(url+'?scope=future',json=slot(9)).status_code==200
    updated=[c.get(API+'schedule/'+x['id']).json() for x in series]
    assert stamp(updated[0])==stamp(series[0])
    assert updated[1]['recurring_id']==updated[2]['recurring_id']!=updated[0]['recurring_id']
    assert stamp(updated[2])!=stamp(series[2])
    assert c.patch(url+'?scope=one',json=slot(10)).status_code==200
    assert c.get(API+'schedule/'+series[2]['id']).json()['starts_at']==updated[2]['starts_at']


def test_appeals_and_achievements(world):
    c, coach, hall, group, child, other, _=setup_school(world)
    _,session=training(c,coach,hall,group)
    c=login(world,'PARENT')
    request=dict(user_id=world['users']['ADMIN'].id,subject='Запись',body='Прошу записать',
                 kind='enroll',student_id=child['id'],group_id=group['id'],status='closed',result='ok')
    assert c.post(API+'appeals',json=dict(request,student_id=other['id'])).status_code==404
    item=create(c,'appeals',**request)
    assert item['status']=='new' and not item['result'] and item['user_id']==world['users']['PARENT'].id
    url=API+'appeals/'+item['id']
    assert c.patch(url,json={'status':'closed'}).status_code==403
    c=login(world,'ADMIN')
    assert c.patch(url,json={'status':'closed'}).status_code==422
    assert c.patch(url,json={'status':'closed','result':'Подтверждено'}).status_code==200
    assert login(world,'PARENT').get(url).json()['result']=='Подтверждено'
    c=login(world,'COACH')
    assert c.get(API+'workday').json()['pending'][0]['id']==session['id']
    assert 'price' not in c.get(API+'groups/'+group['id']).json()
    achievement=dict(name='Кубок',date='2025-01-01',student_id=child['id'])
    create(c,'achievements',**achievement)
    assert c.post(API+'achievements',json=dict(achievement,student_id=other['id'])).status_code==404


@pytest.mark.parametrize('role',['ADMIN','ACCOUNTANT','COACH','PARENT'])
def test_resource_matrix(world,role):
    c=login(world,role)
    common={'students','parents','parent-links','groups','memberships','directions','notifications'}
    finance={'subscriptions','subscription-types','subscription-members','payments','refunds','freezes'}
    lessons={'schedule','coaches','attendance','halls','news','competitions','participants','achievements','files','appeals'}
    allowed={'ADMIN':set(RESOURCES),'ACCOUNTANT':common|finance,'PARENT':common|finance|lessons,
             'COACH':common|lessons}[role]
    for name in RESOURCES:
        assert c.get(API+name).status_code==(200 if name in allowed else 403),name
    assert c.get(API+'students/'+world['foreign'].id).status_code==404
    assert c.get(API+'workday').status_code==(200 if role in ('ADMIN','COACH') else 403)


@pytest.mark.parametrize("role",["COACH","PARENT","ACCOUNTANT"])
def test_registry_write_boundaries(world,role):
    from app.api.registry import EDITABLE
    c, _, _, _, student, *_ = setup_school(world)
    c=login(world,role)
    for name in EDITABLE:
        resource=API+name+'/'+student['id']
        assert c.patch(resource,json={}).status_code==403, name
        assert c.delete(resource).status_code==403, name
    assert c.post(API+'students',json={'name':'Новый','birth_date':'2016-01-01'}).status_code==403
    assert c.post(API+'users/'+world['users']['ADMIN'].id+'/toggle').status_code==403
    if role!='ACCOUNTANT':
        assert c.post(API+'payments',json={'student_id':student['id'],'amount':'100',
                        'method':'cash','idempotency_key':'test-denied'}).status_code==403
        assert c.get(API+'exports/payments').status_code==403
    else:
        assert 'medical_until' not in c.get(API+'students/'+student['id']).json()


def test_workday_and_child_scope(world):
    c,coach,hall,group,student,other,tariff=setup_school(world)
    _,lesson=training(c,coach,hall,group)
    today=c.get(API+'analytics').json()['today']
    c.patch(API+'students/'+student['id'],json={'medical_until':today}).raise_for_status()
    sub=create(c,'subscriptions',student_id=student['id'],type_id=tariff['id'],starts_on=today)
    tasks=c.get(API+'workday').json()['tasks']
    assert tasks['medical'][0]['id']==student['id']
    assert tasks['pending'][0]['id']==lesson['id']
    assert tasks['places'][0]['count']==1
    assert tasks['debts'][0]['id']==sub['id']
    assert c.get(API+'subscriptions/'+sub['id']).json()['debt']==c.get(API+'subscriptions?debt=1').json()['items'][0]['debt']
    c=login(world,'PARENT')
    assert c.get(API+'schedule?student_id='+student['id']).json()['total']==1
    assert c.get(API+'schedule?student_id='+other['id']).status_code==404
    for kind in ['absence','freeze','payment','transfer']:
        item=create(c,'appeals',kind=kind,student_id=student['id'],user_id=world['users']['PARENT'].id,
                    group_id=group['id'] if kind=='transfer' else None,requested_on=today,subject='Вопрос',body='Комментарий')
        assert item['student_id']==student['id'] and item['kind']==kind
