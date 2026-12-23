#!/bin/bash
set -euo pipefail
umask 077
app=/opt/tcjstory/apps/cocos-zyx
rel=20261217-production-tasks-02
cd "$app/releases/$rel"
exec 9>"$app/.production-release.lock"; flock -n 9
exec 8>"$app/.staging-release.lock"; flock -n 8
old=tcjstory-cocos-zyx-cocos_zyx_api-1
stage=tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1
img=sha256:56213e52038f3e0c196b831c32d0454918ef7d2df82d9befea3671eb8471707b
prev=sha256:a309716e675b94417ebd74b9e3822519449d7eb64a29e487fc98c9a92c341d18
vol=/var/lib/docker/volumes/tcjstory-cocos-zyx_cocos_zyx_data/_data
b=/opt/tcjstory/backups/cocos-zyx-$rel/production
ev=$PWD/evidence
sha256sum --quiet -c inputs.sha256
(cd "$app"; sha256sum --quiet -c "releases/$rel/initial-state.sha256")
docker inspect -f '{{.Id}} {{.Image}} {{.Config.Image}}' "$old" "$stage" tcjstory-dawn-gateway-1 |cmp - initial-ids
test "$(docker inspect -f '{{.Image}}' "$old")" = "$prev"
test "$(docker inspect -f '{{.Image}}' "$stage")" = "$img"
test "$(docker inspect -f '{{(index .Mounts 0).Source}}' "$old")" = "$vol"
test "$(docker exec "$old" printenv DB_PATH)" = /app/data/game.sqlite
test "$(docker exec "$old" printenv NODE_ENV)" = production
test "$(docker exec "$old" printenv ENABLE_GM_ROUTES)" = 0
test "$(docker exec "$stage" printenv ENABLE_GM_ROUTES)" = 0
test "$(docker exec "$old" printenv FOOTPRINTS_CDN)" = 1
test "$(docker image inspect -f '{{.Id}}' cocos-zyx-production:20261217-production-tasks-01)" = "$prev"
test "$(docker image inspect -f '{{.Id}}' cocos-zyx-staging:20261217-staging-tasks-02b)" = "$img"
docker image inspect "$prev" "$img" | python3 -c 'import json,sys;a,b=json.load(sys.stdin);assert b["RootFS"]["Layers"][:-1]==a["RootFS"]["Layers"];assert a["Config"]==b["Config"]'
for svc in "$old" "$stage";do
  f=runtime.sha256; if [ "$svc" = "$old" ];then f=previous.sha256;fi
  docker exec "$svc" sh -c 'cd /app; find src review-config package*.json -type f | LC_ALL=C sort | xargs sha256sum' | cmp - "$f"
done
sha256sum --quiet -c "$app/releases/20261217-staging-tasks-02b/evidence/prior-image.sha256"
cmp "$vol/footprints-content/active" cities.json
test "$(readlink "$vol/footprints-content/active")" = "$(sha256sum cities.json|cut -c1-64).json"
test "$(df -B1 . | tail -1|awk '{print $4}')" -gt 2500000000
test ! -e "$vol/game.sqlite-wal";test ! -e "$vol/game.sqlite-journal"
python3 ops/public.py 20 >public-before.json
echo 'API 44, staging 44, previous and candidate images, persistent content and gateway verified'
test ! -e "$b"; mkdir -p -m 700 "$b"

cp --reflink=auto /opt/tcjstory/backups/cocos-zyx-20261217-staging-tasks-02b/staging/image.tar.gz "$b/image.tar.gz"
sha256sum "$b/image.tar.gz" > "$ev/prior-image.sha256"
test "$(cut -d' ' -f1 "$ev/prior-image.sha256")" = bec286d712089f441700f32b79c8bf92018cdd246c7b71bf942fa1b479fc2d64
gzip -t "$b/image.tar.gz"
tar -xzOf "$b/image.tar.gz" index.json | python3 -c 'import sys,json;assert [m["digest"] for m in json.load(sys.stdin)["manifests"]]==[sys.argv[1]]' "$prev"
test "$(tar -xzOf "$b/image.tar.gz" "blobs/sha256/a309716e675b94417ebd74b9e3822519449d7eb64a29e487fc98c9a92c341d18" |sha256sum |cut -d' ' -f1)" = a309716e675b94417ebd74b9e3822519449d7eb64a29e487fc98c9a92c341d18
echo 'Prior image backup checked'

