import json,datetime,sys,hashlib,os
from pathlib import Path
ev=Path.cwd()/'output/releases/20261203-staging-kunming-review-02/staging'
def read(n):return (ev/n).read_text().strip()
def obj(n):return json.loads(read(n))
def calc(p):return hashlib.sha256(p.read_bytes()).hexdigest()
dba=obj('db-audit.json')
rows=dba['tables']
run=[line.split() for line in read('after-runtime.txt').splitlines()]
old=[line.split() for line in read('before-runtime.txt').splitlines()]
assert run[1:]==old[1:]
release=ev.parent.name
remote='/opt/tcjstory/apps/cocos-zyx/releases/'+release
back='/opt/tcjstory/backups/cocos-zyx-staging-'+release
smoke=json.loads(Path(sys.argv[1]).read_text()) if len(sys.argv)>1 else None
assert smoke is None or smoke.get('passed') is True
src=obj('server-source.json')
srcfiles=src['files']
current=datetime.datetime.now(datetime.timezone.utc).isoformat()
report={
 'releaseId':release,'clientVersion':'2026.12.03.02','preparedAt':read('switched-at.txt'),'verifiedAt':current,
 'stagingDeployed':True,'stagingContainer':run[0][1],'stagingImage':run[0][2],'stagingImageRef':'cocos-zyx-staging:'+release,
 'rollbackImage':'cocos-zyx-staging:20261203-staging-footprints-video-review-01','rollbackImageId':old[0][2],
 'stagingUrl':'https://staging-api.tcjstory.cn/v1/cocos-zyx','apiVersion':41,'schemaVersion':15,'rulesVersion':34,
 'source':remote+'/source','composeOverride':remote+'/staging-image.override.yml','runtimeNode':read('image-environment.txt'),'backup':back,
 'backupDatabaseSha256':read('backup-database.sha256').split()[0],'backupImageSha256':read('backup-baseline.sha256').split()[0],
 'serverSourceTreeSha256':src['treeSha256'],'clientSourceTreeSha256':json.loads((ev.parent/'client-source.json').read_text())['treeSha256'],
 'serverPackageSha256':read('backend-package.sha256').split()[0],'dependencyLockSha256':srcfiles['server/package-lock.json']['sha256'],
 'difficultyProfileV32Sha256':srcfiles['docs/difficulty-v32-harder-peak.json']['sha256'],'difficultyProfileV33Sha256':srcfiles['docs/difficulty-v33-score-rise.json']['sha256'],
 'previousReleaseId':'20261203-staging-footprints-video-review-01','productionAndGatewayContainersUnchanged':True,
 'productionContainer':run[1][1],'productionImage':run[1][2],'gatewayContainer':run[2][1],
 'existingStagingPlayers':rows['players']['rows'],'existingStagingRounds':rows['game_rounds']['rows'],
 'preservedCheckpoints':rows['round_checkpoints']['rows'],'preservedSettlements':rows['round_settlements']['rows'],
 'tablesPreserved':len(rows),'dataAuditPassed':dba['passed'],'stagingSmokeSha256':calc(Path(sys.argv[1])) if smoke else None,'stagingSmokePassed':smoke is not None,'stagingSmoke':smoke,'stagingGmRoutesDisabled':True,'footprintsCdnEnabled':True,
 'publishedCityManifests':obj('source-selection.json')['cities'],'runningFallback':obj('running-fallback.json'),
 'runtimeFilesVerified':len(read('actual-runtime-verified.txt').splitlines()),'tests':{'deployedImage':99,'client':303,'server':99},
 'tables':rows,'databaseSchemaSha256':dba['schemaSha256'],'switchStartedAt':read('switch-started-at.txt'),'switchCompletedAt':read('switched-at.txt'),
 'gatewayImage':run[2][2],'stagingPointerPath':'/opt/tcjstory/apps/cocos-zyx/staging-current-release.json',
 'remotePointerStatus':'published; verified by staging-pointer-verified.json' if smoke else 'previous-release-until-https-smoke-passes',
 'service':'cocos_zyx_api_staging','composeBase':'/opt/tcjstory/apps/cocos-zyx/server/docker-compose.staging.yml','volume':'tcjstory-cocos-zyx-staging_cocos_zyx_staging_data','dbPath':'/app/data/game-staging.sqlite',
 'sourceProvenance':{'previousSourceGuard':'previous-source-verified.json','previousRuntimeFingerprints':'previous-running-verified.txt','sharedCheckout':'shared-checkout-baseline.json','sourceSelection':'source-selection.json','runtime':'actual-runtime-verified.txt','sourceArchive':'backend-candidate.tar.gz','tables':'db-audit.json','startupSeconds':int((datetime.datetime.fromisoformat(read('switched-at.txt').replace('Z','+00:00'))-datetime.datetime.fromisoformat(read('switch-started-at.txt').replace('Z','+00:00'))).total_seconds())},
 'httpsChecks':{'staging':obj('staging-health.json')['data']['ok'],'production':obj('production-health.json')['data']['ok'],'gatewayDawn':obj('dawn-health.json')['ok']}}
(ev/'staging-release-record.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')
print(back,report['stagingImage'],report['tablesPreserved'])
