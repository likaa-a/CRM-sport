import httpx
import pytest
from app.integrations.providers import MaxGateway,DaDataGateway,IntegrationDisabled,LocalFileStorage

def test_unconfigured_adapters_never_claim_success():
    with pytest.raises(IntegrationDisabled):MaxGateway('').send(1,'Текст')
    with pytest.raises(IntegrationDisabled):DaDataGateway('').suggest('Москва')

def test_provider_requests_follow_verified_contracts():
    def handler(request):
        if request.url.host=='platform-api2.max.ru':
            assert request.method=='POST'
            assert request.headers['Authorization']=='test-token'
            assert request.url.params['user_id']=='123'
            return httpx.Response(200,json={'message':{'body':{'mid':'test'}}})
        assert request.url.path.endswith('/suggest/address')
        assert request.headers['Authorization']=='Token test-token'
        return httpx.Response(200,json={'suggestions':[{'value':'Москва'}]})
    transport=httpx.MockTransport(handler)
    assert MaxGateway('test-token',transport=transport).send(123,'Текст')['message']['body']['mid']=='test'
    assert DaDataGateway('test-token',transport=transport).suggest('Москва')[0]['value']=='Москва'

def test_provider_errors_are_not_swallowed():
    transport=httpx.MockTransport(lambda request:httpx.Response(503))
    with pytest.raises(httpx.HTTPStatusError):MaxGateway('token',transport=transport).send(123,'Текст')

def test_storage_rejects_path_traversal(tmp_path):
    with pytest.raises(ValueError):LocalFileStorage(str(tmp_path)).put('../secret',b'payload')
