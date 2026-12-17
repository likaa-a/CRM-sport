import argparse
import getpass
import json
import secrets
from datetime import date, datetime, timedelta, time
from decimal import Decimal
from zoneinfo import ZoneInfo
from sqlalchemy import select
from app.core.db import SessionLocal
from app.core.config import settings
from app.core.security import hasher
from app import models as m


def ensure_roles(db):
    for role in ['ADMIN','COACH','ACCOUNTANT','PARENT']:
        if not db.get(m.Role,role):
            db.add(m.Role(name=role))
    db.flush()


def bootstrap(args):
    password=getpass.getpass('Пароль (не менее 12 символов): ')
    if len(password)<12:
        raise SystemExit('Пароль слишком короткий')
    with SessionLocal.begin() as db:
        ensure_roles(db)
        if db.scalar(select(m.User).where(m.User.email==args.email.lower())):
            raise SystemExit('Учётная запись уже существует')
        org=m.Organization(name=args.organization,slug=args.slug)
        db.add(org)
        db.flush()
        db.add(m.User(organization_id=org.id,name=args.name,email=args.email.lower(),role='ADMIN',password_hash=hasher.hash(password)))
    print('Организация и администратор созданы.')


def reset(args):
    password=getpass.getpass('Новый пароль (не менее 12 символов): ')
    if len(password)<12:
        raise SystemExit('Пароль слишком короткий')
    with SessionLocal.begin() as db:
        user=db.scalar(select(m.User).where(m.User.email==args.email.lower()))
        if not user:
            raise SystemExit('Пользователь не найден')
        user.password_hash=hasher.hash(password)
        from sqlalchemy import delete
        db.execute(delete(m.UserSession).where(m.UserSession.user_id==user.id))
    print('Пароль изменён, сессии завершены.')


