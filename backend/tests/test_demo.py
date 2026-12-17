import json
from app.core.config import settings
from conftest import PASSWORD


def test_demo_credentials_are_local_opt_in_and_match_active_accounts(world, monkeypatch, tmp_path):
    cfg = settings()
    db, client = world['db'], world['client']
    world['org'].slug = 'demo'
    entries = {}
    for role, user in world['users'].items():
        user.email = role.lower() + '@demo.example.com'
        entries[role] = {'email': user.email, 'password': PASSWORD, 'ignored': 'private'}
    db.commit()
    path = tmp_path / 'demo.json'
    path.write_text(json.dumps(entries), encoding='utf-8')
    monkeypatch.setattr(cfg, 'demo_access_file', path)
    monkeypatch.setattr(cfg, 'public_url', 'http://localhost:8088')
    monkeypatch.setattr(cfg, 'production', False)
    monkeypatch.setattr(cfg, 'show_demo_accounts', False)
    url = '/api/v1/auth/demo-accounts'

    def get(host='localhost', site='same-origin'):
        return client.get(url, headers={'Host': host, 'Sec-Fetch-Site': site})

    assert get().json() == []
    monkeypatch.setattr(cfg, 'show_demo_accounts', True)
    response = get()
    assert response.headers['cache-control'] == 'no-store'
    assert response.json() == [
        dict(role=role, email=item['email'], password=PASSWORD)
        for role, item in entries.items()
    ]
    assert get('crm.example.com').json() == []
    assert get(site='cross-site').json() == []
    monkeypatch.setattr(cfg, 'production', True)
    assert get().json() == []
    monkeypatch.setattr(cfg, 'production', False)
    world['users']['ADMIN'].organization_id = world['other'].id
    world['users']['COACH'].active = False
    world['users']['PARENT'].role = 'ADMIN'
    db.commit()
    entries['ACCOUNTANT']['password'] = 'stale-value'
    path.write_text(json.dumps(entries), encoding='utf-8')
    assert get().json() == []
    path.unlink()
    assert get().json() == []