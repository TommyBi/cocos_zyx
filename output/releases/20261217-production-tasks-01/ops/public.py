import json, sys, urllib.request, urllib.error, datetime
from concurrent.futures import ThreadPoolExecutor
revision='c31d9e4ac9efa7a47849f58a383abadbdb223b7fcad4d4fdcdcd2e96bb8087c2'
def test(host):
    target=20 if host=='staging-api' else int(sys.argv[1])
    base='https://'+host+'.tcjstory.cn/v1/cocos-zyx/'
    def fetch(route,status,post=False):
        body=b'{}' if post else None
        request=urllib.request.Request(base+route,data=body,headers={'Content-Type':'application/json','X-Client-Version':'2026.12.17.01'})
        try:
            res=urllib.request.urlopen(request,timeout=12)
        except urllib.error.HTTPError as error:
            res=error
        with res:
            assert res.status==status,(route,res.status)
            assert res.geturl()==base+route
            if route=='footprints':assert res.headers.get('X-Footprints-Revision')==revision
            if route=='health':return json.load(res)['data']
            return res.status
    health=fetch('health',200)
    assert health['ok'] and health['apiVersion']==(44 if target==20 else 43) and health['schemaVersion']==target
    assert 'night-layers-v1' in health['capabilities'] and ('tasks-v1' in health['capabilities'])==(target==20)
    assert 'footprints-v4' in health['capabilities'] and 'top-space-rise-v34' in health['capabilities']
    checked={}
    for route in ['footprints','tasks','tasks/claim','games/active','night/leaderboard','night/start','night/step','night/video','debug/night/start','debug/reset','debug/profile']:
        expected=404 if route.startswith('debug/') or target==18 and route.startswith('tasks') else 401
        checked[route]=fetch(route,expected,route not in ('footprints','tasks','games/active','night/leaderboard'))
    return dict(host=host,api=health["apiVersion"],schema=target,revision=revision,routes=checked)
with ThreadPoolExecutor(2) as pool:results=list(pool.map(test,['api','staging-api']))
with urllib.request.urlopen('https://api.tcjstory.cn/health',timeout=10) as r:assert r.status==200
print(json.dumps(dict(checkedAt=datetime.datetime.now(datetime.timezone.utc).isoformat(),dawn=200,servers=results),indent=2))
