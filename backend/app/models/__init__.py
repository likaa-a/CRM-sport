from datetime import date, datetime, timezone
from decimal import Decimal
from uuid import uuid4
from sqlalchemy import String, Text, DateTime, Date, Numeric, ForeignKey, UniqueConstraint, CheckConstraint, JSON, Uuid
from sqlalchemy.orm import Mapped, mapped_column
from app.core.db import Base


def now():
    return datetime.now(timezone.utc)


class Identity:
    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=lambda: str(uuid4()))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)


class Tenant(Identity):
    organization_id: Mapped[str] = mapped_column(ForeignKey('organizations.id'), index=True)


class Organization(Identity, Base):
    __tablename__ = 'organizations'
    name: Mapped[str] = mapped_column(String(200))
    slug: Mapped[str] = mapped_column(String(80), unique=True)
    timezone: Mapped[str] = mapped_column(default='Europe/Moscow')
    description: Mapped[str] = mapped_column(Text, default='')
    phone: Mapped[str] = mapped_column(default='')
    email: Mapped[str] = mapped_column(default='')
    address: Mapped[str] = mapped_column(default='')


class Role(Base):
    __tablename__ = 'roles'
    name: Mapped[str] = mapped_column(String(20), primary_key=True)


class User(Tenant, Base):
    __tablename__ = 'users'
    email: Mapped[str] = mapped_column(String(254), unique=True)
    name: Mapped[str] = mapped_column(String(200))
    password_hash: Mapped[str] = mapped_column(Text)
    role: Mapped[str] = mapped_column(ForeignKey('roles.name'))
    active: Mapped[bool] = mapped_column(default=True)


class UserSession(Tenant, Base):
    __tablename__ = 'user_sessions'
    user_id: Mapped[str] = mapped_column(ForeignKey('users.id'), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    csrf_hash: Mapped[str] = mapped_column(String(64))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    user_agent: Mapped[str] = mapped_column(String(300), default='')


class LoginAttempt(Identity, Base):
    __tablename__ = 'login_attempts'
    key: Mapped[str] = mapped_column(String(64), index=True)


class PasswordReset(Tenant, Base):
    __tablename__ = 'password_resets'
    user_id: Mapped[str] = mapped_column(ForeignKey('users.id'))
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    used: Mapped[bool] = mapped_column(default=False)


class Branch(Tenant, Base):
    __tablename__ = 'branches'
    name: Mapped[str] = mapped_column(String(150))
    address: Mapped[str] = mapped_column(default='')


class Direction(Tenant, Base):
    __tablename__ = 'directions'
    name: Mapped[str] = mapped_column(String(120))
    description: Mapped[str] = mapped_column(Text, default='')


class Hall(Tenant, Base):
    __tablename__ = 'halls'
    name: Mapped[str] = mapped_column(String(150))
    branch_id: Mapped[str | None] = mapped_column(ForeignKey('branches.id'))
    capacity: Mapped[int] = mapped_column(default=20)
    __table_args__ = (CheckConstraint('capacity > 0'),)


class Parent(Tenant, Base):
    __tablename__ = 'parents'
    name: Mapped[str] = mapped_column(String(200))
    phone: Mapped[str] = mapped_column(String(30))
    email: Mapped[str] = mapped_column(String(254), default='')
    user_id: Mapped[str | None] = mapped_column(ForeignKey('users.id'), unique=True)


class Coach(Tenant, Base):
    __tablename__ = 'coaches'
    name: Mapped[str] = mapped_column(String(200))
    phone: Mapped[str] = mapped_column(default='')
    specialization: Mapped[str] = mapped_column(default='')
    qualification: Mapped[str] = mapped_column(default='')
    education: Mapped[str] = mapped_column(default='')
    status: Mapped[str] = mapped_column(default='active')
    user_id: Mapped[str | None] = mapped_column(ForeignKey('users.id'), unique=True)


class Student(Tenant, Base):
    __tablename__ = 'students'
    name: Mapped[str] = mapped_column(String(200))
    birth_date: Mapped[date] = mapped_column(Date)
    phone: Mapped[str] = mapped_column(String(30), default='')
    address: Mapped[str] = mapped_column(default='')
    gender: Mapped[str] = mapped_column(default='unspecified')
    enrolled_on: Mapped[date] = mapped_column(Date, default=date.today)
    rank: Mapped[str] = mapped_column(default='')
    status: Mapped[str] = mapped_column(default='active')
    medical_issued: Mapped[date | None] = mapped_column(Date)
    medical_until: Mapped[date | None] = mapped_column(Date)


class ParentStudent(Tenant, Base):
    __tablename__ = 'parent_students'
    parent_id: Mapped[str] = mapped_column(ForeignKey('parents.id'))
    student_id: Mapped[str] = mapped_column(ForeignKey('students.id'), index=True)
    relationship: Mapped[str] = mapped_column(default='Родитель')
    primary_contact: Mapped[bool] = mapped_column(default=True)
    __table_args__ = (UniqueConstraint('parent_id', 'student_id'),)


class Group(Tenant, Base):
    __tablename__ = 'groups'
    name: Mapped[str] = mapped_column(String(150))
    direction_id: Mapped[str | None] = mapped_column(ForeignKey('directions.id'))
    coach_id: Mapped[str | None] = mapped_column(ForeignKey('coaches.id'))
    hall_id: Mapped[str | None] = mapped_column(ForeignKey('halls.id'))
    age_category: Mapped[str] = mapped_column(default='')
    level: Mapped[str] = mapped_column(default='Начальный')
    capacity: Mapped[int] = mapped_column(default=15)
    price: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=0)
    description: Mapped[str] = mapped_column(Text, default='')
    status: Mapped[str] = mapped_column(default='active')
    __table_args__ = (CheckConstraint('capacity > 0'), CheckConstraint('price >= 0'))


