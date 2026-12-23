#!/usr/bin/env bash
set -eEuo pipefail
umask 077

app=/opt/tcjstory/apps/cocos-zyx
release=20261124-production-api39-v34
approved=20261124-staging-v34-review-01
previous=20261121-production-api38-v33-clear-rounds
release_dir="$app/releases/$release"
approved_dir="$app/releases/$approved"
backup="/opt/tcjstory/backups/cocos-zyx-production-$release"
base="$app/server/docker-compose.yml"
old_override="$app/releases/$previous/production-image.override.yml"
new_override="$release_dir/production-image.override.yml"
old_tag="cocos-zyx-production:$previous"
staging_tag="cocos-zyx-staging:$approved"
new_tag="cocos-zyx-production:$release"
old_image=sha256:5730ed6afb2545f657911c3a906270ddffc7df7ab64ab8e004222d87bf96e5a3
approved_image=sha256:ea5e6f853e9a326c0057e8b588d4594dea431c2049723ee96b703b056e79f848
service=cocos_zyx_api
production=tcjstory-cocos-zyx-cocos_zyx_api-1
staging=tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1
gateway=tcjstory-dawn-gateway-1
db=/app/data/game.sqlite
volume=tcjstory-cocos-zyx_cocos_zyx_data
production_url=https://api.tcjstory.cn/v1/cocos-zyx

exec 9>"$app/.production-release.lock"
flock -n 9
test ! -e "$backup/before.sqlite"
test "$(docker inspect -f '{{.Id}}' "$production")" = 0e82549153653f7364d0011f2c36b839d1a6f64492f0db01e9e1d32a0ee9c893
test "$(docker inspect -f '{{.Id}}' "$staging")" = 3ad5f5b7042fba9ee051eef758f4c96474c5460dbec28c4a99e870d2370350b9
test "$(docker inspect -f '{{.Id}}' "$gateway")" = 543926df457e8f554209645374d80ead5dc8eeb9dba72789dc7f946486545e32
test "$(docker inspect -f '{{.Image}}' "$production")" = "$old_image"
test "$(docker inspect -f '{{.Image}}' "$staging")" = "$approved_image"
test "$(docker image inspect -f '{{.Id}}' "$old_tag")" = "$old_image"
test "$(docker image inspect -f '{{.Id}}' "$staging_tag")" = "$approved_image"
printf '%s  %s\n' cc6874ebf5e6fb500ed4a6f13291fdbc95dab08aa922e1e63a07d4f3d017e396 "$base" | sha256sum -c -

python3 - "$backup" <<'PY'
import json, pathlib, sys
backup = pathlib.Path(sys.argv[1])
migration = json.loads((backup / 'rehearsal-migration.json').read_text())
smoke = json.loads((backup / 'rehearsal-smoke.json').read_text())
assert migration['preserved'] and migration['integrity'] == 'ok'
assert smoke['passed'] and smoke['versions'] == [5, 15, 22, 31, 32, 33, 34]
assert smoke['checkpointResumeAndSettlement'] and smoke['rankingsVerified']
PY

check_production_config() {
  test "$(docker exec "$production" printenv NODE_ENV)" = production
  test "$(docker exec "$production" printenv ENABLE_GM_ROUTES)" = 0
  test "$(docker exec "$production" printenv DB_PATH)" = "$db"
  test "$(docker exec "$production" printenv DIFFICULTY_PROFILE_V32_PATH)" = /app/review-config/difficulty-v32.json
  test "$(docker exec "$production" printenv DIFFICULTY_PROFILE_V33_PATH)" = /app/review-config/difficulty-v33.json
  test "$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/app/data"}}{{.Name}}{{end}}{{end}}' "$production")" = "$volume"
}
check_production_config
docker inspect -f '{{.Name}} {{.Id}} {{.Image}}' "$production" "$staging" "$gateway" > "$backup/before-runtime.txt"
docker exec "$production" sh -c 'cd /app && sha256sum package.json package-lock.json src/*.js' > "$backup/previous-runtime.sha256"
diff -u "$app/releases/$previous/expected-runtime.sha256" "$backup/previous-runtime.sha256"
docker exec "$staging" sh -c 'cd /app && sha256sum package.json package-lock.json src/*.js' | diff -u "$approved_dir/expected-runtime.sha256" -
cp "$old_override" "$backup/previous.override.yml"
cp "$base" "$backup/docker-compose.yml"
install -m 600 "$app/server/.env" "$backup/.env"
if test -f "$app/production-current-release.json"; then cp "$app/production-current-release.json" "$backup/previous-pointer.json"; fi
docker image tag "$approved_image" "$new_tag"
cat > "$new_override" <<EOF
services:
  cocos_zyx_api:
    image: $new_tag
    environment:
      NODE_ENV: production
      ENABLE_GM_ROUTES: "0"
      DIFFICULTY_PROFILE_V32_PATH: /app/review-config/difficulty-v32.json
      DIFFICULTY_PROFILE_V33_PATH: /app/review-config/difficulty-v33.json
