from pathlib import Path
import json,datetime,hashlib,os
d=Path(__file__).resolve().parent
read=lambda filename:json.loads((d/filename).read_text())
hashfile=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
previous=read('previous-wechat-release.json')
stage=read('staging-release-record.json')
manifest=read('artifact-manifest.json')
receipt=read('wechat-upload-receipt.json')
version=receipt['clientVersion']
folder=d/('wechatgame-v'+version)
archive=Path(str(folder)+'.zip')
for k in ['frozen-final-verified','client-source-prebuild-verified','final-candidate','artifact-postupload-verified','artifact-verified','client-source-postupload-verified','cdn-local-verified','candidate-verified']:
 assert read(k+'.json')['ok']
assert read('frozen-gate.json')['version']==version
assert hashfile(archive)=='cfd444904508c931660e6b5091e93522a5892b2ddc7a79e984f8726363c3c35c'
assert len(read('cdn-verified.json'))==len(read('new-cdn.json')['files'])==13
assert read('new-cdn.json')['treeSha256']==read('previous-cdn.json')['treeSha256']
import re,zipfile
assert receipt['uploadTaskId']=='4830025384329101313' and receipt['releaseGatePasses']==2
assert receipt['uploadedWeChat'] and not receipt['submittedForReview']
assert read('tasks-smoke.json')['passed'] and read('server-evidence/evidence/isolated-content.json')['passed']
assert stage['clientVersion']==version and stage['environment']=='staging' and not stage['productionChanged']
assert (d/'提审说明.md').is_file()
assert (d/'final-remote-check.txt').read_text().count('shared health 200')==1
assert hashfile(d.parents[1]/'current-production-release.json')==(d/'production-pointer-before.sha256').read_text().split()[0]
assert read('source-after-web-check.json')['ok'] and read('client-source-postbuild-verified.json')['ok']
assert read('artifact-postupload-verified.json')['treeSha256']==manifest['treeSha256']
assert set(read('frozen-gate.json')['routing'])=={'develop','trial','release','unknown','missing','missingMethod','throws'}
assert '微信产物 GM 检查通过' in (d/'frozen-gm.log').read_text()
tests=(d/'tests.log').read_text()
assert re.findall(r'ℹ pass (\d+)',tests)==['348','146'] and re.findall(r'ℹ fail (\d+)',tests)==['0','0']
rep=read('frozen-web/report.json')
assert rep['version']==rep['webVersion']==version and rep['sha256']==read('fortification.json')[0]['sha256']
assert [item['width'] for item in rep['results']]==[390,320]
assert all(t['signed'] and t['settled'] and t['restored'] and t['balance']==2 and not t['errors'] and t['claims']==['checkin','beginner-clear-1'] for t in rep['results'])
assert {r['target'] for r in rep['results']}=={'checkinDay7','checkinAction'}
assert all(r['dailyCount']==len(r['badges'])==6 and r['badges']==[[0,0,'×1']]*2+[[0,0,'×2']]*4 for r in rep['results'])
assert len(stage['legacyTasks']['daily'])==4 and len(stage['tasks']['daily'])==6 and stage['intro']['passed']
assert [(t['level'],t['layers'],t['total'],t['beans'],t['duplicateSafe']) for t in stage['intro']['results']]==[(1,2,9,2,True),(2,3,18,2,True)]
assert (d/'postupload-remote-check.txt').read_text().count('shared health 200')==1
assert read('frozen-final-verified.json')['treeSha256']==manifest['treeSha256']
assert hashfile(d/'candidate/runtime.sha256')==hashfile(d/'server-evidence/evidence/full-image-manifest')
assert hashfile(d/'candidate/runtime.sha256')==stage['runtimeManifestSha256']
assert stage['image']=='sha256:56213e52038f3e0c196b831c32d0454918ef7d2df82d9befea3671eb8471707b'
with zipfile.ZipFile(archive) as z:
 assert z.testzip() is None and len(z.namelist())==len(manifest['files'])
 for name,info in manifest['files'].items():
  assert hashlib.sha256(z.read(folder.name+'/'+name)).hexdigest()==hashfile(folder/name)==info['sha256']
