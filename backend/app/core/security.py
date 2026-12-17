import hashlib
import secrets
from datetime import timedelta
from fastapi import Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError, InvalidHashError
from app.core.db import get_db
from app.models import User, UserSession, Organization, now

hasher = PasswordHasher()
DUMMY_HASH = hasher.hash(secrets.token_urlsafe(32))

def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()

def verify_password(password, hashed):
    try:
        return hasher.verify(hashed, password)
    except (VerificationError, InvalidHashError):
        return False

def current_user(request: Request, db: Session = Depends(get_db, scope='function')):
    token = request.cookies.get('sektsiya_session', '')
    session = db.scalar(select(UserSession).where(UserSession.token_hash == digest(token), UserSession.expires_at > now()))
    user = db.get(User, session.user_id) if session else None
    if not user or not user.active:
        raise HTTPException(401, 'Войдите в учётную запись')
    if request.method not in ('GET','HEAD','OPTIONS'):
        csrf = request.headers.get('x-csrf-token','')
        if not secrets.compare_digest(digest(csrf), session.csrf_hash):
            raise HTTPException(403, 'Обновите страницу: проверка безопасности не пройдена')
        # Serialize writes within a tenant, including read-check-write workflows.
        db.execute(select(Organization.id).where(Organization.id == user.organization_id).with_for_update()).first()
    request.state.session = session
    return user

def require(user, *roles):
    if user.role not in roles:
        raise HTTPException(403, 'Недостаточно прав для этого действия')

def new_session(db, user, response, remember=False, user_agent=''):
    from app.core.config import settings
    token, csrf = secrets.token_urlsafe(48), secrets.token_urlsafe(32)
    seconds = (30 if remember else 1) * 86400
    db.add(UserSession(organization_id=user.organization_id, user_id=user.id, token_hash=digest(token), csrf_hash=digest(csrf), expires_at=now()+timedelta(seconds=seconds), user_agent=user_agent[:300]))
    response.set_cookie('sektsiya_session', token, httponly=True, secure=settings().production, samesite='lax', max_age=seconds, path='/')
    response.set_cookie('sektsiya_csrf', csrf, httponly=False, secure=settings().production, samesite='lax', max_age=seconds, path='/')
