#!/bin/bash
set -Eeuo pipefail
umask 077
rel=20261210-shanghai-live-r05
app=/opt/tcjstory/apps/cocos-zyx
dir=$app/releases/$rel
cd "$dir"
ev=$dir/evidence
env=$1
stage=tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1
prod=tcjstory-cocos-zyx-cocos_zyx_api-1
gateway=tcjstory-dawn-gateway-1
old=sha256:7b4b6549e1237addc6628db9067c662b7ff5fbe7389bda96fbfc3b244ab23492
img=sha256:b3038b9027190696dbf9e742439b39f359e2fa2d322e3b5e307fb41c2cbe13fb
prev=819c1ca55a6269f21ea2fd6076b9cfa9927eade2ba9a25737dd28acbe295a52f
rev=7f0b00f6d241c92fe900dc162fc05a59f5e1f3f1a5149227e7de78efc86616a6
store=/app/data/footprints-content
case "$env" in
 staging) svc=$stage; other=$prod; service=cocos_zyx_api_staging; base=$app/server/docker-compose.staging.yml; previous=20261204-staging-footprints-review-01; host=staging-api.tcjstory.cn; db=game-staging.sqlite; envfile=.env.staging; initial=9f97cae31817d808c422bf4b3e396666c7f5f82ddbb040fb1c45d11e6cdae542 ;;
 production) svc=$prod; other=$stage; service=cocos_zyx_api; base=$app/server/docker-compose.yml; previous=20261204-production-footprints; host=api.tcjstory.cn; db=game.sqlite; envfile=.env; initial=4967d6084c12e003d281764f483561663d185ed9427025b84361835a06506e43 ;;
 *) exit 2 ;;
esac
exec 9>"$app/.$env-release.lock"
flock -n 9
url=https://$host/v1/cocos-zyx
prior=$app/releases/$previous/$env-image.override.yml
new=$dir/$env-image.override.yml
tag=cocos-zyx-$env:$rel
backup=/opt/tcjstory/backups/cocos-zyx-$rel/$env
oldtag=cocos-zyx-$env:$previous
oldcompose(){ docker compose -f "$base" -f "$prior" "$@"; }
newcompose(){ docker compose -f "$base" -f "$new" "$@"; }
sameconfig(){ python3 -c 'import sys,json,hashlib;c=json.load(sys.stdin);c["services"][sys.argv[1]].pop("image");print(hashlib.sha256(json.dumps(c,sort_keys=True).encode()).hexdigest())' "$service"; }
envhash(){ docker inspect -f '{{json .Config.Env}}' "$svc" | python3 -c 'import hashlib,json,sys;print(hashlib.sha256(json.dumps(sorted(json.load(sys.stdin))).encode()).hexdigest())'; }
revision(){ docker exec "$svc" readlink "$store/active"; }
identity(){ docker inspect -f '{{.Id}} {{.Image}}' "$other" "$gateway"; }
ready(){
 local n
 for n in {1..25}; do
 if curl -fsS --max-time 3 "$url/health" > "$ev/$env-health.json" 2>/dev/null; then
 python3 -c 'import json,sys;h=json.load(open(sys.argv[1]))["data"];assert h["ok"] and h["apiVersion"]==43 and h["schemaVersion"]==17 and "footprints-v4" in h["capabilities"]' "$ev/$env-health.json" && return 0
 fi
 sleep 1
 done
 return 1
}
public(){
 local code
 code=$(curl -sS --max-time 15 -D "$ev/$env-headers" -o /dev/null -w '%{http_code}' "$url/footprints")
 test "$code" = 401
 tr -d '\r' < "$ev/$env-headers" | awk -v rev="$1" 'tolower($1)=="x-footprints-revision:" && $2==rev {ok=1} END{exit !ok}'
}
rollback(){
 local rc=$?
 trap - ERR
 set +e
 echo 'Switch failed; reverting content and service' >&2
 if test "$(revision)" = "$rev.json"; then
 docker exec "$svc" node /app/src/footprints-release.js rollback "$prev" || { echo 'Content rollback requires attention' >&2; exit 4; }
 fi
 oldcompose up -d --no-deps --no-build "$service" && ready && public "$prev" && echo 'Previous service recovered'
 exit "$rc"
}
sha256sum -c ops.sha256
(cd candidate && sha256sum -c ../candidate.sha256)
sha256sum -c "$ev/image-backup.sha256"
test "$(cat "$ev/approved-image-id")" = "$img"
test "$(docker inspect -f '{{.Id}}' "$svc")" = "$initial"
test "$(docker inspect -f '{{.Image}}' "$svc")" = "$old"
test "$(docker image inspect -f '{{.Id}}' "$oldtag")" = "$old"
test "$(docker inspect -f '{{.Id}}' "$gateway")" = 543926df457e8f554209645374d80ead5dc8eeb9dba72789dc7f946486545e32
test "$(revision)" = "$prev.json"
test "$(docker exec "$svc" printenv DB_PATH)" = /app/data/$db
test "$(docker exec "$svc" printenv FOOTPRINTS_CDN)" = 1
test "$(docker exec "$svc" printenv ENABLE_GM_ROUTES)" = 0
test "$(docker exec "$svc" printenv NODE_ENV)" = "$env"
test "$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.config_files"}}' "$svc")" = "$base,$prior"
ready
public "$prev"
if test "$env" = production; then
 test "$(docker inspect -f '{{.Image}}' "$stage")" = "$img"
 test "$(docker exec "$stage" readlink "$store/active")" = "$rev.json"
 python3 - "$rev" "$img" <<'PY'
