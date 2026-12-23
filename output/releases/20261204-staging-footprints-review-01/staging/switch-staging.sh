#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")"
release=20261204-staging-footprints-review-01
old=20261203-staging-kunming-review-02
app=/opt/tcjstory/apps/cocos-zyx
backup="/opt/tcjstory/backups/cocos-zyx-staging-$release"
db=/app/data/game-staging.sqlite
base="$app/server/docker-compose.staging.yml"
prev="$app/releases/$old/staging-image.override.yml"
next="$PWD/staging-image.override.yml"
img="cocos-zyx-staging:$release"
svc=cocos_zyx_api_staging
staging=tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1
prod=tcjstory-cocos-zyx-cocos_zyx_api-1
gateway=tcjstory-dawn-gateway-1
exec 9>"$app/.staging-release.lock"
flock -n 9
test "$(docker image inspect -f '{{.Id}}' "$img")" = "$(cat image-id.txt)"
test "$(docker exec "$staging" printenv DB_PATH)" = "$db"
volume=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/app/data"}}{{.Name}}{{end}}{{end}}' "$staging")
test "$volume" = tcjstory-cocos-zyx-staging_cocos_zyx_staging_data
docker inspect -f '{{.Name}} {{.Id}} {{.Image}}' "$staging" "$prod" "$gateway" | diff -u before-runtime.txt -
sha256sum -c backup-baseline.sha256 > /dev/null
printf '%s  %s\n' 5f9ac9b45a789643b69782b1e02b236c9515066040d54811e034907b2db0aaa2 "$base" | sha256sum -c -
test "$(docker compose -f "$base" -f "$next" config --services)" = "$svc"
grep -Eq '^(# pass |ℹ pass )105$' image-tests.log
grep -Eq '^(# fail |ℹ fail )0$' image-tests.log
test ! -e "$backup/before.sqlite"
rollback() {
  echo 'Returning to previously verified Staging image while preserving its database.' >&2
  docker compose -f "$base" -f "$prev" up -d --no-deps --no-build "$svc" || true
}
trap rollback ERR
date -u +%FT%TZ > switch-started-at.txt
docker compose -f "$base" -f "$prev" stop "$svc"
docker cp "$staging:$db" "$backup/before.sqlite"
chmod 600 "$backup/before.sqlite"
sha256sum "$backup/before.sqlite" > backup-database.sha256
python3 audit-sqlite.py "$backup/before.sqlite" > backup-database-integrity.json
docker compose -f "$base" -f "$next" up -d --no-deps --no-build "$svc"
test "$(docker inspect -f '{{.Image}}' "$staging")" = "$(cat image-id.txt)"
for attempt in {1..25}; do
  if curl -fsS --max-time 3 https://staging-api.tcjstory.cn/v1/cocos-zyx/health > staging-health.json && grep -q '"apiVersion":43' staging-health.json; then break; fi
  sleep 1
done
python3 - <<'PY'
import json
d=json.load(open('staging-health.json'))['data']
assert d['ok'] and d['apiVersion']==43 and d['schemaVersion']==17 and {'footprints-v4','top-space-rise-v34'}<=set(d['capabilities'])
PY
docker cp "$staging:$db" "$backup/after.sqlite"
chmod 600 "$backup/after.sqlite"
docker run --rm --network none -v "$backup:/audit:ro" --entrypoint node "$img" src/databaseAudit.js /audit/before.sqlite /audit/after.sqlite > db-audit.json
python3 verify-tables.py "$backup/before.sqlite" "$backup/after.sqlite" > table-audit.json
test "$(docker exec "$staging" printenv FOOTPRINTS_CONTENT_DIR)" = /app/data/footprints-content
date -u +%FT%TZ > switched-at.txt
test "$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/app/data"}}{{.Name}}{{end}}{{end}}' "$staging")" = "$volume"
test "$(docker exec "$staging" printenv NODE_ENV)" = staging
test "$(docker exec "$staging" printenv DB_PATH)" = "$db"
test "$(docker exec "$staging" printenv ENABLE_GM_ROUTES)" = 0
test "$(docker exec "$staging" printenv FOOTPRINTS_CDN)" = 1
docker exec -i "$staging" sh -c 'cd /app && sha256sum -c -' < expected-runtime.sha256 > actual-runtime-verified.txt
docker exec "$staging" sh -c 'cd /app && find src -type f' | LC_ALL=C sort | diff -u expected-source-files.txt -
docker inspect -f '{{.Name}} {{.Id}} {{.Image}}' "$staging" "$prod" "$gateway" > after-runtime.txt
diff -u <(tail -n2 before-runtime.txt) <(tail -n2 after-runtime.txt)
curl -fsS --max-time 10 https://api.tcjstory.cn/v1/cocos-zyx/health > production-health.json
curl -fsS --max-time 10 https://api.tcjstory.cn/health > dawn-health.json
python3 - <<'PY'
import json
assert json.load(open('production-health.json'))['data']['apiVersion']==41
assert json.load(open('dawn-health.json'))['ok']
PY
trap - ERR
echo 'Staging switch verified.'
