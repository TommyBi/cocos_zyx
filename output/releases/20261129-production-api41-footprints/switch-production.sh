#!/usr/bin/env bash
set -eEuo pipefail
umask 077

app=/opt/tcjstory/apps/cocos-zyx
release=20261129-production-api41-footprints
approved=20261129-staging-footprints-review-01
previous=20261124-production-api39-v34
release_dir="$app/releases/$release"
approved_dir="$app/releases/$approved"
backup="/opt/tcjstory/backups/cocos-zyx-production-$release"
base="$app/server/docker-compose.yml"
old_override="$app/releases/$previous/production-image.override.yml"
new_override="$release_dir/production-image.override.yml"
old_tag="cocos-zyx-production:$previous"
staging_tag="cocos-zyx-staging:$approved"
new_tag="cocos-zyx-production:$release"
old_image=sha256:ea5e6f853e9a326c0057e8b588d4594dea431c2049723ee96b703b056e79f848
approved_image=sha256:a8baa3f0edc391538f48bd88894de33307467a2b2fe95c3a649f7ed6d5decae1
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
test "$(docker inspect -f '{{.Id}}' "$production")" = 199242d53128386e7691af6ef023297258b90269ddafb539e87ccef176e52007
test "$(docker inspect -f '{{.Id}}' "$staging")" = 8b4843a12a649e954f648b720263f0fada3704fb45693ff4cd0fd41691a181b4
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
assert migration['preserved'] and migration['integrity'] == 'ok' and migration['toSchema'] == 15
assert smoke['passed'] and smoke['versions'] == [5, 15, 22, 31, 32, 33, 34]
assert smoke['checkpointResumeAndSettlement'] and smoke['rankingsVerified']
assert smoke['paidUnlocks'] == 48 and smoke['paidBeans'] == 110 and smoke['duplicateChargedOnce']
assert smoke['footprints']['anonymousDenied'] and smoke['footprints']['gmDisabled']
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
diff -u "$app/releases/20261124-staging-v34-review-01/expected-runtime.sha256" "$backup/previous-runtime.sha256"
docker exec -i "$staging" sh -c 'cd /app && sha256sum -c -' < "$approved_dir/expected-runtime.sha256" > "$backup/staging-runtime-verified.txt"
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
      FOOTPRINTS_CDN: "1"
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
      if curl -fsS --max-time 2 "$production_url/health" > "$backup/rollback-health.json" && grep -q '"apiVersion":39' "$backup/rollback-health.json"; then
        printf '%s\n' 'Previous Production API39 restored.' >&2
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
  if curl -fsS --max-time 2 "$production_url/health" > "$backup/health.json" && grep -q '"apiVersion":41' "$backup/health.json"; then break; fi
  sleep 1
done
grep -q '"apiVersion":41' "$backup/health.json"
grep -q '"schemaVersion":15' "$backup/health.json"
grep -q 'top-space-rise-v34' "$backup/health.json"
grep -q 'footprints-v4' "$backup/health.json" 
switch_ended=$(date +%s.%N)
python3 -c 'import sys; print(round(float(sys.argv[2])-float(sys.argv[1]),2))' "$switch_started" "$switch_ended" > "$backup/switch-seconds.txt"
docker cp "$production:$db" "$backup/after.sqlite"
chmod 600 "$backup/after.sqlite"
docker run --rm --network none -v "$backup:/audit:ro" -v "$approved_dir/audit-staging-migration.cjs:/audit-check.cjs:ro" \
  --entrypoint node "$new_tag" /audit-check.cjs /audit/before.sqlite /audit/after.sqlite > "$backup/db-audit.json"
test "$(docker inspect -f '{{.Image}}' "$production")" = "$approved_image"
check_production_config
test "$(docker exec "$production" printenv FOOTPRINTS_CDN)" = 1
cmp -s "$app/server/.env" "$backup/.env"
docker exec -i "$production" sh -c 'cd /app && sha256sum -c -' < "$approved_dir/expected-runtime.sha256" > "$backup/actual-runtime-verified.txt"
for version in 32 33; do
  test "$(docker exec "$production" sha256sum "/app/review-config/difficulty-v$version.json" | awk '{print $1}')" = "$(docker exec "$staging" sha256sum "/app/review-config/difficulty-v$version.json" | awk '{print $1}')"
done
test "$(curl -sS -o "$backup/auth.json" -w '%{http_code}' --max-time 8 "$production_url/games/active")" = 401
test "$(curl -sS -o "$backup/footprints-auth.json" -w '%{http_code}' --max-time 8 "$production_url/footprints")" = 401
manifest="$approved_dir/source/server/src/footprints-art/v4/chongqing/manifest.json"
asset_file=$(python3 -c 'import sys,json; print(json.load(open(sys.argv[1]))["window"]["file"])' "$manifest")
curl -fsS --max-time 8 "$production_url/footprints/art/v4/chongqing/$asset_file" > "$backup/footprints-asset-readback.jpg"
asset_hash=$(python3 -c 'import sys,json; print(json.load(open(sys.argv[1]))["files"][sys.argv[2]]["sha256"])' "$manifest" "$asset_file")
printf '%s  %s\n' "$asset_hash" "$backup/footprints-asset-readback.jpg" | sha256sum -c - > "$backup/footprints-asset-verified.txt"
for route in profile reset; do
  test "$(curl -sS -X POST -o "$backup/gm-$route.json" -w '%{http_code}' --max-time 8 "$production_url/debug/$route")" = 404
  grep -q ENDPOINT_NOT_FOUND "$backup/gm-$route.json"
done
docker inspect -f '{{.Name}} {{.Id}} {{.Image}}' "$production" "$staging" "$gateway" > "$backup/after-runtime.txt"
diff -u <(tail -n 2 "$backup/before-runtime.txt") <(tail -n 2 "$backup/after-runtime.txt")
curl -fsS --max-time 8 https://staging-api.tcjstory.cn/v1/cocos-zyx/health > "$backup/staging-health.json"
grep -q '"apiVersion":41' "$backup/staging-health.json"
curl -fsS --max-time 8 https://api.tcjstory.cn/health > "$backup/dawn-health.json"
grep -q '"ok":true' "$backup/dawn-health.json"
date -u +%Y-%m-%dT%H:%M:%SZ > "$backup/released-at.txt"
trap - ERR
printf 'Production API41/V34/schema15 verified. Backup: %s\n' "$backup"
cat "$backup/switch-seconds.txt"