import json,sys
r=json.load(open('staging-accepted.json'))
assert r['revision']==sys.argv[1]==r['publicEndpoint']['revision']==r['fundedIsolatedWallet']['revision'] and r['image']==sys.argv[2]
assert r['publicEndpoint']['cdnVerified']==61 and r['fundedIsolatedWallet']['paid']==140 and r['fundedIsolatedWallet']['stars']==30 and r['fundedIsolatedWallet']['reentry'] and r['fundedClient']['reentry'] and r['publicClient']['frozenLoads']>0
PY
 docker image tag "$img" "$tag"
fi
test "$(docker image inspect -f '{{.Id}}' "$tag")" = "$img"
mkdir -m700 "$backup"
cp -p "$base" "$prior" "$app/server/$envfile" "$app/$env-current-release.json" "$backup/"
cp -p "$app/$env-current-release.json" "$backup/previous-pointer.json"
docker exec "$svc" cat "$store/active" > "$backup/$prev.json"
cmp "$backup/$prev.json" candidate/previous-cities.json
identity > "$ev/$env-unchanged.txt"
envhash > "$ev/$env-envhash"
vol=$(docker inspect -f '{{(index .Mounts 0).Source}}' "$svc")
test -f "$vol/$db"
sed "s|image: $oldtag|image: $tag|" "$prior" > "$new"
test "$(newcompose config --images)" = "$tag"
oldcompose config --format json | sameconfig > "$ev/$env-before-config.sha256"
newcompose config --format json | sameconfig | cmp - "$ev/$env-before-config.sha256"
test "$(revision)" = "$prev.json"
test "$(docker inspect -f '{{.Id}}' "$svc")" = "$initial"
test "$(df -B1 . | tail -1 | awk '{print $4}')" -gt 900000000
echo "Preflight passed for $env"
start=$(date +%s.%N)
trap rollback ERR
oldcompose stop -t 5 "$service"
cp -p "$vol/$db" "$backup/before.sqlite"
chmod 600 "$backup/before.sqlite"
newcompose up -d --no-deps --no-build "$service"
ready
end=$(date +%s.%N)
awk -v t="$start" -v u="$end" 'BEGIN{print u-t}' > "$ev/$env-switch-seconds"
test "$(docker inspect -f '{{.Image}}' "$svc")" = "$img"
test "$(docker inspect -f '{{(index .Mounts 0).Source}}' "$svc")" = "$vol"
envhash | cmp - "$ev/$env-envhash"
identity | cmp - "$ev/$env-unchanged.txt"
docker exec -i "$svc" sh -c 'cd /app; sha256sum -c -' < candidate/runtime.sha256 > "$ev/$env-runtime.txt"
test "$(revision)" = "$prev.json"
public "$prev"
for route in profile reset footprints/cities/chengdu/reset; do
 test "$(curl -sS -X POST -o /dev/null -w '%{http_code}' --max-time 8 "$url/debug/$route")" = 404
done
cp "$vol/$db" "$backup/after.sqlite"
python3 ops/audit.py "$backup/after.sqlite" "$backup/before.sqlite" > "$ev/$env-audit.json"
sha256sum "$backup/before.sqlite" > "$ev/$env-db.sha256"
docker cp candidate/cities.json "$svc:/tmp/$rel.json"
test "$(revision)" = "$prev.json"
docker exec "$svc" node /app/src/footprints-release.js activate "/tmp/$rel.json" "$rev"
test "$(revision)" = "$rev.json"
docker exec "$svc" cat "$store/active" | cmp - candidate/cities.json
ready
public "$rev"
identity | cmp - "$ev/$env-unchanged.txt"
docker inspect -f '{{.Id}} {{.Image}} {{.Config.Image}}' "$svc" > "$ev/$env-after.txt"
trap - ERR
echo "Verified $env $rev, switch seconds $(cat "$ev/$env-switch-seconds")"
