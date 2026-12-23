from pathlib import Path as P
import hashlib,json,datetime
def read(p):return json.loads(P(p).read_bytes())
def digest(p):return hashlib.sha256(P(p).read_bytes()).hexdigest()
def save(p,o):P(p).write_text(json.dumps(o,ensure_ascii=False,indent=2)+'\n')
def checksum(name):return P('evidence/'+name+'.sha256').read_text().split()[0]
rel=P.cwd().name
root='/opt/tcjstory/apps/cocos-zyx/releases/'+rel
out=P.cwd().parents[1]
old=read('previous-production.json')
s=read('staging-release-record.json')
w=read('wechat-confirmed.json')
assert digest(out/'current-production-release.json')==digest('previous-production.json')==P('initial-state.sha256').read_text().split()[0]
assert w==read(out/'current-wechat-release.json')
assert w['reviewApprovedReportedByUser'] and not w['frontendPublished'] and w['productionBackendDeploymentAuthorizedByUser']
assert w['stagingBackendReleaseId']==s['releaseId']=='20261217-staging-tasks-02b'
assert w['clientVersion']==s['clientVersion']=='2026.12.17.02' and w['uploadedWeChat']
assert w['artifact']==read('wechat-before.json')['artifact'] and digest(w['artifact']['archive'])==w['artifact']['archiveSha256']
assert P('gate-before.exit').read_text().strip()=='2' and P('switch.exit').read_text().strip()=='0'
for name,sha in [('final-candidate',s['serverSourceTreeSha256']),('review-source',w['clientSourceTreeSha256']),('final-frozen',w['artifact']['treeSha256'])]:
 v=read(name+'.json')
 assert v['ok'] and v['treeSha256']==sha
live=read('running.json')
prod,stage,gate=[r.split() for r in P('evidence/after-ids').read_text().splitlines()]
before=[r.split() for r in P('initial-ids').read_text().splitlines()]
assert [stage,gate]==before[1:] and before[0][1]==old['image'] and prod[0]==live['container']
assert prod[1]==stage[1]==live['image']==s['image']==w['stagingImage'] and stage[0]==s['container']
assert live['running'] and live['restarts']==0 and not live['oom']
assert live['compose'].split(',')[-1]==root+'/production-image.override.yml' and prod[2]=='cocos-zyx-production:'+rel
assert digest('runtime.sha256')==s['runtimeManifestSha256'] and digest('previous.sha256')==old['runtimeManifestSha256']
assert digest('evidence/after-runtime.txt')==digest('evidence/staging-runtime.txt')
lines=P('evidence/after-runtime.txt').read_text().splitlines()
assert len(lines)==287 and all(line.endswith(': OK') for line in lines)
a=read('evidence/post-audit.json')
assert a['integrity']=='ok' and a['activeAndCheckpointsPreservedOrSettled'] and not a['priorRowsChanged'] and all(x==y for x,y in a['counts'].values())
assert read('evidence/rollback-test.json')['allContentsPreserved'] and read('evidence/dry-audit.json')['allExistingRowsPreserved']
test=read('evidence/post-functional.json')
for t in (read('evidence/rehearsal.json'),test):
 assert t['passed'] and t['rewardRetriesSafe'] and t['settlementDuplicateSafe'] and t['originalRowsPreserved'] and t['reviveCardPrice']==5
