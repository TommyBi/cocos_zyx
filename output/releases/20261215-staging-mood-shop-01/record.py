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
for k in ['artifact-postupload-verified','artifact-verified','client-source-postupload-verified','cdn-local-verified','candidate-verified']:
 assert read(k+'.json')['ok']
assert read('frozen-gate.json')['version']==version
assert hashfile(archive)=='2aa48a8d0c3e63a582eaab1b8d6da12f62015b9ed57211b3e509ac863eb982a5'
assert len(read('cdn-verified.json'))==14
assert (d/'frozen-check.log').read_text().count('"music":true')==2
assert read('staging-https-smoke.json')['passed'] and read('night-smoke.json')['passed']
assert read('fortification.json')[0]['sha256']==hashfile(folder/'subpackages/home/game.js')
main=sum(v['bytes'] for k,v in manifest['files'].items() if not k.startswith('subpackages/'))
assert main==2874935
r={k:previous[k] for k in ['service','stagingUrl','productionUrl','packingOptions','releaseKind','routingStrategy']}
r.update({k:stage[k] for k in ['apiVersion','rulesVersion','schemaVersion','runtimeNode','serverSourceTreeSha256','cityContentRevision','cityContentReleaseId']})
r.update(releaseId=d.name,previousWeChatReleaseId=previous['releaseId'],previousClientVersion=previous['clientVersion'],clientVersion=version,verifiedAt=datetime.datetime.now(datetime.timezone.utc).isoformat(),clientSourceTreeSha256=read('client-source.json')['treeSha256'],
 stagingBackendReleaseId=stage['releaseId'],stagingImage=stage['image'],stagingImageRef=stage['imageRef'],stagingContainer=stage['container'],
 reviewBuild=False,sameArtifactForReviewAndRelease=True,reviewMarkerAbsent=True,releaseGate=dict(buildAndPreUploadVerified=True,frozen=read('frozen-gate.json')),
 stagingDeployedThisRelease=True,productionBackendChangedThisRelease=False,productionDeployedThisRelease=False,
 tests=dict(client=334,server=131,box2d=3600,extended=60),protectedFiles=read('fortification.json'),artifact=dict(directory=str(folder),archive=str(archive),archiveSha256=hashfile(archive),treeSha256=manifest['treeSha256'],gameJsSha256=hashfile(folder/'game.js'),mainModuleSha256=hashfile(folder/'assets/main/index.js'),mainBytes=main,mainBudgetRemainingBytes=2883584-main,files=len(manifest['files']),postUploadVerified=True),
 stagingEvidence=str(d/'staging-release-record.json'),stagingHttpsEvidence=str(d/'staging-https-smoke.json'),nightEvidence=str(d/'night-smoke.json'),cityContentSnapshot=str(d/'cities.json'),cdnEvidence=str(d/'cdn-verified.json'),uploadReceipt=str(d/'wechat-upload-receipt.json'),uploadTaskId=receipt['uploadTaskId'],uploadedWeChat=True,readyForSubmission=False,submissionPreparationComplete=True,submittedForReview=False,frontendPublished=False,reviewApprovedReportedByUser=False,trialSelectionVerified=False,phoneVerifiedThisRelease=False,simulatorHomeVerified=True,simulatorActivityEntryVerified=False,frozenHomeInWebVerified=True,releaseNotes=str(d/'提审说明.md'),localWeChatProject=str(folder))
p=d.parents[1]/'current-wechat-release.json'
assert json.loads(p.read_text())==previous
dest=d/'release-record.json'
dest.write_text(json.dumps(r,ensure_ascii=False,indent=2)+'\n')
tmp=d/'new-pointer.json'
tmp.write_bytes(dest.read_bytes())
os.replace(tmp,p)
assert p.read_bytes()==dest.read_bytes()
print(r['clientVersion'],r['uploadTaskId'],r['artifact']['treeSha256'])
