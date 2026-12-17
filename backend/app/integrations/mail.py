import smtplib
from email.message import EmailMessage
from app.core.config import settings

def send_reset(email, token):
    s=settings()
    message=EmailMessage()
    message['Subject']='Восстановление доступа — Секция'
    message['From']=s.smtp_from
    message['To']=email
    message.set_content(f'Ссылка действует 30 минут: {s.public_url}/reset-password?token={token}')
    with smtplib.SMTP(s.smtp_host,s.smtp_port,timeout=15) as server:
        server.starttls()
        if s.smtp_user:
            server.login(s.smtp_user,s.smtp_password)
        server.send_message(message)