class GroupStudent(Tenant, Base):
    __tablename__ = 'group_students'
    group_id: Mapped[str] = mapped_column(ForeignKey('groups.id'), index=True)
    student_id: Mapped[str] = mapped_column(ForeignKey('students.id'), index=True)
    status: Mapped[str] = mapped_column(default='active')
    __table_args__ = (UniqueConstraint('group_id', 'student_id'),)


class RecurringSchedule(Tenant, Base):
    __tablename__ = 'recurring_schedules'
    group_id: Mapped[str] = mapped_column(ForeignKey('groups.id'))
    weekday: Mapped[int]
    local_time: Mapped[str]
    duration_minutes: Mapped[int]
    until_date: Mapped[date] = mapped_column(Date)


class TrainingSession(Tenant, Base):
    __tablename__ = 'training_sessions'
    group_id: Mapped[str] = mapped_column(ForeignKey('groups.id'), index=True)
    coach_id: Mapped[str] = mapped_column(ForeignKey('coaches.id'), index=True)
    hall_id: Mapped[str] = mapped_column(ForeignKey('halls.id'), index=True)
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    status: Mapped[str] = mapped_column(default='scheduled')
    recurring_id: Mapped[str | None] = mapped_column(ForeignKey('recurring_schedules.id'))
    note: Mapped[str] = mapped_column(default='')
    __table_args__ = (CheckConstraint('ends_at > starts_at'),)


class SubscriptionType(Tenant, Base):
    __tablename__ = 'subscription_types'
    name: Mapped[str] = mapped_column(String(150))
    kind: Mapped[str] = mapped_column(default='visits')
    price: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    duration_days: Mapped[int] = mapped_column(default=30)
    visits: Mapped[int | None]
    freeze_days: Mapped[int] = mapped_column(default=0)
    description: Mapped[str] = mapped_column(Text, default='')
    status: Mapped[str] = mapped_column(default='active')
    __table_args__ = (CheckConstraint('price >= 0'), CheckConstraint('duration_days > 0'), CheckConstraint('visits IS NULL OR visits > 0'), CheckConstraint('freeze_days >= 0'))


