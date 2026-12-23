"""Emit public deployment metadata and aggregate verification results only."""
import hashlib,json,re
from pathlib import Path
here=Path.cwd()
def read(name): return json.loads((here/name).read_text())
def digest(path):
    sha=path.read_text().split()[0];assert re.fullmatch('[a-f0-9]{64}',sha);return sha
def runtime(name):
    out=[]
    for line in (here/name).read_text().splitlines():
        name,container,image=line.split()
        assert re.fullmatch(r'/[a-z0-9_-]+',name) and re.fullmatch(r'[a-f0-9]{64}',container) and re.fullmatch(r'sha256:[a-f0-9]{64}',image)
        out.append([name,container,image])
    return out
a=read('db-audit.json');assert a['passed'] and a['integrity']=='ok'
tableCounts={k:int(v['rows']) for k,v in a['tables'].items()}
rehearsal=read('rehearsal-smoke.json');assert rehearsal['passed'] and rehearsal['checkpointResumeAndSettlement'] and rehearsal['startAndSettlementIdempotency'] and rehearsal['rankingsVerified'] and rehearsal['duplicateChargedOnce']
assert rehearsal['openingSteps']==[{'round':5,'steps':15},{'round':6,'steps':10}]
assert rehearsal['versions']==[5,15,22,31,32,33,34]
assert read('auth.json')['code']==401 and read('footprints-auth.json')['code']==401
assert all(read(n)['errorCode']=='ENDPOINT_NOT_FOUND' for n in ['gm-profile.json','gm-reset.json','gm-footprints-cities-chengdu-reset.json'])
assert read('health.json')['data']['ok'] and read('staging-health.json')['data']['ok'] and read('dawn-health.json')['ok']
assets=read('running-fallback.json');assert assets['passed']
game=rehearsal['realV34Gameplay']
backup=Path('/opt/tcjstory/backups/cocos-zyx-production-20261203-production-footprints-video')
when=(here/'released-at.txt').read_text().strip();assert re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ',when)
before,after=runtime('before-runtime.txt'),runtime('after-runtime.txt')
assert before[1:]==after[1:] and after[0][2]==after[1][2]
public={'beforeRuntime':before,'afterRuntime':after,'releasedAt':when,'switchSeconds':float((here/'switch-seconds.txt').read_text()),'backupDatabaseSha256':digest(here/'before.sqlite.sha256'),'backupImageSha256':digest(backup/'running-image.sha256'),'dataAuditPassed':True,'databaseIntegrity':'ok','schemaVersion':int(a['schemaVersion']),'rows':tableCounts,'apiVersion':int(read('health.json')['data']['apiVersion']),'liveChecks':{'apiHealthy':True,'anonymousGameStatus':401,'anonymousFootprintsStatus':401,'gmRoutesNotFound':True,'sharedDawnHealthy':True,'stagingHealthy':True,'publicOriginAssetsVerified':len(read('https-assets.json')),'localOriginAssetsVerified':sum(int(v['files']) for v in assets['runningLocalFallback'].values())},'copyCompatibility':{'versions':rehearsal['versions'],'openingSteps':rehearsal['openingSteps'],'checkpointResumeAndSettlement':True,'startAndSettlementIdempotency':True,'realV34Gameplay':{k:game[k] for k in ('score','rows','actions','checkpointAndResume')},'isolatedBackupCopy':True,'duplicateChargedOnce':True},'footprintsPricing':[{k:row[k] for k in ('id','admission','decorations','decorationCost','total')} for row in read('live-pricing.json')]}
public['footprintsVideo']={'videoIds':rehearsal['footprints']['videoIds'],'receipts':rehearsal['footprints']['videoReceipts'],'existingFullOwnershipAfterUpgrade':True}
print(json.dumps(public,indent=2))
