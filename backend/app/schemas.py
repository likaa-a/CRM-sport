from datetime import date, datetime
from decimal import Decimal
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, EmailStr, field_validator

class Input(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)

class Login(Input):
    email: EmailStr
    password: str = Field(min_length=1, max_length=200)
    remember: bool = False

class UserCreate(Input):
    name: str = Field(min_length=2, max_length=200)
    email: EmailStr
    password: str = Field(min_length=12, max_length=200)
    role: Literal['ADMIN', 'COACH', 'ACCOUNTANT', 'PARENT']

class PasswordChange(Input):
    current_password: str
    password: str = Field(min_length=12, max_length=200)

class ResetRequest(Input):
    email: EmailStr

class ResetConfirm(Input):
    token: str
    password: str = Field(min_length=12, max_length=200)

class Enrollment(Input):
    student_id: str
    waitlist: bool = False
    transfer_from: str | None = None

class ScheduleInput(Input):
    group_id: str
    coach_id: str
    hall_id: str
    starts_at: datetime
    ends_at: datetime
    repeat_weeks: int = Field(default=1, ge=1, le=52)
    note: str = Field(default='', max_length=1000)
    @field_validator('starts_at', 'ends_at')
    @classmethod
    def timezone_required(cls, value):
        if value.tzinfo is None:
            raise ValueError('Укажите часовой пояс времени занятия')
        return value

class AttendanceMark(Input):
    student_id: str
    status: Literal['present', 'absent', 'late', 'excused']
    comment: str = Field(default='', max_length=1000)

class AttendanceBatch(Input):
    marks: list[AttendanceMark] = Field(min_length=1, max_length=200)

class Purchase(Input):
    student_id: str
    type_id: str
    starts_on: date

class FreezeInput(Input):
    starts_on: date
    ends_on: date

class PaymentInput(Input):
    student_id: str
    subscription_id: str | None = None
    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    method: Literal['cash', 'transfer', 'terminal']
    comment: str = Field(default='', max_length=1000)
    idempotency_key: str = Field(min_length=8, max_length=100)

class RefundInput(Input):
    idempotency_key: str | None = Field(default=None, min_length=8, max_length=100)
    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    reason: str = Field(min_length=3, max_length=1000)

class PublicApplication(Input):
    parent_name: str = Field(min_length=2, max_length=200)
    phone: str = Field(min_length=10, max_length=30, pattern=r'^[+\d ()-]+$')
    email: str = Field(default='', max_length=254)
    child_name: str = Field(min_length=2, max_length=200)
    child_age: int = Field(ge=2, le=99)
    direction_id: str | None = None
    group_id: str | None = None
    comment: str = Field(default='', max_length=2000)
    consent: Literal[True]
    website: str = Field(default='', max_length=100)

class ConvertApplication(Input):
    parent_id: str | None = None
    create_new_parent: bool = False
    birth_date: date

class ApplicationUpdate(Input):
    status: Literal['new','processing','contacted','trial','enrolled','rejected','closed']
    comment: str = Field(default='', max_length=2000)
    owner_id: str | None = None
    trial_session_id: str | None = None
