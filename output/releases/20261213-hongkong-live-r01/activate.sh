#!/usr/bin/env bash
set -euo pipefail
umask 077
release=20261213-hongkong-live-r01
app=/opt/tcjstory/apps/cocos-zyx
rev=c31d9e4ac9efa7a47849f58a383abadbdb223b7fcad4d4fdcdcd2e96bb8087c2
previous=9d6c4b688586c75095daf2b2f0df8739db5a2f9fcf2ef4b84ed6acf90c8dac67
stage=tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1
prod=tcjstory-cocos-zyx-cocos_zyx_api-1
case "${1:-}" in
  staging) svc=$stage; host=staging-api.tcjstory.cn ;;
  production) svc=$prod; host=api.tcjstory.cn ;;
  *) exit 2 ;;
esac
cd "$app/releases/$release"
exec 9>"$app/.$1-release.lock"
flock -n 9
if [ "$1" = production ]; then
  sha256sum -c acceptance.sha256
  python3 -c 'import json,sys; a=json.load(open("staging-accepted.json")); assert a["revision"]==sys.argv[1] and a["publicEndpoint"]["cdnVerified"]==48 and a["fundedIsolatedWallet"]["paid"]==140 and a["fundedClient"]["reentry"] and a["publicClient"]["frozenLoads"]>0 and a["fundedClient"]["completionAndShare"]' "$rev"
  test "$(docker inspect -f '{{.Image}}' "$stage")" = sha256:b3038b9027190696dbf9e742439b39f359e2fa2d322e3b5e307fb41c2cbe13fb
  test "$(docker exec "$stage" readlink /app/data/footprints-content/active)" = "$rev.json"
fi
echo "$rev  cities.json" | sha256sum -c -
test "$(docker inspect -f '{{.Image}}' "$svc")" = sha256:b3038b9027190696dbf9e742439b39f359e2fa2d322e3b5e307fb41c2cbe13fb
test "$(docker exec "$svc" printenv FOOTPRINTS_CDN)" = 1
test "$(docker exec "$svc" readlink /app/data/footprints-content/active)" = "$previous.json"
backup="$app/releases/$release/backup-$1"
mkdir "$backup"
cp "$app/$1-current-release.json" "$backup/previous-release.json"
python3 -c 'import json,sys; a=json.load(open(sys.argv[1])); assert a["cityContentRevision"]==sys.argv[2] and a["image"]==sys.argv[3]' "$backup/previous-release.json" "$previous" "$(docker inspect -f '{{.Image}}' "$svc")"
docker exec "$svc" sha256sum /app/src/footprints-cities.js /app/src/footprints-release.js /app/src/footprints.js /app/package-lock.json > "$backup/runtime.sha256"
docker exec "$svc" cat "/app/data/footprints-content/$previous.json" | sha256sum | grep -F "$previous"
cmp previous-cities.json <(docker exec "$svc" cat /app/data/footprints-content/active)
sha256sum -c candidate.sha256
docker inspect -f '{{.Id}} {{.Image}} {{.State.StartedAt}}' "$svc" > "$backup/container.txt"
docker exec "$svc" cat /app/data/footprints-content/active > "$backup/$previous.json"
echo "$previous  $backup/$previous.json" | sha256sum -c -
docker cp cities.json "$svc:/tmp/$release.json"
docker exec "$svc" node /app/src/footprints-release.js activate "/tmp/$release.json" "$rev"
test "$(docker exec "$svc" readlink /app/data/footprints-content/active)" = "$rev.json"
docker exec "$svc" node /app/src/footprints-release.js status
curl -fsS --max-time 12 "https://$host/v1/cocos-zyx/health" | python3 -c 'import json,sys; v=json.load(sys.stdin)["data"]; assert v["apiVersion"]==43 and v["schemaVersion"]==17; print("HTTP API 43 / schema 17")'
code=$(curl -sS --max-time 12 -D "$1-headers" -o /dev/null -w '%{http_code}' "https://$host/v1/cocos-zyx/footprints")
test "$code" = 401
tr -d '\r' < "$1-headers" | awk -v rev="$rev" 'tolower($1)=="x-footprints-revision:" && $2==rev {ok=1} END{exit !ok}'
echo "HTTPS $1: active revision verified; anonymous request rejected."
