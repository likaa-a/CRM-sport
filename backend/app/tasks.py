"""Idempotent internal reminders. Run every 5 minutes via cron/systemd timer."""
from datetime import timedelta
from sqlalchemy import select, delete, or_
from app import models as m
from app.core.db import SessionLocal
from app.services.billing import today, debt


def run(db):
    count=0
    for org in db.scalars(select(m.Organization).order_by(m.Organization.id).with_for_update()):
        on=today(db,org.id)
        def emit(uid,title,body,key):
            nonlocal count
            if not db.scalar(select(m.Notification.id).where(m.Notification.user_id==uid,m.Notification.event_key==key)):
                db.add(m.Notification(organization_id=org.id,user_id=uid,title=title,body=body,event_key=key))
                count+=1
        users=db.scalars(select(m.User).where(m.User.organization_id==org.id,m.User.active.is_(True))).all()
        for news in db.scalars(select(m.News).where(m.News.organization_id==org.id,m.News.publish_at<=m.now())):
            for user in users:
                if news.audience in {'all',user.role.lower()}:
                    emit(user.id,'Новость школы: '+news.title,news.body[:500],'news:'+news.id)
        for sub in db.scalars(select(m.Subscription).where(m.Subscription.organization_id==org.id,m.Subscription.status=='active')):
            ids={sub.student_id,*db.scalars(select(m.SubscriptionMember.student_id).where(m.SubscriptionMember.subscription_id==sub.id))}
            recipients=set(db.scalars(select(m.Parent.user_id).join(m.ParentStudent,m.ParentStudent.parent_id==m.Parent.id).where(m.ParentStudent.student_id.in_(ids),m.Parent.user_id.is_not(None))))
            if on<=sub.ends_on<=on+timedelta(days=3):
                for uid in recipients:
                    emit(uid,'Абонемент скоро закончится',f'Срок действия — до {sub.ends_on.strftime("%d.%m.%Y")}. Свяжитесь со школой для продления.',f'expiry:{sub.id}:{sub.ends_on}')
            if debt(db,sub)>0 and sub.starts_on<=on<=sub.ends_on:
                for uid in recipients:
                    emit(uid,'Напоминание об оплате',f'Задолженность по абонементу: {debt(db,sub):.2f} ₽. Подробности в разделе оплат.',f'debt:{sub.id}:{on}')
    db.execute(delete(m.LoginAttempt).where(m.LoginAttempt.created_at<m.now()-timedelta(days=1)))
    db.execute(delete(m.UserSession).where(m.UserSession.expires_at<m.now()))
    db.execute(delete(m.PasswordReset).where(m.PasswordReset.expires_at<m.now()))
    return count

if __name__=='__main__':
    import argparse
    import logging
    import signal
    import threading
    parser=argparse.ArgumentParser(description='Внутренние уведомления школы')
    parser.add_argument('--interval',type=int,default=0,help='Повторять через N секунд, 0 — один запуск')
    args=parser.parse_args()
    if args.interval and args.interval<30:
        parser.error('Минимальный интервал — 30 секунд')
    logging.basicConfig(level=logging.INFO,format='%(asctime)s %(levelname)s %(message)s')
    stop=threading.Event()
    for event in (signal.SIGINT,signal.SIGTERM):
        signal.signal(event,lambda *_:stop.set())
    while not stop.is_set():
        try:
            with SessionLocal.begin() as db:
                count=run(db)
            logging.info('Создано внутренних уведомлений: %s',count)
        except Exception:
            logging.exception('Не удалось сформировать уведомления')
            if not args.interval:
                raise
        if not args.interval or stop.wait(args.interval):
            break
