from pathlib import Path
import sys,hashlib,json,shutil
d=Path(__file__).resolve().parent
r=d.parent/'20261217-production-tasks-01'
n=d.parent/'20261217-staging-tasks-02b'
ops=d/'ops'
old=json.loads((d/'previous-production.json').read_bytes())
stage=json.loads((d/'staging-release-record.json').read_bytes())
assert old['releaseId']==r.name and stage['releaseId']==n.name
image=stage['image'][7:]
previous=old['image'][7:]
archive=(n/'server-evidence/evidence/prior-image.sha256').read_text().split()[0]
def load(k):
 return (r/'ops'/k).read_text().replace(r.name,d.name).replace(old['previousReleaseId'],r.name).replace(old['promotedFrom'],n.name).replace(previous,image).replace(old['previousImage'][7:],previous).replace(old['backupImageSha256'],archive).replace('2026.12.17.01','2026.12.17.02').replace('2026.12.15.01','2026.12.17.01')
def put(k,data):
 (ops/k).write_text(data)
for k in ['check-cdn.py','production-readback.cjs','recipient.pub']:
 shutil.copyfile(r/'ops'/k,ops/k)
for k in ['audit.py','accept-tasks.cjs']:
 shutil.copyfile(n/'ops'/k,ops/k)
shutil.copyfile(n/'legacy-engine.js',ops/'legacy-engine.js')
shutil.copyfile(n/'intro-accept.cjs',ops/'intro-accept.cjs')
put('public.py',load('public.py'))
put('verify-data.py',load('verify-data.py').replace("assert after == before | {'task_claims', 'task_clears', 'task_bombs'}","assert after == before and {'task_claims','task_clears','task_bombs'} <= before").replace("prior.user_version') == 18","prior.user_version') == 20").replace("('night_wins','*')","('night_wins','*'), ('task_claims','*'), ('task_clears','*'), ('task_bombs','*')"))
put('seal.sh',load('seal.sh'))
put('intro.sh',"""set -euo pipefail
umask 077
img="""+stage['image']+"""
docker run --rm --network none --read-only --tmpfs /tmp:rw,nosuid,nodev,size=128m -e NODE_ENV=development -e ALLOW_GUEST_ACCOUNTS=1 -e ENABLE_GM_ROUTES=0 -e DB_PATH=/tmp/intro.sqlite -v "$PWD/ops/intro-accept.cjs:/probe/intro.cjs:ro" --entrypoint node "$img" /probe/intro.cjs > "evidence/intro-$1.log" 2>&1
grep '"passed":true' "evidence/intro-$1.log" > "evidence/intro-$1.json"
python3 - "$1" <<'END'
import json,sys
r=json.load(open('evidence/intro-'+sys.argv[1]+'.json'))
assert r['passed'] and r['isolated'] and r['thirdLevelPreview']
assert [(t['level'],t['total'],t['layers'],t['beans'],t['duplicateSafe']) for t in r['results']]==[(1,9,2,2,True),(2,18,3,2,True)]
END
""")
backup="""
cp --reflink=auto /opt/tcjstory/backups/cocos-zyx-"""+n.name+"""/staging/image.tar.gz "$b/image.tar.gz"
sha256sum "$b/image.tar.gz" > "$ev/prior-image.sha256"
test "$(cut -d' ' -f1 "$ev/prior-image.sha256")" = """+archive+"""
gzip -t "$b/image.tar.gz"
tar -xzOf "$b/image.tar.gz" index.json | python3 -c 'import sys,json;assert [m["digest"] for m in json.load(sys.stdin)["manifests"]]==[sys.argv[1]]' "$prev"
test "$(tar -xzOf "$b/image.tar.gz" "blobs/sha256/"""+previous+"""" |sha256sum |cut -d' ' -f1)" = """+previous+"""
echo 'Prior image backup checked'
"""
pre=load('prepare.sh').replace('ops/public.py 18','ops/public.py 20').replace('API 43','API 44').replace('cp -p "$app"/server/',backup+'\ncp -p "$app"/server/')
pre=pre.replace("cat \"$ev/rehearsal.json\"","cat \"$ev/rehearsal.json\"\nbash ops/intro.sh before\ncat evidence/intro-before.json")
put('prepare.sh',pre)
switch=load('switch.sh').replace('health 18','health 20').replace("r['schemaBefore']==18","r['schemaBefore']==20").replace(old['backupSha256'],'BACKUP_MATCH_PENDING')
switch=switch.replace("assert json.load(open('evidence/dry-audit.json'))['allExistingRowsPreserved']", """assert json.load(open('evidence/dry-audit.json'))['allExistingRowsPreserved']
assert json.load(open('evidence/rollback-test.json'))['rollbackSchema']==20
assert stage['intro']['passed'] and len(stage['legacyTasks']['daily'])==4 and len(stage['tasks']['daily'])==6
intro=json.load(open('evidence/intro-before.json'))
assert intro['passed'] and intro['results']==stage['intro']['results']
assert stage['image']=='"""+stage['image']+"""'""")
switch=switch.replace('sha256sum -c evidence/rollback.sha256','sha256sum -c evidence/rollback.sha256 evidence/prior-image.sha256').replace('cp "$vol/game.sqlite" "$b/cutover.sqlite"','''cp "$vol/game.sqlite" "$b/cutover.sqlite"
python3 -c 'import sqlite3,sys;db=sqlite3.connect("file:"+sys.argv[1]+"?mode=ro&immutable=1",uri=True);assert db.execute("pragma integrity_check").fetchall()==[("ok",)] and db.execute("pragma user_version").fetchone()==(20,)' "$b/cutover.sqlite"''')
(d/'switch.template').write_text(switch)
put('publish-pointer.sh',load('publish-pointer.sh'))
record=load('record.py').replace("and w['frontendPublished'] and","and not w['frontendPublished'] and").replace('User reported WeChat approval and publication.','User reported WeChat approval and requested backend deployment only.').replace('frontendPublicationReportedByUser=True','frontendPublicationReportedByUser=False').replace('requiresWeChatPublication=False','requiresWeChatPublication=True').replace('User reported approval and publication','User reported approval. Frontend publication not reported.').replace('isolatedPostCutover=test,','isolatedPostCutover=test,isolatedIntro=read("evidence/intro-after.json"),stagingLegacyTasks=s["legacyTasks"],')
record=record.replace("after=read('public-final.json')","""assert old['releaseId']=='20261217-production-tasks-01' and old['approvedClientVersion']=='2026.12.17.01'
assert a['previousTables']==26 and not a['newTables']
assert test['oldClient']=='2026.12.17.01' and test['resumedScore']==570 and test['optionalEngineChecked']
assert read('evidence/intro-after.json')==read('evidence/intro-before.json')==s['intro']
assert len(s['legacyTasks']['daily'])==4 and len(s['tasks']['daily'])==6
after=read('public-final.json')""")
assert 'intro-before' in record
put('record.py',record)
