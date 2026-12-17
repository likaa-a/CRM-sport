import logging
from fastapi import FastAPI, Request, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, DataError, SQLAlchemyError
from app.core.config import settings
from app.core.db import engine
from app.api import auth, registry, workflows, organization, analytics

app=FastAPI(title='Секция API',version='1.0.0',docs_url='/api/docs',openapi_url='/api/openapi.json')
for router in (auth.router,workflows.router,analytics.router,organization.router,registry.router):
    app.include_router(router,prefix='/api/v1')

@app.middleware('http')
async def security(request: Request,call_next):
    origin=request.headers.get('origin')
    if request.method not in ('GET','HEAD','OPTIONS') and origin and origin.rstrip('/')!=settings().public_url.rstrip('/'):
        return JSONResponse({'error':{'code':'origin_forbidden','message':'Источник запроса не разрешён'}},status_code=403)
    response=await call_next(request)
    response.headers['X-Content-Type-Options']='nosniff'
    response.headers['X-Frame-Options']='DENY'
    response.headers['Referrer-Policy']='strict-origin-when-cross-origin'
    response.headers['Cache-Control']='no-store'
    if settings().production:
        response.headers['Strict-Transport-Security']='max-age=31536000; includeSubDomains'
    return response

@app.exception_handler(StarletteHTTPException)
async def http_error(request,exc):
    return JSONResponse({'error':{'code':str(exc.status_code),'message':exc.detail}},status_code=exc.status_code)

@app.exception_handler(RequestValidationError)
async def validation_error(request,exc):
    return JSONResponse({'error':{'code':'validation','message':'Проверьте заполнение полей','fields':[{'field':'.'.join(str(x) for x in e['loc']),'message':e['msg']} for e in exc.errors()]}},status_code=422)

@app.exception_handler(IntegrityError)
async def integrity_error(request,exc):
    return JSONResponse({'error':{'code':'conflict','message':'Запись связана с другими данными или уже существует. Используйте архивирование либо проверьте уникальность.'}},status_code=409)

@app.exception_handler(DataError)
async def data_error(request,exc):
    return JSONResponse({'error':{'code':'validation','message':'Некорректное значение идентификатора или поля'}},status_code=422)

@app.exception_handler(Exception)
async def unexpected_error(request,exc):
    logging.getLogger('sektsiya').exception('Ошибка обработки запроса %s',request.url.path)
    return JSONResponse({'error':{'code':'internal','message':'Не удалось выполнить действие. Повторите позже или обратитесь к администратору.'}},status_code=500)

@app.get('/api/health')
def health():
    return {'status':'ok'}

@app.get('/api/ready')
def ready():
    try:
        with engine.connect() as connection:
            connection.execute(text('SELECT 1'))
    except SQLAlchemyError:
        raise HTTPException(503,'База данных временно недоступна')
    return {'status':'ready','database':'postgresql'}
