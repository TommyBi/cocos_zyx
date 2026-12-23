#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")"
app=/opt/tcjstory/apps/cocos-zyx
release=20261129-staging-footprints-review-01
previous=20261124-staging-v34-review-01
backup="/opt/tcjstory/backups/cocos-zyx-staging-$release"
image="cocos-zyx-staging:$release"
base="$app/server/docker-compose.staging.yml"
old_override="$app/releases/$previous/staging-image.override.yml"
new_override="$PWD/staging-image.override.yml"
service=cocos_zyx_api_staging
staging=tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1
prod=tcjstory-cocos-zyx-cocos_zyx_api-1
gateway=tcjstory-dawn-gateway-1
db=/app/data/game-staging.sqlite
before_mount=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/app/data"}}{{.Name}}{{end}}{{end}}' "$staging")
test "$before_mount" = tcjstory-cocos-zyx-staging_cocos_zyx_staging_data
test "$(docker exec "$staging" printenv DB_PATH)" = "$db"
grep -Eq '^(# fail |ℹ fail )0$' image-tests.log
grep -Eq '^(# pass |ℹ pass )93$' image-tests.log
test "$(docker image inspect -f '{{.Id}}' "$image")" = "$(cat image-id.txt)"
docker inspect -f '{{.Name}} {{.Id}} {{.Image}}' "$staging" "$prod" "$gateway" | diff -u before-runtime.txt -
printf '%s  %s\n' 5f9ac9b45a789643b69782b1e02b236c9515066040d54811e034907b2db0aaa2 "$base" | sha256sum -c -
test "$(docker compose -f "$base" -f "$new_override" config --services)" = "$service"
mkdir "$backup"
cp before-runtime.txt "$backup/"
cp "$old_override" "$backup/previous.override.yml"
cp "$base" "$backup/docker-compose.staging.yml"
install -m 600 "$app/server/.env.staging" "$backup/.env.staging"
if [ -f "$app/staging-current-release.json" ]; then cp "$app/staging-current-release.json" "$backup/previous-pointer.json"; fi

audit() {
  docker run --rm --network none -v "$backup:/audit:ro" \
    -v "$PWD/audit-staging-migration.cjs:/audit-check.cjs:ro" \
    --entrypoint node "$image" /audit-check.cjs "$@"
}
docker cp "$staging:$db" "$backup/rehearsal.sqlite"
audit /audit/rehearsal.sqlite | tee migration-rehearsal.json

rollback() {
  echo 'Staging 验证失败，恢复上一镜像，保留数据库。' >&2
  docker compose -f "$base" -f "$old_override" up -d --no-deps --no-build "$service" || true
}
trap rollback ERR
docker compose -f "$base" -f "$old_override" stop "$service"
docker cp "$staging:$db" "$backup/before.sqlite"
chmod 600 "$backup/"*.sqlite
sha256sum "$backup/before.sqlite" > backup-database.sha256
docker compose -f "$base" -f "$new_override" up -d --no-deps --no-build "$service"
for attempt in {1..24}; do
  if curl -fsS --max-time 3 https://staging-api.tcjstory.cn/v1/cocos-zyx/health > staging-health.json &&
    grep -q '"apiVersion":41' staging-health.json; then break; fi
  sleep 1
done
grep -q '"apiVersion":41' staging-health.json
grep -q '"schemaVersion":15' staging-health.json
grep -q '"footprints-v4"' staging-health.json
docker cp "$staging:$db" "$backup/after.sqlite"
chmod 600 "$backup/after.sqlite"
audit /audit/before.sqlite /audit/after.sqlite | tee db-audit.json
test "$(docker inspect -f '{{.Image}}' "$staging")" = "$(cat image-id.txt)"
test "$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/app/data"}}{{.Name}}{{end}}{{end}}' "$staging")" = "$before_mount"
test "$(docker exec "$staging" printenv DB_PATH)" = "$db"
test "$(docker exec "$staging" printenv NODE_ENV)" = staging
test "$(docker exec "$staging" printenv ENABLE_GM_ROUTES)" = 0
test "$(docker exec "$staging" printenv FOOTPRINTS_CDN)" = 1
docker exec -i "$staging" sh -c 'cd /app && sha256sum -c -' < expected-runtime.sha256 > actual-runtime-verified.txt
docker inspect -f '{{.Name}} {{.Id}} {{.Image}}' "$staging" "$prod" "$gateway" > after-runtime.txt
diff -u <(tail -n 2 before-runtime.txt) <(tail -n 2 after-runtime.txt)
curl -fsS --max-time 8 https://api.tcjstory.cn/v1/cocos-zyx/health > production-health.json
grep -q '"apiVersion":39' production-health.json
curl -fsS --max-time 8 https://api.tcjstory.cn/health > dawn-health.json
grep -q '"ok":true' dawn-health.json
trap - ERR
echo "Staging API41/schema15 verified. Backup: $backup"