assert read('staging-https-smoke.json')['passed'] and read('night-smoke.json')['passed']
assert read('fortification.json')[0]['sha256']==hashfile(folder/'subpackages/home/game.js')
main=sum(v['bytes'] for k,v in manifest['files'].items() if not k.startswith('subpackages/'))
assert main==2877171 and main<2883584
r={k:previous[k] for k in ['service','stagingUrl','productionUrl','packingOptions','releaseKind','routingStrategy']}
r.update({k:stage[k] for k in ['apiVersion','rulesVersion','schemaVersion','runtimeNode','serverSourceTreeSha256','cityContentRevision','cityContentReleaseId']})
r.update(releaseId=d.name,previousWeChatReleaseId=previous['releaseId'],previousClientVersion=previous['clientVersion'],clientVersion=version,verifiedAt=datetime.datetime.now(datetime.timezone.utc).isoformat(),clientSourceTreeSha256=read('client-source.json')['treeSha256'],
 stagingBackendReleaseId=stage['releaseId'],stagingImage=stage['image'],stagingImageRef=stage['imageRef'],stagingContainer=stage['container'],
 reviewBuild=False,sameArtifactForReviewAndRelease=True,reviewMarkerAbsent=True,releaseGate=dict(buildAndPreUploadVerified=True,frozen=read('frozen-gate.json')),
 stagingDeployedThisRelease=True,productionBackendChangedThisRelease=False,productionDeployedThisRelease=False,
 tests=dict(client=348,server=146),protectedFiles=read('fortification.json'),artifact=dict(directory=str(folder),archive=str(archive),archiveSha256=hashfile(archive),treeSha256=manifest['treeSha256'],gameJsSha256=hashfile(folder/'game.js'),mainModuleSha256=hashfile(folder/'assets/main/index.js'),mainBytes=main,mainBudgetRemainingBytes=2883584-main,files=len(manifest['files']),postUploadVerified=True),
 legacyTaskEvidence=str(d/'legacy-tasks-smoke.json'),introEvidence=str(d/'intro-accept.json'),simulatorDailyVerified=True,taskEvidence=str(d/'tasks-smoke.json'),legacyEvidence=str(d/'server-evidence/evidence/isolated-content.json'),webEvidence=str(d/'frozen-web/report.json'),stagingEvidence=str(d/'staging-release-record.json'),stagingHttpsEvidence=str(d/'staging-https-smoke.json'),nightEvidence=str(d/'night-smoke.json'),cityContentSnapshot=str(d/'cities.json'),cdnEvidence=str(d/'cdn-verified.json'),uploadReceipt=str(d/'wechat-upload-receipt.json'),uploadTaskId=receipt['uploadTaskId'],uploadedWeChat=True,readyForSubmission=False,submissionPreparationComplete=True,submittedForReview=False,frontendPublished=False,reviewApprovedReportedByUser=False,trialSelectionVerified=False,phoneVerifiedThisRelease=False,simulatorHomeVerified=True,simulatorActivityEntryVerified=False,frozenHomeInWebVerified=True,releaseNotes=str(d/'提审说明.md'),localWeChatProject=str(folder))
p=d.parents[1]/'current-wechat-release.json'
assert json.loads(p.read_text())==previous
dest=d/'release-record.json'
dest.write_text(json.dumps(r,ensure_ascii=False,indent=2)+'\n')
tmp=d/'new-pointer.json'
tmp.write_bytes(dest.read_bytes())
os.replace(tmp,p)
assert p.read_bytes()==dest.read_bytes()
print(r['clientVersion'],r['uploadTaskId'],r['artifact']['treeSha256'])