class Subscription(Tenant, Base):
    __tablename__ = 'subscriptions'
    student_id: Mapped[str] = mapped_column(ForeignKey('students.id'), index=True)
    type_id: Mapped[str] = mapped_column(ForeignKey('subscription_types.id'))
    starts_on: Mapped[date] = mapped_column(Date)
    ends_on: Mapped[date] = mapped_column(Date)
    remaining: Mapped[int | None]
    price: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    freeze_limit: Mapped[int] = mapped_column(default=0)
    status: Mapped[str] = mapped_column(default='active')
    __table_args__ = (CheckConstraint('ends_on >= starts_on'), CheckConstraint('remaining IS NULL OR remaining >= 0'))


class SubscriptionFreeze(Tenant, Base):
    __tablename__ = 'subscription_freezes'
    subscription_id: Mapped[str] = mapped_column(ForeignKey('subscriptions.id'))
    starts_on: Mapped[date] = mapped_column(Date)
    ends_on: Mapped[date] = mapped_column(Date)
    __table_args__ = (CheckConstraint('ends_on >= starts_on'),)


class Attendance(Tenant, Base):
    __tablename__ = 'attendance'
    session_id: Mapped[str] = mapped_column(ForeignKey('training_sessions.id'), index=True)
    student_id: Mapped[str] = mapped_column(ForeignKey('students.id'), index=True)
    status: Mapped[str]
    comment: Mapped[str] = mapped_column(default='')
    subscription_id: Mapped[str | None] = mapped_column(ForeignKey('subscriptions.id'))
    __table_args__ = (UniqueConstraint('session_id', 'student_id'),)


class Payment(Tenant, Base):
    __tablename__ = 'payments'
    student_id: Mapped[str] = mapped_column(ForeignKey('students.id'), index=True)
    subscription_id: Mapped[str | None] = mapped_column(ForeignKey('subscriptions.id'))
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    method: Mapped[str]
    comment: Mapped[str] = mapped_column(default='')
    idempotency_key: Mapped[str] = mapped_column(String(100))
    __table_args__ = (CheckConstraint('amount > 0'), UniqueConstraint('organization_id', 'idempotency_key'))


class Refund(Tenant, Base):
    __tablename__ = 'refunds'
    payment_id: Mapped[str] = mapped_column(ForeignKey('payments.id'))
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    reason: Mapped[str]
    idempotency_key: Mapped[str | None] = mapped_column(String(100))
    __table_args__ = (CheckConstraint('amount > 0'), UniqueConstraint('organization_id','idempotency_key',name='uq_refund_request'))


class Application(Tenant, Base):
    __tablename__ = 'applications'
    parent_name: Mapped[str] = mapped_column(String(200))
    phone: Mapped[str] = mapped_column(String(30))
    email: Mapped[str] = mapped_column(default='')
    child_name: Mapped[str] = mapped_column(String(200))
    child_age: Mapped[int]
    direction_id: Mapped[str | None] = mapped_column(ForeignKey('directions.id'))
    group_id: Mapped[str | None] = mapped_column(ForeignKey('groups.id'))
    comment: Mapped[str] = mapped_column(Text, default='')
    status: Mapped[str] = mapped_column(default='new')
    consent_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    owner_id: Mapped[str | None] = mapped_column(ForeignKey('users.id'))
    student_id: Mapped[str | None] = mapped_column(ForeignKey('students.id'))
    trial_session_id: Mapped[str | None] = mapped_column(ForeignKey('training_sessions.id'))


class ApplicationHistory(Tenant, Base):
    __tablename__ = 'application_history'
    application_id: Mapped[str] = mapped_column(ForeignKey('applications.id'))
    status: Mapped[str]
    comment: Mapped[str] = mapped_column(default='')


