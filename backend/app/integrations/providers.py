"""Provider boundaries. Disabled adapters fail explicitly, never report delivery."""
from typing import Protocol
from pathlib import Path
from uuid import UUID
import ssl
import httpx

class IntegrationDisabled(RuntimeError):
    pass

class MessageGateway(Protocol):
    def send(self,user_id:int,text:str)->dict: ...

class MaxGateway:
    """Verified against https://dev.max.ru/docs-api/methods/POST/messages/ (2026-12-17)."""
    def __init__(self,token:str,ca_bundle:str='',transport=None):
        self.token=token
        self.transport=transport
        self.verify=ssl.create_default_context(cafile=ca_bundle or None)
    def send(self,user_id:int,text:str)->dict:
        if not self.token:
            raise IntegrationDisabled('MAX не настроен')
        with httpx.Client(timeout=15,verify=self.verify,transport=self.transport) as client:
            response=client.post('https://platform-api2.max.ru/messages',params={'user_id':user_id},headers={'Authorization':self.token},json={'text':text})
            response.raise_for_status()
            return response.json()

class AddressGateway(Protocol):
    def suggest(self,query:str)->list[dict]: ...

class DaDataGateway:
    def __init__(self,token:str,transport=None):
        self.token=token
        self.transport=transport
    def suggest(self,query:str)->list[dict]:
        if not self.token:
            raise IntegrationDisabled('DaData не настроена')
        with httpx.Client(timeout=10,transport=self.transport) as client:
            response=client.post('https://suggestions.dadata.ru/suggestions/api/4_1/rs/suggest/address',headers={'Authorization':'Token '+self.token,'Accept':'application/json'},json={'query':query,'count':5})
            response.raise_for_status()
            return response.json()['suggestions']

class FileStorage(Protocol):
    def put(self,key:str,content:bytes)->None: ...
    def path(self,key:str)->Path: ...

class LocalFileStorage:
    def __init__(self,root:str):
        self.root=Path(root).resolve()
    def path(self,key:str)->Path:
        # Only server-generated UUID object keys, never client paths.
        return self.root/str(UUID(key))
    def put(self,key:str,content:bytes)->None:
        self.root.mkdir(parents=True,exist_ok=True)
        self.path(key).write_bytes(content)
