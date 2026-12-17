import json
from datetime import timedelta
from functools import lru_cache
from urllib.parse import urlsplit
from sqlalchemy import select, func, delete
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy.orm import Session
from app.core.db import get_db
from app.core.config import settings
from app.core.security import current_user, digest, verify_password, hasher, DUMMY_HASH, new_session
from app.models import Organization, User, UserSession, LoginAttempt, PasswordReset, now
from app.schemas import Login, PasswordChange, ResetRequest, ResetConfirm
from app.services.access import serialize, audit

router = APIRouter(prefix='/auth', tags=['Авторизация'])


@lru_cache(maxsize=4)
def _demo_password_matches(password: str, stored_hash: str) -> bool:
    # Only called with values from the local demo file and the matching demo account.
    return verify_password(password, stored_hash)


@router.get('/demo-accounts', include_in_schema=False)
def demo_accounts(request: Request, db: Session = Depends(get_db, scope='function')):
    config = settings()
    loopback = {'localhost', '127.0.0.1', '::1'}
    if (config.production or not config.show_demo_accounts
            or urlsplit(config.public_url).hostname not in loopback
            or request.url.hostname not in loopback
            or request.headers.get('sec-fetch-site') not in (None, 'same-origin')):
        return []
    try:
        credentials = json.loads(config.demo_access_file.read_text(encoding='utf-8-sig'))
    except (OSError, ValueError):
        return []
    if not isinstance(credentials, dict):
        return []
    roles = ('ADMIN', 'COACH', 'ACCOUNTANT', 'PARENT')
    emails = [role.lower() + '@demo.example.com' for role in roles]
    users = db.scalars(
        select(User).join(Organization, Organization.id == User.organization_id)
        .where(Organization.slug == 'demo', User.active.is_(True), User.email.in_(emails))
    )
    by_email = {user.email: user for user in users}
    result = []
    for role, email in zip(roles, emails):
        entry, user = credentials.get(role), by_email.get(email)
        if not user or user.role != role or not isinstance(entry, dict) or entry.get('email') != email:
            continue
        password = entry.get('password')
        if isinstance(password, str) and _demo_password_matches(password, user.password_hash):
            result.append({'role': role, 'email': email, 'password': password})
    return result

def throttle(db, key, limit=8):
    key = digest(key)
    count = db.scalar(select(func.count()).select_from(LoginAttempt).where(LoginAttempt.key==key, LoginAttempt.created_at>now()-timedelta(minutes=15)))
    if count >= limit:
        raise HTTPException(429, 'Слишком много попыток. Повторите через 15 минут')
    db.add(LoginAttempt(key=key))
    db.commit()  # Failed attempts must survive a failed login transaction.

@router.post('/login')
def login(data: Login, request: Request, response: Response, db: Session=Depends(get_db, scope='function')):
    throttle(db, 'ip:'+request.client.host, 40)
    throttle(db, 'email:'+data.email.lower())
    user = db.scalar(select(User).where(User.email==data.email.lower()))
    ok = verify_password(data.password, user.password_hash if user else DUMMY_HASH)
    if not user or not ok or not user.active:
        raise HTTPException(401, 'Неверная почта или пароль')
    new_session(db, user, response, data.remember, request.headers.get('user-agent',''))
    audit(db, user, 'login', 'users', user.id)
    return serialize(user)

@router.get('/me')
def me(user=Depends(current_user)):
    return serialize(user)

@router.post('/logout')
def logout(request: Request, response: Response, user=Depends(current_user), db: Session=Depends(get_db, scope='function')):
    db.delete(request.state.session)
    response.delete_cookie('sektsiya_session')
    response.delete_cookie('sektsiya_csrf')
    return {'ok': True}

@router.get('/sessions')
def sessions(request: Request, user=Depends(current_user), db: Session=Depends(get_db, scope='function')):
    return [dict(id=s.id, created_at=s.created_at, expires_at=s.expires_at, user_agent=s.user_agent, current=s.id==request.state.session.id) for s in db.scalars(select(UserSession).where(UserSession.user_id==user.id, UserSession.expires_at>now()))]

@router.delete('/sessions/{session_id}')
def revoke(session_id: str, user=Depends(current_user), db: Session=Depends(get_db, scope='function')):
    s=db.get(UserSession, session_id)
    if not s or s.user_id!=user.id:
        raise HTTPException(404,'Сессия не найдена')
    db.delete(s)
    return {'ok':True}

@router.post('/password')
def password(data: PasswordChange, user=Depends(current_user), db: Session=Depends(get_db, scope='function')):
    if not verify_password(data.current_password, user.password_hash):
        raise HTTPException(400,'Текущий пароль неверен')
    user.password_hash=hasher.hash(data.password)
    db.execute(delete(UserSession).where(UserSession.user_id==user.id))
    audit(db,user,'password_changed','users',user.id)
    return {'ok':True}

@router.post('/forgot-password')
def forgot(data: ResetRequest, request: Request, db: Session=Depends(get_db, scope='function')):
    import secrets
    from app.integrations.mail import send_reset
    from app.core.config import settings
    throttle(db,'reset:'+request.client.host,5)
    user=db.scalar(select(User).where(User.email==data.email.lower(),User.active.is_(True)))
    if user and settings().smtp_host:
        token=secrets.token_urlsafe(48)
        db.add(PasswordReset(organization_id=user.organization_id,user_id=user.id,token_hash=digest(token),expires_at=now()+timedelta(minutes=30)))
        send_reset(user.email, token)
    return {'message':'Если учётная запись существует и почта настроена, мы отправим ссылку. Иначе обратитесь к администратору школы.'}

@router.post('/reset-password')
def reset(data: ResetConfirm, db: Session=Depends(get_db, scope='function')):
    item=db.scalar(select(PasswordReset).where(PasswordReset.token_hash==digest(data.token),PasswordReset.used.is_(False),PasswordReset.expires_at>now()).with_for_update())
    if not item:
        raise HTTPException(400,'Ссылка недействительна или истекла')
    user=db.get(User,item.user_id)
    user.password_hash=hasher.hash(data.password)
    item.used=True
    db.execute(delete(UserSession).where(UserSession.user_id==user.id))
    db.execute(delete(PasswordReset).where(PasswordReset.user_id==user.id,PasswordReset.id!=item.id))
    audit(db,user,'password_reset','users',user.id)
    return {'ok':True}