def demo(args):
    config = settings()
    if config.production:
        raise SystemExit('Демонстрационные аккаунты доступны только в локальном режиме.')
    path = config.demo_access_file
    with SessionLocal.begin() as db:
        if db.scalar(select(m.Organization).where(m.Organization.slug=='demo')):
            print(f'Демонстрационная организация уже существует. Файл доступов — {path}')
            return
        ensure_roles(db)
        org=m.Organization(name='Спортивная школа «Олимп»',slug='demo',description='Демонстрационная школа: синтетические данные для знакомства с CRM. Футбол, гимнастика и плавание для детей.',address='Москва',phone='+7 (495) 000-00-00',email='school@example.test')
        db.add(org)
        db.flush()
        oid=org.id
        credentials={}
        users={}
        for role,name in [('ADMIN','Анжелика Федотова'),('COACH','Алексей Волков'),('ACCOUNTANT','Мария Соколова'),('PARENT','Елена Морозова')]:
            password=secrets.token_urlsafe(18)
            email=role.lower()+'@demo.example.com'
            user=m.User(organization_id=oid,email=email,name=name,role=role,password_hash=hasher.hash(password))
            db.add(user)
            db.flush()
            users[role]=user
            credentials[role]={'email':email,'password':password}
        directions=[]
        for name in ['Футбол','Художественная гимнастика','Плавание']:
            row=m.Direction(organization_id=oid,name=name)
            db.add(row)
            directions.append(row)
        halls=[]
        for name in ['Большой зал','Зал гимнастики','Бассейн']:
            row=m.Hall(organization_id=oid,name=name,capacity=25)
            db.add(row)
            halls.append(row)
        coaches=[]
        for i,name in enumerate(['Алексей Волков','Екатерина Орлова','Дмитрий Кузнецов']):
            row=m.Coach(organization_id=oid,name=name,specialization=['Футбол','Гимнастика','Плавание'][i],qualification='Тренер первой категории',phone='+7 (900) 000-00-00',user_id=users['COACH'].id if i==0 else None)
            db.add(row)
            coaches.append(row)
        db.flush()
        groups=[]
        for i,name in enumerate(['Футбол · Юниоры','Гимнастика · Начало','Плавание · Дельфины','Футбол · Старт']):
            k=i%3
            row=m.Group(organization_id=oid,name=name,direction_id=directions[k].id,coach_id=coaches[k].id,hall_id=halls[k].id,capacity=[16,12,14,16][i],age_category='8–12 лет',price=[4800,5600,6200,4800][i])
            db.add(row)
            groups.append(row)
        parent=m.Parent(organization_id=oid,name='Елена Морозова',phone='+7 (916) 123-45-67',email=users['PARENT'].email,user_id=users['PARENT'].id)
        kind=m.SubscriptionType(organization_id=oid,name='8 тренировок',kind='visits',price=4800,duration_days=30,visits=8,freeze_days=7)
        db.add_all([parent,kind])
        db.flush()
        today=m.now().astimezone(ZoneInfo('Europe/Moscow')).date()
        students=[]
        names=['Артём Морозов','София Волкова','Михаил Козлов','Анастасия Соколова','Иван Лебедев','Мария Орлова','Максим Попов','Полина Смирнова','Даниил Кузнецов','Ева Новикова','Александр Петров','Алиса Белова','Матвей Иванов','Виктория Павлова','Тимофей Егоров','Дарья Фёдорова','Роман Захаров','Варвара Алексеева','Андрей Никитин','Ксения Михайлова','Лев Васильев','Елизавета Сергеева','Илья Макаров','Вероника Андреева']
        for i,name in enumerate(names):
            st=m.Student(organization_id=oid,name=name,birth_date=date(2015+i%3,1+i%12,5+i%20),enrolled_on=today-timedelta(days=10+i*3),medical_issued=today-timedelta(days=30),medical_until=today+timedelta(days=300))
            db.add(st)
            db.flush()
            students.append(st)
            db.add(m.GroupStudent(organization_id=oid,group_id=groups[i%4].id,student_id=st.id))
            p=parent if i==0 else m.Parent(organization_id=oid,name='Представитель '+name,phone=f'+7 (900) 100-{i:02d}-00')
            if i:
                db.add(p)
                db.flush()
            db.add(m.ParentStudent(organization_id=oid,parent_id=p.id,student_id=st.id))
            sub=m.Subscription(organization_id=oid,student_id=st.id,type_id=kind.id,starts_on=today-timedelta(days=14),ends_on=today+timedelta(days=15),remaining=8,price=4800,freeze_limit=7)
            db.add(sub)
            db.flush()
            if i%5:
                db.add(m.Payment(organization_id=oid,student_id=st.id,subscription_id=sub.id,amount=4800,method='transfer',idempotency_key='demo-'+str(i),created_at=datetime.combine(today-timedelta(days=i%14),time(12),ZoneInfo('Europe/Moscow'))))
        for offset in range(-13,8):
            if offset%2==0:
                continue
            for i,group in enumerate(groups):
                start=datetime.combine(today+timedelta(days=offset),time(10+i*2),ZoneInfo('Europe/Moscow'))
                session=m.TrainingSession(organization_id=oid,group_id=group.id,coach_id=group.coach_id,hall_id=group.hall_id,starts_at=start,ends_at=start+timedelta(hours=1))
                db.add(session)
                db.flush()
                if offset<0:
                    for j,student in enumerate(students):
                        if j%4==i:
                            sub=db.scalar(select(m.Subscription).where(m.Subscription.student_id==student.id))
                            present=(j+offset)%5!=0
                            consumed=present and sub.remaining>0
                            if consumed:
                                sub.remaining-=1
                            db.add(m.Attendance(organization_id=oid,session_id=session.id,student_id=student.id,status='present' if present else 'absent',subscription_id=sub.id if consumed else None))
        for i in range(9):
            db.add(m.Application(organization_id=oid,parent_name=['Ольга Соколова','Анна Павлова','Сергей Белов'][i%3],phone='+7 (900) 200-00-00',child_name=['Андрей','Александра','Никита'][i%3],child_age=8+i%4,direction_id=directions[i%3].id,status=['new','contacted','trial'][i%3],created_at=datetime.combine(today-timedelta(days=i),time(11),ZoneInfo('Europe/Moscow'))))
        db.add(m.Competition(organization_id=oid,name='Зимний кубок школы',date=today+timedelta(days=14),location='Большой зал',organizer='Спортивная школа «Олимп»'))
        db.add(m.News(organization_id=oid,title='Открываем запись в зимние группы',body='Выберите направление и оставьте заявку на пробную тренировку. Администратор поможет подобрать удобное расписание.',audience='all'))
        db.add(m.Notification(organization_id=oid,user_id=users['ADMIN'].id,title='Добро пожаловать в «Секцию»',body='Это отдельная демонстрационная организация. Все имена и записи синтетические.'))
        db.add(m.AuditLog(organization_id=oid,user_id=users['ADMIN'].id,action='demo_created',entity='organizations',entity_id=oid))
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(credentials,ensure_ascii=False,indent=2),encoding='utf-8')
    print(f'Демонстрационные данные созданы. Файл доступов — {path}')

if __name__=='__main__':
    parser=argparse.ArgumentParser(description='Управление CRM Секция')
    sub=parser.add_subparsers(dest='command',required=True)
    p=sub.add_parser('bootstrap')
    p.add_argument('--email',required=True)
    p.add_argument('--name',required=True)
    p.add_argument('--organization',required=True)
    p.add_argument('--slug',required=True)
    p=sub.add_parser('reset-password')
    p.add_argument('--email',required=True)
    sub.add_parser('demo')
    args=parser.parse_args()
    {'bootstrap':bootstrap,'reset-password':reset,'demo':demo}[args.command](args)