class Competition(Tenant, Base):
    __tablename__ = 'competitions'
    name: Mapped[str] = mapped_column(String(200))
    date: Mapped[date] = mapped_column(Date)
    location: Mapped[str]
    direction_id: Mapped[str | None] = mapped_column(ForeignKey('directions.id'))
    level: Mapped[str] = mapped_column(default='Школьный')
    organizer: Mapped[str] = mapped_column(default='')
    description: Mapped[str] = mapped_column(Text, default='')
    status: Mapped[str] = mapped_column(default='planned')


class CompetitionParticipant(Tenant, Base):
    __tablename__ = 'competition_participants'
    competition_id: Mapped[str] = mapped_column(ForeignKey('competitions.id'))
    student_id: Mapped[str] = mapped_column(ForeignKey('students.id'))
    status: Mapped[str] = mapped_column(default='requested')
    result: Mapped[str] = mapped_column(default='')
    __table_args__ = (UniqueConstraint('competition_id', 'student_id'),)


class Achievement(Tenant, Base):
    __tablename__ = 'achievements'
    student_id: Mapped[str] = mapped_column(ForeignKey('students.id'))
    competition_id: Mapped[str | None] = mapped_column(ForeignKey('competitions.id'))
    name: Mapped[str]
    date: Mapped[date] = mapped_column(Date)
    result: Mapped[str] = mapped_column(default='')
    award: Mapped[str] = mapped_column(default='')
    description: Mapped[str] = mapped_column(Text, default='')


class News(Tenant, Base):
    __tablename__ = 'news'
    title: Mapped[str]
    body: Mapped[str] = mapped_column(Text)
    publish_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    audience: Mapped[str] = mapped_column(default='all')


class Notification(Tenant, Base):
    __tablename__ = 'notifications'
    user_id: Mapped[str] = mapped_column(ForeignKey('users.id'), index=True)
    title: Mapped[str]
    body: Mapped[str] = mapped_column(Text, default='')
    read: Mapped[bool] = mapped_column(default=False)
    event_key: Mapped[str | None] = mapped_column(String(200))
    __table_args__ = (UniqueConstraint('user_id','event_key',name='notifications_user_id_event_key_key'),)


class File(Tenant, Base):
    __tablename__ = 'files'
    name: Mapped[str]
    storage_key: Mapped[str] = mapped_column(unique=True)
    content_type: Mapped[str]
    size: Mapped[int]
    student_id: Mapped[str | None] = mapped_column(ForeignKey('students.id'))
    owner_id: Mapped[str] = mapped_column(ForeignKey('users.id'))


class AuditLog(Tenant, Base):
    __tablename__ = 'audit_logs'
    user_id: Mapped[str | None] = mapped_column(ForeignKey('users.id'))
    action: Mapped[str]
    entity: Mapped[str]
    entity_id: Mapped[str]
    changes: Mapped[dict] = mapped_column(JSON, default=dict)


class Appeal(Tenant, Base):
    __tablename__ = 'appeals'
    user_id: Mapped[str] = mapped_column(ForeignKey('users.id'))
    kind: Mapped[str] = mapped_column(String(30), default='message')
    result: Mapped[str] = mapped_column(Text, default='')
    student_id: Mapped[str | None] = mapped_column(ForeignKey('students.id'))
    group_id: Mapped[str | None] = mapped_column(ForeignKey('groups.id'))
    requested_on: Mapped[date | None] = mapped_column(Date)
    subject: Mapped[str]
    body: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(default='new')

class SubscriptionMember(Tenant, Base):
    __tablename__ = 'subscription_members'
    subscription_id: Mapped[str] = mapped_column(ForeignKey('subscriptions.id'), index=True)
    student_id: Mapped[str] = mapped_column(ForeignKey('students.id'), index=True)
    __table_args__ = (UniqueConstraint('subscription_id','student_id'),)


class IntegrationReceipt(Tenant, Base):
    __tablename__ = 'integration_receipts'
    source: Mapped[str]
    external_id: Mapped[str]
    application_id: Mapped[str] = mapped_column(ForeignKey('applications.id'))
    __table_args__ = (UniqueConstraint('organization_id','source','external_id'),)
