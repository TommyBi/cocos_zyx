#!/bin/bash
set -Eeuo pipefail
umask 077
app=/opt/tcjstory/apps/cocos-zyx
rel=20261215-production-mood-shop-01
dir=$app/releases/$rel
cd "$dir"
exec 9>"$app/.production-release.lock"
flock -n 9
exec 8>"$app/.staging-release.lock"
flock -n 8
prod=tcjstory-cocos-zyx-cocos_zyx_api-1
stage=tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1
gateway=tcjstory-dawn-gateway-1
base=$app/server/docker-compose.yml
prior=$app/releases/20261210-shanghai-live-r05/production-image.override.yml
next=$dir/production-image.override.yml
oldtag=cocos-zyx-production:20261210-shanghai-live-r05
tag=cocos-zyx-production:$rel
svc=cocos_zyx_api
old=sha256:b3038b9027190696dbf9e742439b39f359e2fa2d322e3b5e307fb41c2cbe13fb
img=sha256:5d59ff112fde40b4e0c63c1203933d96c23d2246140fa602a778e2dd0bd731ee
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
  if curl -fsS --max-time 3 "$url/health" >"evidence/health-$schema.json" 2>/dev/null && python3 -c 'import sys,json; r=json.load(sys.stdin)["data"]; assert r["ok"] and r["apiVersion"]==43 and r["schemaVersion"]==int(sys.argv[1]) and "footprints-v4" in r["capabilities"] and ("night-layers-v1" in r["capabilities"])==(sys.argv[1]=="18")' "$schema" <"evidence/health-$schema.json"; then return 0; fi
  sleep 1
 done
 return 1
}
rollback(){
 local rc=$?
 trap - ERR
 echo 'Reverting software, preserving online data' >&2
 oldcompose up -d --no-build --no-deps --pull never "$svc" && health 17
 exit "$rc"
}
sha256sum -c rehearsal.sha256 >evidence/inputs-verified.txt
sha256sum -c switch.sha256
sha256sum -c evidence/rollback.sha256
test "$(cut -d' ' -f1 evidence/rollback.sha256)" = 579a129b61e0694f27d8e7ff3fd8e1054dc5bd67a2f52b0a262d12382fa0bb78
python3 - <<'PY'
import json
r=json.load(open('evidence/rehearsal.json'))
assert r['passed'] and r['night']['passed'] and r['night']['rewardAppliedOnce'] and r['night']['pickAppliedOnce']
assert r['checkpointResumeAndSettlement'] and r['startAndSettlementIdempotency'] and r['footprints']['playableCities']==10
assert json.load(open('evidence/dry-audit.json'))['allExistingRowsPreserved']
PY
current | cmp - initial-ids
(cd "$app" && sha256sum -c "$dir/initial-state.sha256")
test "$(docker image inspect -f '{{.Id}}' "$oldtag")" = "$old"
test "$(docker image inspect -f '{{.Id}}' cocos-zyx-staging:20261215-staging-mood-shop-01)" = "$img"
test "$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.config_files"}}' "$prod")" = "$base,$prior"
test "$(docker inspect -f '{{(index .Mounts 0).Source}}' "$prod")" = "$vol"
test "$(docker exec "$prod" printenv DB_PATH)" = /app/data/game.sqlite
test "$(docker exec "$prod" printenv ENABLE_GM_ROUTES)" = 0
test "$(docker exec "$prod" printenv NODE_ENV)" = production
test "$(df -B1 . | tail -1 | awk '{print $4}')" -gt 2500000000
test ! -e evidence/after-runtime.txt
test ! -e cutover.sqlite
cmp cities.json "$vol/footprints-content/active"
docker exec -i "$prod" sh -c 'cd /app && sha256sum -c -' <previous.sha256 >evidence/before-runtime.txt
docker exec -i "$stage" sh -c 'cd /app && sha256sum -c -' <runtime.sha256 >evidence/staging-runtime.txt
other >evidence/other-before.txt
environment >evidence/env-before.sha256
sed "s|image: $oldtag|image: $tag|" "$prior" > "$next"
test "$(newcompose config --images)" = "$tag"
oldcompose config --format json | config >evidence/config.sha256
newcompose config --format json | config | cmp - evidence/config.sha256
health 17
if docker image inspect "$tag" >/dev/null 2>&1; then test "$(docker image inspect -f '{{.Id}}' "$tag")" = "$img"; else docker image tag "$img" "$tag"; fi
test "$(docker image inspect -f '{{.Id}}' "$tag")" = "$img"
current | cmp - initial-ids
start=$(date +%s.%N)
trap rollback ERR
oldcompose stop -t 12 "$svc"
cp "$vol/game.sqlite" cutover.sqlite
newcompose up -d --no-deps --no-build --pull never "$svc"
health 18
end=$(date +%s.%N)
awk -v a="$start" -v b="$end" 'BEGIN{print b-a}' >evidence/switch-seconds
test "$(docker inspect -f '{{.Image}}' "$prod")" = "$img"
test "$(docker inspect -f '{{(index .Mounts 0).Source}}' "$prod")" = "$vol"
other | cmp - evidence/other-before.txt
environment | cmp - evidence/env-before.sha256
docker exec -i "$prod" sh -c 'cd /app && sha256sum -c -' <runtime.sha256 >evidence/after-runtime.txt
cmp cities.json "$vol/footprints-content/active"
cp "$vol/game.sqlite" post.sqlite
python3 ops/verify-data.py post.sqlite cutover.sqlite >evidence/post-audit.json
trap - ERR
current >evidence/after-ids
sha256sum cutover.sqlite > evidence/cutover.sha256
gzip -1c cutover.sqlite | /opt/tcjstory/ops/chloe-rollback/age -R ops/recipient.pub -o cutover.sqlite.gz.age
sha256sum cutover.sqlite.gz.age >evidence/encrypted-cutover.sha256
echo "Production verified, switch seconds $(cat evidence/switch-seconds)"
