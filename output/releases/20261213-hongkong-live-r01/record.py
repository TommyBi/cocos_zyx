import os,json,hashlib,subprocess,fcntl,datetime
from pathlib import Path
p=Path.cwd()
app=Path('/opt/tcjstory/apps/cocos-zyx')
assert p==app/'releases/20261213-hongkong-live-r01'
def read(file): return json.loads(file.read_bytes())
def sha(file): return hashlib.sha256(file.read_bytes()).hexdigest()
def cmd(*args):return subprocess.check_output(args,text=True).strip()
def atomic(path,data):
    temp=path.with_suffix('.next')
    with temp.open('x') as f:
        json.dump(data,f,ensure_ascii=False,indent=2)
        f.write('\n')
    os.replace(temp,path)
a=read(p/'staging-accepted.json')
b=read(p/'production-readback.json')
rev=sha(p/'cities.json')
prev=sha(p/'previous-cities.json')
assert rev==a['revision']==b['revision']==b['publicRevision'] and prev==b['previous']==a['previous']
assert b['priorCitiesIdentical'] and len(b['cities'])==10 and b['cdnVerified']==48 and b['video']==a['fundedIsolatedWallet']['video']
assert b['entryCost']+b['decorationCost']==a['fundedIsolatedWallet']['paid']==140
assert all(r['revision']==rev and r['anonymous']==401 for r in read(p/'final-public-check.json'))
locks=[]; updates={}
for env in ['staging','production']:
    lock=(app/('.'+env+'-release.lock')).open('a')
    fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
    locks.append(lock)
    path=app/(env+'-current-release.json')
    backup=p/('backup-'+env)
    assert sha(backup/'previous-release.json')==sha(path)
    old=read(path)
    assert old['cityContentRevision']==prev and sha(backup/(prev+'.json'))==prev
    svc=old['service']
    container,image,running=cmd('docker','inspect','-f','{{.Id}} {{.Image}} {{.State.Status}}',svc).split()
    assert running=='running' and container==old['container'] and image==a['image']==old['image']
    assert cmd('docker','exec',svc,'sha256sum','/app/data/footprints-content/active').split()[0]==rev
    assert cmd('docker','exec',svc,'sha256sum','/app/src/footprints-cities.js','/app/src/footprints-release.js','/app/src/footprints.js','/app/package-lock.json')==(backup/'runtime.sha256').read_text().strip()
    now=datetime.datetime.now(datetime.timezone.utc).isoformat()
    content=dict(cityContentReleaseId=p.name,cityContentRevision=rev,previousCityContentRevision=prev,cityContentSnapshot=str(p/'cities.json'),cityContentPersistent=True,cityContentBackup=str(backup/(prev+'.json')),cityIds=b['cities'],cityArtFilesVerified=48,cityContentAcceptedAt=a['acceptedAt'],cityContentVerifiedAt=now,cityContentSourceTreeSha256=a['sourceTree'],cityContentReadback=str(p/('production-readback.json' if env=='production' else 'staging-accepted.json')))
    # Preserve the backend identity, its Compose references and its own verification history.
    current=dict(old,**content)
    if 'contentRevision' in old: current['contentRevision']=rev
    record=dict(releaseId=p.name,environment=env,deploymentType='footprints-content-only',service=svc,container=container,image=image,backendReleaseId=old['releaseId'],backendImageRef=old['imageRef'],runtimeUnchanged=True,wechatArtifactChanged=False,requiresClientUpdate=False,requiresWeChatPublication=False,clientVersion=a['publicClient']['client'].split()[0],apiVersion=b['api'],schemaVersion=b['schema'],stagingAcceptance=str(p/'staging-accepted.json'),**content)
    updates[env]=(path,current,record)
for env,(path,current,record) in updates.items():
    atomic(p/(env+'-release-record.json'),record)
    atomic(path,current)
    assert read(path)['cityContentRevision']==rev
    print(env,rev,sha(path))