cp -p "$app"/server/{.env,docker-compose.yml} "$app"/production-current-release.json "$app"/releases/20261217-production-tasks-01/production-image.override.yml "$b/"
cp -a "$vol/footprints-content" "$b/"
cp "$vol/game.sqlite" "$b/before.sqlite"
(cd "$b"; sha256sum before.sqlite footprints-content/active production-current-release.json docker-compose.yml production-image.override.yml) > "$ev/backup-content.sha256"
docker run --rm --network none --read-only --entrypoint node -v "$b/before.sqlite:/tmp/test.sqlite:ro" "$img" -e 'const fs=require("fs");require("sql.js")().then(SQL=>{const db=new SQL.Database(fs.readFileSync("/tmp/test.sqlite"));require("./src/schema").migrateSchema(db);fs.writeFileSync(1,db.export())})' > "$b/migrated.sqlite"
python3 ops/audit.py "$b/migrated.sqlite" "$b/before.sqlite" >"$ev/dry-audit.json"
docker run --rm --network none --read-only --entrypoint node -v "$b/migrated.sqlite:/tmp/test.sqlite:ro" "$prev" -e 'const fs=require("fs");require("sql.js")().then(SQL=>{const db=new SQL.Database(fs.readFileSync("/tmp/test.sqlite"));require("./src/schema").migrateSchema(db);fs.writeFileSync(1,db.export())})' > "$b/reversed.sqlite"
python3 - "$b" <<'PY'
import sqlite3,sys,json
b=sys.argv[1]
d=sqlite3.connect('file:'+b+'/reversed.sqlite?mode=ro&immutable=1',uri=True)
d.execute('attach database ? as orig',('file:'+b+'/migrated.sqlite?mode=ro&immutable=1',))
tabs=[r[0] for r in d.execute("select name from orig.sqlite_master where type='table'")]
for t in tabs:
 assert t.replace('_','').isalnum()
 for src,dst in [('main','orig'),('orig','main')]:
  assert not d.execute(f'select * from {src}.{t} except select * from {dst}.{t} limit 1').fetchone(),t
print(json.dumps(dict(allContentsPreserved=True,tables=len(tabs),rollbackSchema=d.execute('pragma user_version').fetchone()[0])),file=open('evidence/rollback-test.json','w'))
PY
echo 'Dry migration and reverse compatibility verified'
docker run --rm --network none --entrypoint node --read-only --tmpfs /tmp:rw,nosuid,nodev,size=512m -v "$PWD/ops/accept-tasks.cjs:/probe/check.cjs:ro" -v "$PWD/ops/legacy-engine.js:/probe/legacy.js:ro" -v "$b/before.sqlite:/probe/input.sqlite:ro" -v "$vol/footprints-content:/probe/cities:ro" -e FOOTPRINTS_CONTENT_DIR=/probe/cities -e FOOTPRINTS_CDN=1 "$img" /probe/check.cjs /probe/input.sqlite /probe/legacy.js >"$ev/isolated-content.log" 2>&1
if grep -q '加载失败' "$ev/isolated-content.log";then exit 1;fi
grep '"passed": *true' "$ev/isolated-content.log" > "$ev/rehearsal.json"
(cd "$b"; sha256sum --quiet -c "$ev/backup-content.sha256")
cat "$ev/rehearsal.json"
bash ops/intro.sh before
cat evidence/intro-before.json
