#!/usr/bin/env python3
"""Publish the completed Staging ledger after verifying the candidate and previous pointer."""
import fcntl
import hashlib
import json
import os
import subprocess
import tempfile
from pathlib import Path
release = '20261203-staging-footprints-video-review-01'
app = Path('/opt/tcjstory/apps/cocos-zyx')
here = app / 'releases' / release
pointer = app / 'staging-current-release.json'
candidate = here / 'verified-staging-record.json'
staging = 'tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1'
def sha(data):
    return hashlib.sha256(data).hexdigest()
def publish(dest, data):
    with tempfile.NamedTemporaryFile(dir=dest.parent,delete=False) as tmp:
        tmp.write(data)
        tmp.flush()
        os.fsync(tmp.fileno())
    os.replace(tmp.name,dest)
with (app / '.staging-release.lock').open('a') as lock:
    fcntl.flock(lock, fcntl.LOCK_EX)
    data = candidate.read_bytes()
    record = json.loads(data)
    old = json.loads(pointer.read_bytes())
    assert old['releaseId'] in {release, '20261202-staging-opening-review-01'}
    if old['releaseId'] == release:
        assert pointer.read_bytes() == data
    assert record['releaseId'] == release and record['stagingSmokePassed'] and record['stagingSmoke']['passed']
    assert record['dataAuditPassed'] and record['runningFallback']['passed']
    current = subprocess.check_output(['docker','inspect','-f','{{.Id}} {{.Image}}',staging],text=True).split()
    assert current == [record['stagingContainer'],record['stagingImage']]
    current_production = subprocess.check_output(['docker','inspect','-f','{{.Id}} {{.Image}}','tcjstory-cocos-zyx-cocos_zyx_api-1'],text=True).split()
    assert current_production == [record['productionContainer'],record['productionImage']]
    publish(here / 'staging-release-record.json',data)
    publish(pointer,data)
    assert pointer.read_bytes() == data == (here / 'staging-release-record.json').read_bytes()
    print(json.dumps({'passed':True,'releaseId':release,'pointer':str(pointer),'sha256':sha(data),'stagingImage':current[1],'stagingContainer':current[0]}))
