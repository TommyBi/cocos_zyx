from pathlib import Path
import fcntl,hashlib,json,os,subprocess,tempfile
release = Path(__file__).resolve().parent
app = release.parent.parent
pointer = app/'production-current-release.json'
with (app/'.production-release.lock').open('a') as lock:
    fcntl.flock(lock,fcntl.LOCK_EX)
    data=(release/'verified-release-record.json').read_bytes()
    record=json.loads(data)
    assert record['releaseId']==release.name=='20261203-production-footprints-video'
    assert record['approvedClientVersion']=='2026.12.03.01' and record['productionBackendMatchesApprovedReview']
    assert record['dataAuditPassed'] and record['productionHealthVerified'] and record['tablesPreserved']==16
    assert record['copyCompatibility']['openingSteps']==[{'round':5,'steps':15},{'round':6,'steps':10}]
    backup=Path(record['backup'])/'previous-pointer.json'
    assert pointer.read_bytes() in (backup.read_bytes(),data)
    assert json.loads(backup.read_bytes())['image']==record['previousImage']
    approved=json.loads((app/'staging-current-release.json').read_text())
    assert record['promotedFrom']==approved['releaseId'] and record['image']==approved['stagingImage']
    identity=subprocess.check_output(['docker','inspect','-f','{{.Id}} {{.Image}}','tcjstory-cocos-zyx-cocos_zyx_api-1'],text=True).split()
    assert identity==[record['container'],record['image']]
    for target in [release/'release-record.json',pointer]:
        with tempfile.NamedTemporaryFile(dir=target.parent,delete=False) as tmp:
            tmp.write(data); tmp.flush(); os.fsync(tmp.fileno())
        os.replace(tmp.name,target)
        assert target.read_bytes()==data
    print(json.dumps({'releaseId':record['releaseId'],'container':identity[0],'image':identity[1],'sha256':hashlib.sha256(data).hexdigest()}))
