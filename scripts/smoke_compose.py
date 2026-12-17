import httpx,json
from pathlib import Path
access=json.loads(Path('.local/compose-demo-access.json').read_text('utf-8'))
with httpx.Client(base_url='http://localhost:8088',headers={'Origin':'http://localhost:8088'}) as c:
    assert c.get('/api/ready').status_code==200
    for role in ['ADMIN','COACH','ACCOUNTANT','PARENT']:
        c.cookies.clear()
        r=c.post('/api/v1/auth/login',json={'email':access[role]['email'],'password':access[role]['password']})
        assert r.status_code==200,(role,r.status_code)
        assert c.get('/api/v1/auth/me').json()['role']==role
        assert c.get('/api/v1/settings').status_code==200
        print(role+': login, session, organization OK')
    assert c.get('/school/demo').status_code==200
    assert c.get('/api/v1/public/demo').status_code==200
    print('Compose ready; public school OK')
