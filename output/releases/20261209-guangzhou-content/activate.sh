#!/usr/bin/env bash
set -euo pipefail
umask 077
release=20261209-guangzhou-content
app=/opt/tcjstory/apps/cocos-zyx
rev=819c1ca55a6269f21ea2fd6076b9cfa9927eade2ba9a25737dd28acbe295a52f
previous=94b235b92cc6b154cee8f8892212b3f9deb6450252b502cedde6ebb5c00614f3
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
  test -s staging-accepted.json
  test "$(docker exec "$stage" readlink /app/data/footprints-content/active)" = "$rev.json"
fi
echo "$rev  cities.json" | sha256sum -c -
test "$(docker inspect -f '{{.Image}}' "$svc")" = sha256:7b4b6549e1237addc6628db9067c662b7ff5fbe7389bda96fbfc3b244ab23492
test "$(docker exec "$svc" printenv FOOTPRINTS_CDN)" = 1
test "$(docker exec "$svc" readlink /app/data/footprints-content/active)" = "$previous.json"
backup="$app/releases/$release/backup-$1"
mkdir -p "$backup"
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
