from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import hashlib,json,urllib.request,time
def check(row):
    url=row['url']
    assert url.startswith('https://cdn.tcjstory.cn/cocos-zyx/')
    for i in range(3):
        try:
            req=urllib.request.Request(url, headers={'Referer':'https://servicewechat.com/wxdc39c78bfd045896/0/page-frame.html'})
            with urllib.request.urlopen(req,timeout=15) as res:
                assert res.geturl()==url and res.status==200
                body=res.read(row['bytes']+1)
            assert len(body)==row['bytes'] and hashlib.sha256(body).hexdigest()==row['sha256'],url
            return row
        except Exception:
            if i==2: raise
            time.sleep(1+i)
if __name__=='__main__':
    rows=json.load(open('../20261215-staging-mood-shop-01/cdn-verified.json'))
    with ThreadPoolExecutor(max_workers=4) as pool:
        checked=list(pool.map(check,rows))
    Path('music-readback.json').write_text(json.dumps(checked,indent=2)+'\n')
    print('Music verified',len(checked),sum(x['bytes'] for x in checked))
