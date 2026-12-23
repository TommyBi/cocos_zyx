#!/bin/bash
set -Eeuo pipefail
umask 077
app=/opt/tcjstory/apps/cocos-zyx
rel=20261217-production-tasks-02
dir=$app/releases/$rel
b=/opt/tcjstory/backups/cocos-zyx-$rel/production
cd "$dir"
exec 9>"$app/.production-release.lock"
flock -n 9
exec 8>"$app/.staging-release.lock"
flock -n 8
prod=tcjstory-cocos-zyx-cocos_zyx_api-1
stage=tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1
gateway=tcjstory-dawn-gateway-1
base=$app/server/docker-compose.yml
prior=$app/releases/20261217-production-tasks-01/production-image.override.yml
next=$dir/production-image.override.yml
oldtag=cocos-zyx-production:20261217-production-tasks-01
tag=cocos-zyx-production:$rel
svc=cocos_zyx_api
old=sha256:a309716e675b94417ebd74b9e3822519449d7eb64a29e487fc98c9a92c341d18
img=sha256:56213e52038f3e0c196b831c32d0454918ef7d2df82d9befea3671eb8471707b
vol=/var/lib/docker/volumes/tcjstory-cocos-zyx_cocos_zyx_data/_data
url=https://api.tcjstory.cn/v1/cocos-zyx
oldcompose(){ docker compose -f "$base" -f "$prior" "$@"; }
newcompose(){ docker compose -f "$base" -f "$next" "$@"; }
other(){ docker inspect -f '{{.Id}} {{.Image}}' "$stage" "$gateway"; }
current(){ docker inspect -f '{{.Id}} {{.Image}} {{.Config.Image}}' "$prod" "$stage" "$gateway"; }
environment(){ docker inspect -f '{{json .Config.Env}}' "$prod" | python3 -c 'import sys,json,hashlib; print(hashlib.sha256(json.dumps(sorted(json.load(sys.stdin))).encode()).hexdigest())'; }
config(){ python3 -c 'import sys,json,hashlib; c=json.load(sys.stdin); c["services"]["cocos_zyx_api"].pop("image"); print(hashlib.sha256(json.dumps(c,sort_keys=True).encode()).hexdigest())'; }
health(){
 local schema=$1
 for i in {1..35}; do
  if curl -fsS --max-time 3 "$url/health" >"evidence/health-$schema.json" 2>/dev/null && python3 -c 'import sys,json; r=json.load(sys.stdin)["data"]; assert r["ok"] and r["apiVersion"]=={18:43,20:44}[int(sys.argv[1])] and r["schemaVersion"]==int(sys.argv[1]) and "footprints-v4" in r["capabilities"] and "night-layers-v1" in r["capabilities"] and ("tasks-v1" in r["capabilities"])==(sys.argv[1]=="20")' "$schema" <"evidence/health-$schema.json"; then return 0; fi
  sleep 1
 done
 return 1
}
rollback(){
 local rc=$?
 trap - ERR
 echo 'Reverting software, preserving online data' >&2
 oldcompose up -d --no-build --no-deps --pull never "$svc" && health 20
 exit "$rc"
}
sha256sum -c inputs.sha256 >evidence/inputs-verified.txt
sha256sum -c switch.sha256
sha256sum -c evidence/rollback.sha256 evidence/prior-image.sha256
test "$(cut -d' ' -f1 evidence/rollback.sha256)" = e2972c9887d5042c0384d8bb599e72b8b2a4834c27349aa2fb21c7328b57474e
python3 - <<'PY'
import json
r=json.load(open('evidence/rehearsal.json'))
assert r['passed'] and r['apiVersion']==44 and r['schemaBefore']==20 and r['schemaAfter']==20
assert r['originalRowsPreserved'] and r['optionalEngineChecked'] and r['oldClient']=='2026.12.17.01'
assert r['resumedScore']==570 and r['settlementDuplicateSafe'] and r['rewardRetriesSafe'] and r['freshRoundIdempotent']
assert r['priorReviveOrderPreserved'] and r['reviveCardPrice']==5 and r['firstCheckin']==1 and r['dailyElementAward']==2
assert json.load(open('evidence/rollback-test.json'))['allContentsPreserved']
stage=json.load(open('staging-release-record.json'))
assert stage['night']['passed'] and stage['tasks']['passed'] and stage['clientVersion']=='2026.12.17.02'
assert json.load(open('evidence/dry-audit.json'))['allExistingRowsPreserved']
assert json.load(open('evidence/rollback-test.json'))['rollbackSchema']==20
assert stage['intro']['passed'] and len(stage['legacyTasks']['daily'])==4 and len(stage['tasks']['daily'])==6
intro=json.load(open('evidence/intro-before.json'))
assert intro['passed'] and intro['results']==stage['intro']['results']
assert stage['image']=='sha256:56213e52038f3e0c196b831c32d0454918ef7d2df82d9befea3671eb8471707b'
PY
current | cmp - initial-ids
(cd "$app" && sha256sum -c "$dir/initial-state.sha256")
test "$(docker image inspect -f '{{.Id}}' "$oldtag")" = "$old"
test "$(docker image inspect -f '{{.Id}}' cocos-zyx-staging:20261217-staging-tasks-02b)" = "$img"
test "$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.config_files"}}' "$prod")" = "$base,$prior"
test "$(docker inspect -f '{{(index .Mounts 0).Source}}' "$prod")" = "$vol"
test "$(docker exec "$prod" printenv DB_PATH)" = /app/data/game.sqlite
test "$(docker exec "$prod" printenv ENABLE_GM_ROUTES)" = 0
test "$(docker exec "$prod" printenv NODE_ENV)" = production
test "$(df -B1 . | tail -1 | awk '{print $4}')" -gt 2500000000
test ! -e evidence/after-runtime.txt
test ! -e "$b/cutover.sqlite"
test ! -e "$b/post.sqlite"
test ! -e "$vol/game.sqlite-wal"; test ! -e "$vol/game.sqlite-journal"
(cd "$b"; sha256sum --quiet -c "$dir/evidence/backup-content.sha256")
cmp "$b/.env" "$app/server/.env"
test "$(docker exec "$prod" printenv FOOTPRINTS_CDN)" = 1
cmp cities.json "$vol/footprints-content/active"
docker exec -i "$prod" sh -c 'cd /app && sha256sum -c -' <previous.sha256 >evidence/before-runtime.txt
docker exec -i "$stage" sh -c 'cd /app && sha256sum -c -' <runtime.sha256 >evidence/staging-runtime.txt
other >evidence/other-before.txt
environment >evidence/env-before.sha256
sed "s|image: $oldtag|image: $tag|" "$prior" > "$next"
test "$(newcompose config --images)" = "$tag"
oldcompose config --format json | config >evidence/config.sha256
newcompose config --format json | config | cmp - evidence/config.sha256
health 20
if docker image inspect "$tag" >/dev/null 2>&1; then test "$(docker image inspect -f '{{.Id}}' "$tag")" = "$img"; else docker image tag "$img" "$tag"; fi
test "$(docker image inspect -f '{{.Id}}' "$tag")" = "$img"
current | cmp - initial-ids
start=$(date +%s.%N)
trap rollback ERR
oldcompose stop -t 12 "$svc"
test ! -e "$vol/game.sqlite-wal"; test ! -e "$vol/game.sqlite-journal"
cp "$vol/game.sqlite" "$b/cutover.sqlite"
python3 -c 'import sqlite3,sys;db=sqlite3.connect("file:"+sys.argv[1]+"?mode=ro&immutable=1",uri=True);assert db.execute("pragma integrity_check").fetchall()==[("ok",)] and db.execute("pragma user_version").fetchone()==(20,)' "$b/cutover.sqlite"
newcompose up -d --no-deps --no-build --pull never "$svc"
health 20
end=$(date +%s.%N)
awk -v a="$start" -v b="$end" 'BEGIN{print b-a}' >evidence/switch-seconds
test "$(docker inspect -f '{{.Image}}' "$prod")" = "$img"
test "$(docker inspect -f '{{(index .Mounts 0).Source}}' "$prod")" = "$vol"
other | cmp - evidence/other-before.txt
environment | cmp - evidence/env-before.sha256
docker exec -i "$prod" sh -c 'cd /app && sha256sum -c -' <runtime.sha256 >evidence/after-runtime.txt
cmp cities.json "$vol/footprints-content/active"
cp "$vol/game.sqlite" "$b/post.sqlite"
python3 ops/verify-data.py "$b/post.sqlite" "$b/cutover.sqlite" >evidence/post-audit.json
test "$(docker exec "$prod" printenv ENABLE_GM_ROUTES)" = 0
docker exec "$prod" sh -c 'cd /app; find src review-config package*.json -type f | LC_ALL=C sort | xargs sha256sum' | cmp - runtime.sha256
trap - ERR
current >evidence/after-ids
sha256sum "$b/cutover.sqlite" > evidence/cutover.sha256
gzip -1c "$b/cutover.sqlite" | /opt/tcjstory/ops/chloe-rollback/age -R ops/recipient.pub -o "$b/cutover.sqlite.gz.age"
sha256sum "$b/cutover.sqlite".gz.age >evidence/encrypted-cutover.sha256
echo "Production verified, switch seconds $(cat evidence/switch-seconds)"