assert old['releaseId']=='20261217-production-tasks-01' and old['approvedClientVersion']=='2026.12.17.01'
assert a['previousTables']==26 and not a['newTables']
assert test['oldClient']=='2026.12.17.01' and test['resumedScore']==570 and test['optionalEngineChecked']
assert read('evidence/intro-after.json')==read('evidence/intro-before.json')==s['intro']
assert len(s['legacyTasks']['daily'])==4 and len(s['tasks']['daily'])==6
after=read('public-final.json')
cdn=read('production-readback.json')
assert cdn['revision']==digest('cities.json')==old['cityContentRevision']==s['cityContentRevision']==after['servers'][0]['revision']
assert cdn['cities']==old['cityIds'] and cdn['cdnVerified']==48 and len(read('music-readback.json'))==13
assert after['servers'][0]['schema']==a['schemaVersion']==cdn['schema']==s['schemaVersion']==20
assert after['dawn']==200 and all(server['api']==44 and server['routes']['tasks']==server['routes']['tasks/claim']==401 and server['routes']['debug/profile']==404 for server in after['servers'])
stamp=datetime.datetime.now(datetime.timezone.utc).isoformat()
backup='/opt/tcjstory/backups/cocos-zyx-'+rel+'/production/'
rec={k:v for k,v in old.items() if k.startswith('city') or k in ('previousCityContentRevision','service','url','footprintsCdnEnabled')}
rec.update({k:s[k] for k in ('apiVersion','rulesVersion','schemaVersion','runtimeNode','runtimeManifestSha256','serverSourceTreeSha256')})
rec.update(releaseId=rel,environment='production',deploymentType='checkin-tasks',backendReleaseId=rel,
 previousReleaseId=old['releaseId'],previousClientPromotionReleaseId=old['clientPromotionReleaseId'],
 container=prod[0],image=prod[1],imageRef=prod[2],previousImage=old['image'],rollbackImage=old['imageRef'],
 rollbackComposeOverride=old['composeOverride'],composeOverride=live['compose'].split(',')[-1],releaseDirectory=root,
 promotedFrom=s['releaseId'],approvedReviewReleaseId=s['releaseId'],approvedClientVersion=w['clientVersion'],
 approvedArtifactSha256=w['artifact']['archiveSha256'],approvedUploadTaskId=w['uploadTaskId'],
 approvedClientVersionSource='User reported WeChat approval and requested backend deployment only. Frozen artifact and production runtime verified.',
 frontendPublicationReportedByUser=False,reviewApprovedReportedByUser=True,wechatArtifactChanged=False,wechatPublicationPerformed=False,
 requiresClientUpdate=False,requiresWeChatPublication=True,productionBackendMatchesApprovedReview=True,
 verifiedAt=stamp,productionBackendReleasedAt=live['startedAt'],productionEnvironmentVerified=True,productionHealthVerified=True,
 clientPromotionReleaseId=rel,clientPromotionRecord=root+'/production-release-record.json',clientPromotionVerifiedAt=stamp,clientPromotionImageRef=prod[2],
 gmRoutesDisabled=True,gatewayContainerUnchanged=True,stagingContainerUnchanged=True,
 switchSeconds=float(P('evidence/switch-seconds').read_text()),runtimeChanges=list(read('candidate-delta.json')),
 candidateSourceTreeSha256=s['serverSourceTreeSha256'],runtimeFilesVerified=len(lines),cityContentVerifiedAt=cdn['checkedAt'],
 cityContentReadback=root+'/production-readback.json',musicFilesVerified=13,cityArtFilesVerified=cdn['cdnVerified'],
 backup=backup+'rollback.tar.gz.age',backupSha256=checksum('rollback'),backupDatabaseSha256=checksum('backup-content'),
 cutoverBackup=backup+'cutover.sqlite.gz.age',cutoverBackupSha256=checksum('encrypted-cutover'),cutoverDatabaseSha256=checksum('cutover'),
 backupImage=backup+'image.tar.gz',backupImageSha256=checksum('prior-image'),databaseIntegrity=a['integrity'],dataPreserved=True,
 dataAuditPassed=True,dataAudit=a,stagingTestedVersions=s['testedVersions'],stagingNight=s['night'],stagingTasks=s['tasks'],
 isolatedPostCutover=test,isolatedIntro=read("evidence/intro-after.json"),stagingLegacyTasks=s["legacyTasks"],phoneVerifiedThisRelease=False)
w.update(productionDeployedThisRelease=True,productionBackendChangedThisRelease=True,productionBackendMatchesApprovedReview=True,
 productionReleaseId=rel,productionBackendReleaseId=rel,productionImage=prod[1],productionImageRef=prod[2],
 productionContainer=prod[0],productionBackendReleasedAt=live['startedAt'],productionVerifiedAt=stamp,
 productionEvidence=str(P.cwd()/'production-release-record.json'),requiresWeChatPublication=True,submittedForReview=True,
 readyForSubmission=False,submissionStatusSource='User reported approval. Frontend publication not reported.')
save('production-release-record.json',rec)
save('production-current-release.json',rec)
save('wechat-release-record.json',w)
