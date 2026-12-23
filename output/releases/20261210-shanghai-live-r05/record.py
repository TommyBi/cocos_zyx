from pathlib import Path
import datetime,subprocess,json,os,hashlib,fcntl
p=Path.cwd()
app=p.parents[1]
assert app==Path('/opt/tcjstory/apps/cocos-zyx') and p.name=='20261210-shanghai-live-r05'
rel=p.name
b=Path('/opt/tcjstory/backups/cocos-zyx-'+rel)
e=p/'evidence'
def read(path):return json.loads(path.read_text())
def digest(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def write(path,doc):
    tmp=path.with_suffix('.json.next')
    with tmp.open('x') as f:json.dump(doc,f,ensure_ascii=False,indent=2);f.write('\n')
    os.replace(tmp,path)
def cmd(*args):return subprocess.check_output(args,text=True).strip()
locks=[]
for name in ['staging','production']:
    f=(app/('.'+name+'-release.lock')).open('a')
    fcntl.flock(f,fcntl.LOCK_EX|fcntl.LOCK_NB);locks.append(f)
prod=read(e/'production-readback.json')
stage=read(p/'staging-accepted.json')
rev=prod['revision']
assert prod['cdnVerified']==61 and prod['priorCitiesIdentical'] and rev==prod['publicRevision']==stage['revision']==digest(p/'candidate/cities.json')
assert stage['image']==(e/'approved-image-id').read_text().strip()
assert prod['previous']==digest(p/'candidate/previous-cities.json')
records={}
for env,service in [('staging','tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1'),('production','tcjstory-cocos-zyx-cocos_zyx_api-1')]:
    prev=app/(env+'-current-release.json')
    assert prev.read_bytes()==(b/env/'previous-pointer.json').read_bytes()
    old=read(prev)
    now=cmd('docker','inspect','-f','{{.Id}} {{.Image}} {{.Config.Image}}',service)
    assert now==(e/(env+'-after.txt')).read_text().strip()
    cid,img,tag=now.split()
    assert img==stage['image'] and cmd('docker','exec',service,'readlink','/app/data/footprints-content/active')==rev+'.json'
    assert cmd('docker','exec',service,'printenv','ENABLE_GM_ROUTES')=='0'
    assert cmd('docker','exec',service,'printenv','FOOTPRINTS_CDN')=='1'
    audit=read(e/(env+'-audit.json')); assert audit['integrity']=='ok'
    runtime=(e/(env+'-runtime.txt')).read_text().splitlines()
    assert len(runtime)==280 and all(s.endswith(': OK') for s in runtime)
    rec=dict(releaseId=rel,environment=env,deploymentType='footprints-city-and-pricing-compatibility',previousReleaseId=old['releaseId'],service=service,container=cid,image=img,imageRef=tag,apiVersion=43,rulesVersion=34,schemaVersion=17,runtimeNode=cmd('docker','exec',service,'node','-v'),verifiedAt=datetime.datetime.now(datetime.timezone.utc).isoformat(),cityContentRevision=rev,previousCityContentRevision=prod['previous'],cityContentSnapshot=str(p/'candidate/cities.json'),cityContentPersistent=True,cityIds=prod['cities'],cityArtFilesVerified=61,footprintsCdnEnabled=True,gmRoutesDisabled=True,requiresClientUpdate=False,wechatArtifactChanged=False,wechatPublicationPerformed=False,previousImage=old.get('image') or old['stagingImage'],rollbackImage=old.get('imageRef') or old['stagingImageRef'],composeOverride=str(p/(env+'-image.override.yml')),releaseDirectory=str(p),backup=str(b/env),backupImageSha256=(e/'image-backup.sha256').read_text().split()[0],backupDatabaseSha256=(e/(env+'-db.sha256')).read_text().split()[0],databaseIntegrity=audit['integrity'],dataPreserved=True,dataAuditPassed=True,dataAudit=audit,switchSeconds=float((e/(env+'-switch-seconds')).read_text()),runtimeManifestSha256=digest(p/'candidate/runtime.sha256'),candidateSourceTreeSha256=read(p/'candidate-source.json')['treeSha256'],runtimeChanges=['src/footprints-cities.js'],gatewayContainerUnchanged=True)
    if env=='production':
        rec.update(promotedFrom=str(p/'staging-accepted.json'),approvedClientVersion=old['approvedClientVersion'],approvedReviewReleaseId=old['approvedReviewReleaseId'],approvedClientVersionSource='unchanged from '+old['releaseId'],productionBackendMatchesApprovedReview=False,productionBackendReleasedAt=prod['checkedAt'],productionEnvironmentVerified=True,productionHealthVerified=True,requiresWeChatPublication=False,url='https://api.tcjstory.cn/v1/cocos-zyx')
    else:
        rec.update(stagingContainer=cid,stagingImage=img,stagingImageRef=tag,contentRevision=rev,stagingDeployed=True,stagingSmokePassed=True,stagingUrl='https://staging-api.tcjstory.cn/v1/cocos-zyx',clientVersion=old['clientVersion'],source=str(p/'candidate'))
    records[env]=rec
for env,rec in records.items():
    write(p/(env+'-release-record.json'),rec)
    write(app/(env+'-current-release.json'),rec)
    print(env,rec['releaseId'],rec['cityContentRevision'],digest(app/(env+'-current-release.json')))
