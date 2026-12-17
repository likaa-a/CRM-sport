import json,secrets
from pathlib import Path
from uuid import uuid4
from app.core.db import SessionLocal
from app.core.security import hasher
from app.cli import ensure_roles
from app import models as m
with SessionLocal.begin() as db:
    ensure_roles(db)
    org=m.Organization(name='Школа E2E',slug='e2e-'+uuid4().hex[:8])
    db.add(org);db.flush()
    credentials={'slug':org.slug}
    for role,name in [('ADMIN','Администратор E2E'),('COACH','Тестовый тренер'),('ACCOUNTANT','Бухгалтер E2E'),('PARENT','Тестовый родитель')]:
        password=secrets.token_urlsafe(18)
        email=role.lower()+'-'+uuid4().hex[:8]+'@example.com'
        user=m.User(organization_id=org.id,name=name,email=email,role=role,password_hash=hasher.hash(password))
        db.add(user);db.flush()
        credentials[role]={'email':email,'password':password,'id':user.id}
    output=Path(__file__).resolve().parents[1]/'.local/e2e-access.json';output.parent.mkdir(exist_ok=True)
    output.write_text(json.dumps(credentials),encoding='utf-8')
print('Изолированная E2E-организация создана; доступ сохранён в .local/e2e-access.json')
