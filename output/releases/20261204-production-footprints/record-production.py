from pathlib import Path
import json, hashlib, os
directory=Path(__file__).resolve().parent
read=lambda name:json.loads((directory/name).read_text())
text=lambda name:(directory/name).read_text().strip()
def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()
def runtime(name):
    return [line.split() for line in text(name).splitlines()]
def write(path,data):
    tmp=path.with_name(path.name+'.tmp-publish')
    with tmp.open('x') as fp:
        fp.write(data); fp.flush(); os.fsync(fp.fileno())
    os.replace(tmp,path)
def encode(data):
    return json.dumps(data,ensure_ascii=False,indent=2)+'\n'
app=directory.parent.parent
release='20261204-production-footprints'
stage='20261204-staging-footprints-review-01'
version='2026.12.04.01'
assert directory.name==release
old=json.loads((app/'production-current-release.json').read_text())
review=json.loads((app/'staging-current-release.json').read_text())
assert old['releaseId']=='20261203-production-kunming' and review['releaseId']==stage
stagingImage=review['stagingImage']
p,s,g=runtime('after-runtime.txt')
b=runtime('before-runtime.txt')
assert b[0][1:]==[old['container'],old['image']] and b[1:]==[s,g] and p[2]==s[2]==stagingImage and s[1]==review['stagingContainer']
audit=read('db-audit.json');counts=read('table-audit.json');benefits=read('legacy-benefits.json')
assert audit['integrity']=='ok' and audit['missingPasses']==0 and read('schema-check.json')==dict(oldBusinessTables=len(counts),sqliteSequenceVerified=True,totalPreserved=16,schemaVersion=17)
assert all(v['before']==v['after'] for k,v in counts.items() if k!='footprint_city_passes')
assert read('health.json')['data']['apiVersion']==read('staging-health.json')['data']['apiVersion']==43
assert read('health.json')['data']['schemaVersion']==17 and read('dawn-health.json')['ok']
assert all(read(x)['code']==401 for x in ('auth.json','footprints-auth.json'))
assert all(read('gm-'+x+'.json')['errorCode']=='ENDPOINT_NOT_FOUND' for x in ('profile','reset','footprints-cities-chengdu-reset'))
smoke=read('rehearsal-smoke.json');assert smoke['passed'] and smoke['checkpointResumeAndSettlement'] and smoke['rankingsVerified'] and smoke['duplicateChargedOnce']
assert smoke['cities']==[dict(id=i,admission=a,decorations=n,decorationCost=d,total=a+d) for i,a,n,d in [('chengdu',50,43,130),('chongqing',0,48,110),('kunming',50,32,130)]]
legacy=read('legacy-opening.json');assert legacy['checked']>0
assert read('running-fallback.json')['passed'] and len(read('https-assets.json'))==6
revision=digest(directory/'cities.json')
assert revision=='2f7264c6d119b17a3d29adbe5cc6ead2abf9e57b5aac311c6d0cfc823bbcd919'
assert ('x-footprints-revision: '+revision) in text('footprints-headers.txt').lower()
import subprocess,fcntl
backup=Path('/opt/tcjstory/backups/cocos-zyx-production-'+release)
record=dict(releaseId=release,image=p[2],imageRef='cocos-zyx-production:'+release,container=p[1],promotedFrom=stage,approvedReviewReleaseId=stage,approvedClientVersion=version,reviewApprovedReportedByUser=True,productionBackendMatchesApprovedReview=True,productionBackendReleasedAt=text('released-at.txt'),switchSeconds=float(text('switch-seconds.txt')),apiVersion=43,rulesVersion=34,schemaVersion=17,runtimeNode=review['runtimeNode'],serverSourceTreeSha256=review['serverSourceTreeSha256'],cityContentRevision=revision,cityContentSnapshot=str(directory/'cities.json'),cityContentPersistent=True,productionEnvironmentVerified=True,productionHealthVerified=True,gmRoutesDisabled=True,dataPreserved=True,dataAuditPassed=True,databaseIntegrity='ok',tablesPreserved=read('schema-check.json')['totalPreserved'],playersUnchanged=counts['players']['before'],roundsUnchanged=counts['game_rounds']['before'],preservedCheckpoints=counts['round_checkpoints']['before'],preservedSettlements=counts['round_settlements']['before'],historicalUnlocks=counts['footprint_unlocks']['before'],legacyBenefits=benefits,allPlayersHaveFreeChongqing=(audit['missingPasses']==0),orphanUnlocks=audit['orphanUnlocks'],footprintsPricing=read('live-pricing.json'),footprintsCdnEnabled=True,copyCompatibility={'versions':smoke['versions'],'checkpointResumeAndSettlement':True,'startAndSettlementIdempotency':smoke['startAndSettlementIdempotency'],'existingCheckpointReplay':legacy,'threeCityStars':123},backup=str(backup),backupDatabaseSha256=text('before.sqlite.sha256').split()[0],backupImageSha256=(backup/'running-image.sha256').read_text().split()[0],previousReleaseId=old['releaseId'],previousImage=old['image'],rollbackImage=old['imageRef'],composeOverride=str(directory/'production-image.override.yml'),releaseDirectory=str(directory),url='https://api.tcjstory.cn/v1/cocos-zyx',stagingContainerUnchanged=s[1],gatewayContainerUnchanged=g[1],wechatArchiveSha256='66a1d69024e2e533dd84b2d66e0f542ee6b7f2d81778bbe5bc22ec1e4bfe1b26',wechatUploadTaskId='4811308205387694088',requiresProductionBackendUpgradeBeforePublication=False,frontendPublished=False,wechatPublicationVerified=False,requiresWeChatPublication=True)
with (app/'.production-release.lock').open('a') as lock:
    fcntl.flock(lock,fcntl.LOCK_EX)
    assert (app/'production-current-release.json').read_bytes()==(backup/'previous-pointer.json').read_bytes()
    assert subprocess.check_output(['docker','inspect','-f','{{.Id}} {{.Image}}',p[0].lstrip('/')],text=True).split()==p[1:]
    assert subprocess.check_output(['docker','exec',p[1],'node','/app/src/footprints-release.js','status'],text=True).split()[0]==revision
    write(directory/'release-record.json',encode(record));write(app/'production-current-release.json',encode(record))
    assert digest(directory/'release-record.json')==digest(app/'production-current-release.json')
print(digest(directory/'release-record.json'))
