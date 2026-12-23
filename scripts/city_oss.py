"""Write and read back immutable private city-library objects on the game's OSS origin."""
import base64
from contextlib import nullcontext
from email.utils import formatdate
import hashlib
import hmac
import http.client
import json
import os
from pathlib import Path
import re
import ssl
import tempfile
import time
from xml.etree import ElementTree

REGION = 'oss-cn-beijing'
BLOCK = 1024 * 1024


class Store:
    def __init__(self, root, bucket, prefix):
        values={}
        for line in (root/'.oss.local.env').read_text().splitlines():
            if '=' in line and not line.lstrip().startswith('#'):
                k,v=line.split('=',1)
                values[k.strip()]=v.strip()
        if values.get('OSS_BUCKET',bucket)!=bucket or values.get('OSS_REGION',REGION)!=REGION:
            raise ValueError('OSS bucket or region does not match the project')
        self.bucket,self.prefix=bucket,prefix+'/'
        self.host=f'{bucket}.{REGION}.aliyuncs.com'
        self.key=values['OSS_ACCESS_KEY_ID']
        self.secret=values['OSS_ACCESS_KEY_SECRET'].encode()
        self.context=ssl.create_default_context()

    def request(self, method, key, source=None, expected_digest=None):
        if not key.startswith(self.prefix) or '..' in key or not re.fullmatch(r'[a-zA-Z0-9_./-]+',key):
            raise ValueError('Invalid city object key')
        extra={}
        mime=md5=''
        date=formatdate(usegmt=True)
        headers={'Date':date}
        if method=='PUT':
            mime='application/zip' if key.endswith('.zip') else 'application/json'
            with source.open('rb') as body:
                digest=hashlib.md5()
                check=hashlib.sha256()
                for block in iter(lambda:body.read(BLOCK),b''):
                    digest.update(block)
                    check.update(block)
            if check.hexdigest()!=expected_digest:
                raise ValueError('Local snapshot changed before upload: '+key)
            md5=base64.b64encode(digest.digest()).decode()
            extra={'x-oss-forbid-overwrite':'true','x-oss-object-acl':'private'}
            headers.update({'Content-Length':str(source.stat().st_size),'Content-Type':mime,
                'Content-MD5':md5,'Cache-Control':'private, no-store',**extra})
        canonical=''.join(f'{a}:{b}\n' for a,b in sorted(extra.items()))
        msg=f'{method}\n{md5}\n{mime}\n{date}\n{canonical}/{self.bucket}/{key}'
        sign=base64.b64encode(hmac.new(self.secret,msg.encode(),hashlib.sha1).digest()).decode()
        headers['Authorization']='OSS '+self.key+':'+sign
        conn=http.client.HTTPSConnection(self.host,timeout=180,context=self.context,blocksize=BLOCK)
        try:
            with (source.open('rb') if method=='PUT' else nullcontext(None)) as stream:
                conn.request(method,'/'+key,body=stream,headers=headers)
                res=conn.getresponse()
                status=res.status
                if status//100!=2:
                    msg=res.read(3000)
                    try: code=ElementTree.fromstring(msg).findtext('Code')
                    except ElementTree.ParseError: code=''
                    return status,code
                if method=='GET':
                    h=hashlib.sha256()
                    for block in iter(lambda:res.read(BLOCK),b''):h.update(block)
                    return status,h.hexdigest()
                res.read()
                return status,None
        finally:
            conn.close()

    def store(self, key, path, digest):
        # A matching origin read also makes retries safe after a lost PUT response.
        for attempt in range(3):
            try:
                status,_=self.request('HEAD',key)
                if status==404:
                    status,code=self.request('PUT',key,path,digest)
                    if status//100!=2 and (status,code)!=(409,'FileAlreadyExists'):
                        raise RuntimeError(f'OSS PUT {key}: {status} {code}')
                elif status!=200:
                    raise RuntimeError(f'OSS HEAD {key}: {status}')
                status,actual=self.request('GET',key)
                if status!=200 or actual!=digest:
                    raise RuntimeError(f'OSS readback mismatch {key}: HTTP {status}')
                print('SHA-256 verified',key,flush=True)
                return
            except (OSError,http.client.HTTPException):
                if attempt==2:raise
                time.sleep(attempt+1)


def publish(city,root,bucket,prefix,rows,catalog,catalog_key):
    store=Store(root,bucket,prefix)
    verified=[]
    for row in rows:
        folder=city/row['cityId']/'packages'/row['revision']
        desc=json.loads((folder/'archive.json').read_bytes())
        before=f"{prefix}/{row['cityId']}/{row['revision']}/"
        for name,meta in desc['files'].items():
            store.store(before+name,folder/name,meta['sha256'])
            verified.append(before+name)
        store.store(row['manifestKey'],folder/'archive.json',row['manifestSha256'])
        verified.append(row['manifestKey'])
    with tempfile.NamedTemporaryFile() as tmp:
        tmp.write(catalog)
        tmp.flush()
        store.store(catalog_key,Path(tmp.name),hashlib.sha256(catalog).hexdigest())
    receipt=dict(bucket=bucket,catalogKey=catalog_key,catalogSha256=hashlib.sha256(catalog).hexdigest(),
                 verification='authenticated OSS GET and SHA-256',verified=verified+[catalog_key])
    receipt_file=city/'catalogs'/(catalog_key.split('/')[-1])
    receipt_file.parent.mkdir(exist_ok=True)
    receipt_file.write_bytes(catalog)
    with tempfile.NamedTemporaryFile(dir=city,delete=False) as tmp:
        tmp.write((json.dumps(receipt,ensure_ascii=False,indent=2)+'\n').encode())
    os.replace(tmp.name,city/'oss-receipt.json')
    print('oss://'+bucket+'/'+catalog_key)
