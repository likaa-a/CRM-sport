# Секция — CRM спортивной школы

Рабочий модульный монолит: React + TypeScript + Vite, FastAPI, SQLAlchemy 2, PostgreSQL 17. Русский интерфейс, рубли, бордово-белая дизайн-система, четыре роли и серверная изоляция организаций.

## Уже запущенный локальный экземпляр

В этом рабочем каталоге приложение доступно на http://localhost:8088, публичная школа — http://localhost:8088/school/demo. На [странице демо](http://localhost:8088/register) видны логины, пароли и кнопки входа для четырёх ролей. Копия доступов этого экземпляра находится в `.local/compose-demo-access.json`. Файл исключён из Git. Для административного входа используйте запись ADMIN; для проверки изоляции детей — PARENT. Данные синтетические.

Проверены 25 Pytest, 14 Vitest и 4 Playwright-теста, сборка и запуск Compose. Полное покрытие исходного задания и незавершённые расширения перечислены в [docs/STATUS.md](docs/STATUS.md).

## Как пользоваться

На главной показаны ближайшие занятия и ожидающие обработки заявки. Нажмите на строку, чтобы открыть подробности. Через «Добавить» администратор может сразу создать ученика, группу, тренировку, оплату или абонемент. Подробные графики и выбор периода находятся в «Аналитике».

Лупа в верхней панели или Ctrl+K открывают поиск по школе. В разделе «Ученики» нажмите на имя, чтобы посмотреть карточку, или откройте меню «…» для редактирования. По телефону родителя можно позвонить. В расписании откройте тренировку, чтобы перенести, отменить её или отметить посещаемость. На телефоне частые разделы доступны внизу экрана, остальные собраны в «Меню».

## Запуск через Docker Compose

Требуются Docker Engine и Compose v2. На Windows можно использовать Docker Desktop; на Astra Linux — поддерживаемую вашей редакцией установку Docker/Compose.

1. Скопируйте `.env.example` в `.env`.
2. Задайте случайный URL-safe `POSTGRES_PASSWORD` (например, `python -c "import secrets; print(secrets.token_urlsafe(32))"`).
3. Выполните `docker compose up -d --build`.
4. Создайте организацию и администратора:

```sh
docker compose exec api python -m app.cli bootstrap --email admin@your-school.ru --name "Администратор" --organization "Моя спортивная школа" --slug my-school
```

Пароль вводится скрыто, минимум 12 символов. Производственного пароля по умолчанию нет. Интерфейс: http://localhost:8088. Документация API: http://localhost:8088/api/docs.

При первом запуске Alembic применяет миграции автоматически. Не выполняйте `create_all()` и не меняйте таблицы вручную.

## Демонстрационная школа

Для локального знакомства можно выполнить `python -m app.cli demo` из `backend` (в контейнере — `docker compose exec api python -m app.cli demo`). Команда создаёт отдельную организацию `demo` с синтетическими данными и четырьмя случайными паролями. Учётные данные записываются в `.local/demo-access.json`, который исключён из Git. В контейнере файл хранится в отдельном томе `demo_access` по пути `/data/demo/access.json`. При необходимости создайте папку `.local` и скопируйте файл командой `docker compose cp api:/data/demo/access.json .local/compose-demo-access.json`. Для обычной работы используйте bootstrap.

Для локального показа на экране входа задайте `SHOW_DEMO_ACCOUNTS=true` в файле `.env` и примените `docker compose up -d`. Для запуска без Compose используйте `backend/.env` и перезапустите API. Включённый режим показывает любому посетителю локального сайта реквизиты активных демоаккаунтов школы «Олимп», включая администратора. Используйте только учебные данные. Адреса `/demo` и `/register` открывают выбор роли. Для входа нажмите «Войти» рядом с нужной ролью. Рабочие аккаунты создаёт администратор. В режиме `PRODUCTION=true` показ доступов и создание демошколы отключены.

Повторный вызов demo не перезаписывает существующие данные и пароли. Публичная страница: `/school/demo`. Это реальные записи в PostgreSQL, а не frontend-моки.

## Разработка без контейнеров приложения

PostgreSQL обязателен. Локальная разработка в этом рабочем каталоге использует `127.0.0.1:55432`, API `127.0.0.1:8100`, Vite `http://localhost:5173`.

```powershell
python -m venv .venv
.venv/Scripts/python.exe -m pip install -r backend/requirements.lock.txt
cd backend
# Создайте backend/.env: DATABASE_URL и PUBLIC_URL=http://localhost:5173
../.venv/Scripts/python.exe -m alembic upgrade head
../.venv/Scripts/python.exe -m app.cli demo
../.venv/Scripts/python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8100
```

В другом терминале:

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

В Linux используются `.venv/bin/python` и `npm` вместо Windows-путей. npm.cmd позволяет не менять PowerShell ExecutionPolicy. Все версии зафиксированы в `backend/requirements.lock.txt` и `frontend/package-lock.json`.

## Проверки

Создайте отдельную PostgreSQL-базу, имя которой заканчивается `_test`. Тесты используют внешний rollback и не очищают рабочую БД.

```powershell
cd backend
$env:DATABASE_URL='postgresql+psycopg://USER:PASSWORD@HOST:PORT/sektsiya_test'
$env:TEST_DATABASE_URL=$env:DATABASE_URL
../.venv/Scripts/python.exe -m alembic upgrade head
../.venv/Scripts/python.exe -m pytest tests -q
```

Frontend: `npm.cmd test`, сборка: `npm.cmd run build`.

E2E: при работающем API и Vite выполните `python seed_e2e.py` из backend, затем `npx.cmd playwright install chromium` и `npm.cmd run test:e2e` из frontend. Браузерный сценарий использует отдельную организацию и `.local/e2e-access.json`. Для нового прогона, создающего весь набор записей, снова вызовите seed_e2e. В CI запуск автоматизирован в `.gitverse/workflows/ci.yml`.

## Документация

- [Архитектура и карта экранов](docs/ARCHITECTURE.md)
- [ER-диаграмма](docs/ER.md)
- [Фактическое покрытие и ограничения](docs/STATUS.md)
- [Развёртывание и эксплуатация](docs/DEPLOYMENT.md)
- [Интеграции и официальные источники](docs/INTEGRATIONS.md)
- [Дизайн-система](DESIGN.md)

OpenAPI формируется из схем Pydantic, доступен на `/api/openapi.json`. Единый формат ошибок: `{ "error": { "code": "...", "message": "...", "fields": [] } }`.
