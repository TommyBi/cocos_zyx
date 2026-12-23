from pathlib import Path
import json, datetime, hashlib
d=Path(__file__).resolve().parent
read=lambda filename:json.loads((d/filename).read_text())
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
prev=d.parent/'20261217-staging-tasks-01'
prior=json.loads((prev/'staging-release-record.json').read_text())
ev=d/'server-evidence/evidence'
assert (d/'server-evidence/stage.rc').read_text().strip()=='0'
old=read('staging-https-smoke.json')
night=read('night-smoke.json')
tasks=read('tasks-smoke.json')
iso=read('server-evidence/evidence/isolated-content.json')
audit=read('server-evidence/evidence/audit.json')
assert old['passed'] and old['clientVersion']==prior['clientVersion'] and night['passed'] and tasks['passed'] and iso['passed']
assert audit['allExistingRowsPreserved'] and audit['integrity']=='ok' and iso['originalRowsPreserved'] and iso['optionalEngineChecked']
assert iso['reviveCardPrice']==5 and old['checkpointResumeAndSettlement'] and old['startAndSettlementIdempotency']
assert sha(d/'cities.json')==prior['cityContentRevision']
assert sha(ev/'verified')==sha(ev/'image-check')
c,img,tag=(ev/'switched').read_text().split()
assert img==(ev/'image-id').read_text().strip() and tag=='cocos-zyx-staging:'+d.name
assert old['apiVersion']==44 and old['schemaVersion']==20 and tasks['apiVersion']==44
r=dict(releaseId=d.name,environment='staging',deploymentType='checkin-tasks',previousReleaseId=prior['releaseId'],service=prior['service'],container=c,image=img,imageRef=tag,apiVersion=44,rulesVersion=34,schemaVersion=20,runtimeNode=(d/'preflight.txt').read_text().splitlines()[-1],verifiedAt=datetime.datetime.now(datetime.timezone.utc).isoformat(),cityContentRevision=prior['cityContentRevision'],cityContentReleaseId=prior['cityContentReleaseId'],clientVersion='2026.12.17.02',runtimeManifestSha256=sha(d/'candidate/runtime.sha256'),serverSourceTreeSha256=read('candidate-verified.json')['treeSha256'],testedVersions=old['versions'],night=night,tasks=tasks,legacyReplay=iso,previousImage=prior['image'],backup='/opt/tcjstory/backups/cocos-zyx-'+d.name+'/staging',productionChanged=False)
legacy=read('legacy-tasks-smoke.json')
intro=read('intro-accept.json')
assert legacy['passed'] and len(legacy['daily'])==4 and len(tasks['daily'])==6 and intro['passed']
r.update(intro=intro,legacyTasks=legacy)
(d/'staging-release-record.json').write_text(json.dumps(r,indent=2,ensure_ascii=False)+'\n')