EOF
test "$(docker compose -f "$base" -f "$new_override" config --services)" = "$service"
test "$(docker compose -f "$base" -f "$new_override" config --images)" = "$new_tag"

rollback() {
  local status=$?
  trap - ERR
  echo 'Production validation failed. Restoring the previous image and retaining the current database.' >&2
  if docker compose -f "$base" -f "$old_override" up -d --no-deps --no-build "$service"; then
    for attempt in {1..15}; do
      if curl -fsS --max-time 2 "$production_url/health" > "$backup/rollback-health.json" && grep -q '"apiVersion":38' "$backup/rollback-health.json"; then
        printf '%s\n' 'Previous Production API38 restored.' >&2
        exit "$status"
      fi
      sleep 1
    done
  fi
  printf '%s\n' 'Rollback did not verify. Inspect Production immediately.' >&2
  exit "$status"
}

trap rollback ERR
switch_started=$(date +%s.%N)
docker compose -f "$base" -f "$old_override" stop "$service"
docker cp "$production:$db" "$backup/before.sqlite"
chmod 600 "$backup/before.sqlite"
sha256sum "$backup/before.sqlite" > "$backup/before.sqlite.sha256"
docker compose -f "$base" -f "$new_override" up -d --no-deps --no-build "$service"
for attempt in {1..18}; do
  if curl -fsS --max-time 2 "$production_url/health" > "$backup/health.json" && grep -q '"apiVersion":39' "$backup/health.json"; then break; fi
  sleep 1
done
grep -q '"apiVersion":39' "$backup/health.json"
grep -q '"schemaVersion":13' "$backup/health.json"
grep -q 'top-space-rise-v34' "$backup/health.json"
switch_ended=$(date +%s.%N)
python3 -c 'import sys; print(round(float(sys.argv[2])-float(sys.argv[1]),2))' "$switch_started" "$switch_ended" > "$backup/switch-seconds.txt"
docker cp "$production:$db" "$backup/after.sqlite"
chmod 600 "$backup/after.sqlite"
docker run --rm --network none -v "$backup:/audit:ro" -v "$approved_dir/audit-staging-migration.cjs:/audit-check.cjs:ro" \
  --entrypoint node "$new_tag" /audit-check.cjs /audit/before.sqlite /audit/after.sqlite > "$backup/db-audit.json"
test "$(docker inspect -f '{{.Image}}' "$production")" = "$approved_image"
check_production_config
cmp -s "$app/server/.env" "$backup/.env"
docker exec "$production" sh -c 'cd /app && sha256sum package.json package-lock.json src/*.js' > "$backup/actual-runtime.sha256"
diff -u "$approved_dir/expected-runtime.sha256" "$backup/actual-runtime.sha256"
for version in 32 33; do
  test "$(docker exec "$production" sha256sum "/app/review-config/difficulty-v$version.json" | awk '{print $1}')" = "$(cat "$approved_dir/profile-v$version.sha256")"
done
test "$(curl -sS -o "$backup/auth.json" -w '%{http_code}' --max-time 8 "$production_url/games/active")" = 401
for route in profile reset; do
  test "$(curl -sS -X POST -o "$backup/gm-$route.json" -w '%{http_code}' --max-time 8 "$production_url/debug/$route")" = 404
  grep -q ENDPOINT_NOT_FOUND "$backup/gm-$route.json"
done
docker inspect -f '{{.Name}} {{.Id}} {{.Image}}' "$production" "$staging" "$gateway" > "$backup/after-runtime.txt"
diff -u <(tail -n 2 "$backup/before-runtime.txt") <(tail -n 2 "$backup/after-runtime.txt")
curl -fsS --max-time 8 https://staging-api.tcjstory.cn/v1/cocos-zyx/health > "$backup/staging-health.json"
grep -q '"apiVersion":39' "$backup/staging-health.json"
curl -fsS --max-time 8 https://api.tcjstory.cn/health > "$backup/dawn-health.json"
grep -q '"ok":true' "$backup/dawn-health.json"
date -u +%Y-%m-%dT%H:%M:%SZ > "$backup/released-at.txt"
trap - ERR
printf 'Production API39/V34 verified. Backup: %s\n' "$backup"
cat "$backup/switch-seconds.txt"
