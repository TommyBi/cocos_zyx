#!/bin/bash
set -Eeuo pipefail
umask 077
app=/opt/tcjstory/apps/cocos-zyx
rel=20261217-staging-tasks-02b
prev=20261217-staging-tasks-01
cd "$app/releases/$rel"
exec 9>"$app/.staging-release.lock"
flock -n 9
ev=$PWD/evidence
mkdir -p "$ev"
backup=/opt/tcjstory/backups/cocos-zyx-$rel/staging
mkdir -p "$backup"
base="$app/server/docker-compose.staging.yml"
prior="$app/releases/$prev/staging-image.override.yml"
next="$PWD/staging-image.override.yml"
svc=tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1
service=cocos_zyx_api_staging
url=https://staging-api.tcjstory.cn/v1/cocos-zyx
old=sha256:a309716e675b94417ebd74b9e3822519449d7eb64a29e487fc98c9a92c341d18
tag=cocos-zyx-staging:$rel
oldtag=cocos-zyx-staging:$prev
prevcomp(){ docker compose -f "$base" -f "$prior" "$@"; }
newcomp(){ docker compose -f "$base" -f "$next" "$@"; }
config(){ python3 -c 'import json,sys,hashlib;c=json.load(sys.stdin);s=c["services"]["cocos_zyx_api_staging"];s.pop("image");s.pop("build",None);print(hashlib.sha256(json.dumps(c,sort_keys=True).encode()).hexdigest())'; }
others(){ docker inspect -f '{{.Id}} {{.Image}}' tcjstory-cocos-zyx-cocos_zyx_api-1 tcjstory-dawn-gateway-1; sha256sum "$app/production-current-release.json"; }
envhash(){ docker inspect -f '{{json .Config.Env}}' "$svc" | python3 -c 'import hashlib,json,sys;print(hashlib.sha256(json.dumps(sorted(json.load(sys.stdin))).encode()).hexdigest())'; }
health(){
 for i in {1..30};do
 if curl -fsS --max-time 4 "$url/health" >"$ev/health-$1.json" 2>/dev/null && python3 -c 'import json,sys;d=json.load(sys.stdin)["data"];assert d["ok"] and d["apiVersion"]=={18:43,20:44}[int(sys.argv[1])] and d["schemaVersion"]==int(sys.argv[1]) and "footprints-v4" in d["capabilities"] and "night-layers-v1" in d["capabilities"] and (int(sys.argv[1])==18 or "tasks-v1" in d["capabilities"])' "$1" < "$ev/health-$1.json";then return 0;fi
 sleep 1
 done
 return 1
}
rollback(){
 local rc=1
 trap - ERR
 echo 'Staging rollback, preserve data' >&2
 prevcomp up -d --no-deps --no-build --pull never "$service" && health 20
 exit "$rc"
}
sha256sum -c files.sha256 >"$ev/src-verified"
test "$(docker inspect -f '{{.Id}}' "$svc")" = "$(head -1 preflight.txt)"
test "$(docker inspect -f '{{.Image}}' "$svc")" = "$old"
test "$(docker image inspect -f '{{.Id}}' "$oldtag")" = "$old"
test "$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.config_files"}}' "$svc")" = "$base,$prior"
(cd "$app"; grep 'current-release.json$' releases/$rel/preflight.txt |sha256sum -c -)
test "$(docker exec "$svc" printenv ENABLE_GM_ROUTES)" = 0
test "$(docker exec "$svc" printenv NODE_ENV)" = staging
docker exec "$svc" cat /app/data/footprints-content/active |cmp - cities.json
docker exec -i "$svc" sh -c 'cd /app; sha256sum -c -' <candidate/previous.sha256 >"$ev/before"
health 20
others > "$ev/others-before"
envhash > "$ev/env-before"
vol=$(docker inspect -f '{{(index .Mounts 0).Source}}' "$svc")
db=$vol/game-staging.sqlite
test -f "$db"
test ! -e "$db-wal"
test "$(docker exec "$svc" printenv FOOTPRINTS_CDN)" = 1
docker exec "$svc" cat /app/src/boardEngine.js > "$ev/legacy-engine.js"
test "$(sha256sum "$ev/legacy-engine.js" | cut -c1-64)" = "$(grep '  src/boardEngine.js$' candidate/previous.sha256|cut -c1-64)"
test "$(df -B1 . | tail -1|awk '{print $4}')" -gt 2500000000
test ! -e "$backup/before.sqlite"
test ! -e "$backup/image.tar.gz"
if docker image inspect "$tag" >/dev/null 2>&1;then exit 1;fi
test "$(readlink "$vol/footprints-content/active")" = "$(sha256sum cities.json |cut -c1-64).json"
test ! -e "$db-journal"
cmp "$vol/footprints-content/active" cities.json
cp -p "$base" "$prior" "$app/server/.env.staging" "$app/staging-current-release.json" cities.json "$backup/"
docker image save "$oldtag" | gzip -1 > "$backup/image.tar.gz"
gzip -t "$backup/image.tar.gz"
sha256sum "$backup/image.tar.gz" > "$ev/prior-image.sha256"
docker build --network=none --pull=false -t "$tag" candidate/image >"$ev/build.log" 2>&1
img=$(docker image inspect -f '{{.Id}}' "$tag")
docker image inspect "$old" "$img" | python3 -c 'import json,sys;a,b=json.load(sys.stdin);assert b["RootFS"]["Layers"][:-1]==a["RootFS"]["Layers"];assert a["Config"]==b["Config"]'
docker run --rm -i --network none --entrypoint sh "$img" -c 'cd /app; sha256sum -c -' <candidate/runtime.sha256 >"$ev/image-check"
docker run --rm --read-only --network none --entrypoint sh "$img" -c 'cd /app; find src review-config package*.json -type f | LC_ALL=C sort | xargs sha256sum' > "$ev/full-image-manifest"
cmp "$ev/full-image-manifest" candidate/runtime.sha256
echo "$img" > "$ev/image-id" 
cp -p "$db" "$backup/dry.sqlite"
docker run --rm --network none --entrypoint node -v "$backup/dry.sqlite:/tmp/test.sqlite:ro" "$img" -e 'const fs=require("fs");require("sql.js")().then(SQL=>{const db=new SQL.Database(fs.readFileSync("/tmp/test.sqlite"));require("./src/schema").migrateSchema(db);fs.writeFileSync(1,db.export())})' > "$backup/migrated.sqlite"
python3 ops/audit.py "$backup/migrated.sqlite" "$backup/dry.sqlite" >"$ev/dry-audit.json"
docker run --rm --network none --entrypoint node --read-only --tmpfs /tmp:rw,nosuid,nodev,size=512m -v "$PWD/ops/accept-tasks.cjs:/probe/check.cjs:ro" -v "$ev/legacy-engine.js:/probe/legacy.js:ro" -v "$backup/dry.sqlite:/probe/input.sqlite:ro" -v "$vol/footprints-content:/probe/cities:ro" -e FOOTPRINTS_CONTENT_DIR=/probe/cities -e FOOTPRINTS_CDN=1 "$img" /probe/check.cjs /probe/input.sqlite /probe/legacy.js >"$ev/isolated-content.log" 2>&1
if grep -q '加载失败' "$ev/isolated-content.log";then exit 1;fi
grep '"passed": *true' "$ev/isolated-content.log" > "$ev/isolated-content.json"
python3 -c 'import json; d=json.load(open("evidence/isolated-content.json"));assert d["passed"] and d["schemaBefore"]==d["schemaAfter"]==20 and d["rewardRetriesSafe"] and d["settlementDuplicateSafe"] and d["originalRowsPreserved"]' 
sed "s|image: $oldtag|image: $tag|;s|context: .*|context: $PWD/candidate/image|;s|dockerfile: .*|dockerfile: Dockerfile|" "$prior" > "$next"
test "$(newcomp config --images)" = "$tag"
prevcomp config --format json |config > "$ev/config-before"
newcomp config --format json |config |cmp - "$ev/config-before"
sha256sum -c files.sha256 >"$ev/rechecked"
test "$(docker inspect -f '{{.Id}}' "$svc")" = "$(head -1 preflight.txt)"
echo 'Staging checks complete, switching'
trap rollback ERR
prevcomp stop -t 10 "$service"
cp -p "$db" "$backup/before.sqlite"
chmod 600 "$backup/before.sqlite"
test ! -e "$db-wal"
python3 -c 'import sqlite3,sys;db=sqlite3.connect("file:"+sys.argv[1]+"?mode=ro&immutable=1",uri=True);assert db.execute("pragma integrity_check").fetchall()==[("ok",)] and db.execute("pragma user_version").fetchone()==(20,)' "$backup/before.sqlite"
sha256sum "$backup/before.sqlite" > "$ev/db.sha256"
newcomp up -d --no-deps --no-build --pull never "$service"
health 20
test "$(docker inspect -f '{{.Image}}' "$svc")" = "$img"
test "$(docker inspect -f '{{(index .Mounts 0).Source}}' "$svc")" = "$vol"
envhash |cmp - "$ev/env-before"
others |cmp - "$ev/others-before"
docker exec -i "$svc" sh -c 'cd /app; sha256sum -c -' <candidate/runtime.sha256 > "$ev/verified"
docker exec "$svc" cat /app/data/footprints-content/active |cmp - cities.json
for route in debug/profile debug/reset debug/night/start; do
 test "$(curl -sS --max-time 10 -o /dev/null -X POST -w '%{http_code}' "$url/$route")" = 404
done
cp -p "$db" "$backup/post.sqlite"
python3 ops/audit.py "$backup/post.sqlite" "$backup/before.sqlite" >"$ev/audit.json"
docker exec "$svc" sh -c 'cd /app; find src review-config package*.json -type f | LC_ALL=C sort | xargs sha256sum' |cmp - candidate/runtime.sha256
docker inspect -f '{{.Id}} {{.Image}} {{.Config.Image}}' "$svc" | tee "$ev/switched"
test "$(docker inspect -f '{{.Image}}' "$svc")" = "$img"
trap - ERR
echo 'Staging verified'
