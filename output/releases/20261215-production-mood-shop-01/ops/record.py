import json,hashlib,datetime
from pathlib import Path as P
def read(p):return json.loads(P(p).read_bytes())
def digest(p):return hashlib.sha256(P(p).read_bytes()).hexdigest()
def save(p,obj):P(p).write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n')
def checksum(name):return P('evidence/'+name+'.sha256').read_text().split()[0]
rel=P.cwd().name
root='/opt/tcjstory/apps/cocos-zyx/releases/20261215-production-mood-shop-01'
out=P.cwd().parents[1]
old=read('previous-production.json')
assert digest(out/'current-production-release.json')==digest('previous-production.json')==P('initial-state.sha256').read_text().split()[0]
assert digest(out/'current-wechat-release.json')=='e8895a09d2cbfa0e83966d8941a6ea14887c3f409cbb86bd864539af9c1d1cec'
w=read(out/'current-wechat-release.json')
s=read('staging-release-record.json')
assert w['reviewApprovedReportedByUser'] and w['frontendPublished'] and w['stagingBackendReleaseId']==s['releaseId']
assert w['clientVersion']==s['clientVersion']=='2026.12.15.01'
assert w['artifact']==read('wechat-before.json')['artifact'] and digest(w['artifact']['archive'])==w['artifact']['archiveSha256']
for name,sha in [('candidate',s['serverSourceTreeSha256']),('source',w['clientSourceTreeSha256']),('frozen',w['artifact']['treeSha256'])]:
 v=read('final-'+name+'.json')
 assert v['ok'] and v['treeSha256']==sha
live=read('running.json')
prod,stage,gate=[r.split() for r in P('evidence/after-ids').read_text().splitlines()]
assert prod[1]==stage[1]==live['image']==s['image']==w['stagingImage']
assert live['running'] and live['restarts']==0 and not live['oom']
assert live['compose'].split(',')[-1]==root+'/production-image.override.yml' and prod[2]=='cocos-zyx-production:'+rel
assert digest('runtime.sha256')==s['runtimeManifestSha256']
assert digest('evidence/after-runtime.txt')==digest('evidence/staging-runtime.txt')
lines=P('evidence/after-runtime.txt').read_text().splitlines()
assert len(lines)==286 and all(line.endswith(': OK') for line in lines)
a=read('evidence/post-audit.json')
test=read('evidence/rehearsal.json')
after=read('public-after.json')
cdn=read('production-readback.json')
assert a['integrity']=='ok' and a['activeAndCheckpointsPreservedOrSettled'] and not a['priorRowsChanged'] and all(x==y for x,y in a['counts'].values())
assert test['passed'] and test['night']['passed'] and read('evidence/rollback-test.json')['allContentsPreserved']
assert cdn['revision']==digest('cities.json')==old['cityContentRevision']==s['cityContentRevision']==after['servers'][0]['revision']
assert cdn['cities']==old['cityIds'] and cdn['cdnVerified']==48 and len(read('music-readback.json'))==14
assert after['servers'][0]['schema']==a['schemaVersion']==cdn['schema']==s['schemaVersion']==18
stamp=datetime.datetime.now(datetime.timezone.utc).isoformat()
oss='oss://tcjstory-cocos-zyx/internal/cocos-zyx/production/'+rel+'/'
for name,sha,log in [('rollback.tar.gz.age',checksum('rollback'),'oss-backup.log'),('cutover.sqlite.gz.age',checksum('encrypted-cutover'),'oss-cutover.log')]:
 assert sha in P(log).read_text() and name in P(log).read_text()
assert P('decrypted-cutover.sha256').read_text().split()[0]==checksum('cutover')
rec={k:v for k,v in old.items() if k.startswith('city') or k in ('previousCityContentRevision','service','url','footprintsCdnEnabled')}
rec.update({k:s[k] for k in ('apiVersion','rulesVersion','schemaVersion','runtimeNode','runtimeManifestSha256','serverSourceTreeSha256')})
rec.update(releaseId=rel,environment='production',deploymentType='mood-shop',backendReleaseId=rel,
 previousReleaseId=old['releaseId'],previousClientPromotionReleaseId=old['clientPromotionReleaseId'],
 container=prod[0],image=prod[1],imageRef=prod[2],previousImage=old['image'],rollbackImage=old['imageRef'],
 rollbackComposeOverride=old['composeOverride'],composeOverride=live['compose'].split(',')[-1],releaseDirectory=root,
 promotedFrom=s['releaseId'],approvedReviewReleaseId=s['releaseId'],approvedClientVersion=w['clientVersion'],
 approvedArtifactSha256=w['artifact']['archiveSha256'],approvedUploadTaskId=w['uploadTaskId'],
 approvedClientVersionSource='User reported WeChat approval and publication. Frozen artifact and production runtime verified.',
 frontendPublicationReportedByUser=True,reviewApprovedReportedByUser=True,wechatArtifactChanged=False,wechatPublicationPerformed=False,
 requiresClientUpdate=False,requiresWeChatPublication=False,productionBackendMatchesApprovedReview=True,
 verifiedAt=stamp,productionBackendReleasedAt=live['startedAt'],productionEnvironmentVerified=True,productionHealthVerified=True,
 clientPromotionReleaseId=rel,clientPromotionRecord=root+'/production-release-record.json',clientPromotionVerifiedAt=stamp,clientPromotionImageRef=prod[2],
 gmRoutesDisabled=True,gatewayContainerUnchanged=True,stagingContainerUnchanged=True,
 switchSeconds=float(P('evidence/switch-seconds').read_text()),runtimeChanges=list(read('candidate-delta.json')),
 candidateSourceTreeSha256=s['serverSourceTreeSha256'],runtimeFilesVerified=len(lines),cityContentVerifiedAt=cdn['checkedAt'],
 cityContentReadback=root+'/production-readback.json',musicFilesVerified=14,cityArtFilesVerified=cdn['cdnVerified'],
 backup=oss+'rollback.tar.gz.age',backupSha256=checksum('rollback'),backupDatabaseSha256=checksum('backup-content'),
 cutoverBackup=oss+'cutover.sqlite.gz.age',cutoverBackupSha256=checksum('encrypted-cutover'),cutoverDatabaseSha256=checksum('cutover'),
 backupImage='/opt/tcjstory/backups/cocos-zyx-20261214-production-footprints-01/runtime.tar.gz',
 backupImageSha256='b4e9b05adb2a6f4841075713a2956c996157aa6d004699758424be2546282225',
 databaseIntegrity=a['integrity'],dataPreserved=True,dataAuditPassed=True,dataAudit=a,
 testedVersions=test['versions'],night=test['night'],phoneVerifiedThisRelease=False)
w.update(productionDeployedThisRelease=True,productionBackendChangedThisRelease=True,productionBackendMatchesApprovedReview=True,
 productionReleaseId=rel,productionBackendReleaseId=rel,productionImage=prod[1],productionImageRef=prod[2],
 productionContainer=prod[0],productionBackendReleasedAt=live['startedAt'],productionVerifiedAt=stamp,
 productionEvidence=str(P.cwd()/'production-release-record.json'),requiresWeChatPublication=False)
save('production-release-record.json',rec)
save('production-current-release.json',rec)
save('wechat-release-record.json',w)
