from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file='.env', env_file_encoding='utf-8-sig', extra='ignore')
    database_url: str = 'postgresql+psycopg://sektsiya:sektsiya@localhost:55432/sektsiya'
    public_url: str = 'http://localhost:5173'
    production: bool = False
    show_demo_accounts: bool = False
    demo_access_file: Path = Path(__file__).resolve().parents[3] / '.local' / 'demo-access.json'
    upload_dir: str = './uploads'
    smtp_host: str = ''
    smtp_port: int = 587
    smtp_user: str = ''
    smtp_password: str = ''
    smtp_from: str = ''
    max_bot_token: str = ''
    max_ca_bundle: str = ''
    yandex_forms_secret: str = ''
    yandex_forms_slug: str = ''
    dadata_token: str = ''
    yandex_maps_key: str = ''


@lru_cache
def settings():
    return Settings()

