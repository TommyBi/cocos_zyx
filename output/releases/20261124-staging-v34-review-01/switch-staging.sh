#!/usr/bin/env bash
set -euo pipefail
umask 077

app=/opt/tcjstory/apps/cocos-zyx
release=20261124-staging-v34-review-01
previous=20261121-staging-v33-review-14
candidate="$app/releases/$release"
backup="/opt/tcjstory/backups/cocos-zyx-staging-$release"
image="cocos-zyx-staging:$release"
rollback_image="cocos-zyx-staging:$previous"
base="$app/server/docker-compose.staging.yml"
old_override="$app/releases/$previous/staging-image.override.yml"
new_override="$candidate/staging-image.override.yml"
service=cocos_zyx_api_staging
container=tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1
production=tcjstory-cocos-zyx-cocos_zyx_api-1
gateway=tcjstory-dawn-gateway-1
staging_url=https://staging-api.tcjstory.cn/v1/cocos-zyx/health
db=/app/data/game-staging.sqlite
old_container=8b3c6424a4c5d58229a8db330c3a7e0ca193cbe76fa4c4c5bb706790f580bb11
old_image=sha256:5730ed6afb2545f657911c3a906270ddffc7df7ab64ab8e004222d87bf96e5a3
production_container=0e82549153653f7364d0011f2c36b839d1a6f64492f0db01e9e1d32a0ee9c893
production_image=sha256:5730ed6afb2545f657911c3a906270ddffc7df7ab64ab8e004222d87bf96e5a3
gateway_container=543926df457e8f554209645374d80ead5dc8eeb9dba72789dc7f946486545e32

cd "$candidate"
grep -Eq '^(# fail |ℹ fail )0$' image-tests.log
test "$(docker image inspect "$image" -f '{{.Id}}')" = "$(cat image-id.txt)"
test "$(docker image inspect "$rollback_image" -f '{{.Id}}')" = "$old_image"
test "$(docker inspect -f '{{.Id}}' "$container")" = "$old_container"
test "$(docker inspect -f '{{.Image}}' "$container")" = "$old_image"
test "$(docker inspect -f '{{.Id}}' "$production")" = "$production_container"
test "$(docker inspect -f '{{.Image}}' "$production")" = "$production_image"
test "$(docker inspect -f '{{.Id}}' "$gateway")" = "$gateway_container"
test "$(docker exec "$container" printenv DB_PATH)" = "$db"
test "$(docker exec "$container" printenv NODE_ENV)" = staging
test "$(docker exec "$container" printenv ENABLE_GM_ROUTES)" = 1
test "$(docker exec "$container" printenv DIFFICULTY_PROFILE_V32_PATH)" = /app/review-config/difficulty-v32.json
test "$(docker exec "$container" printenv DIFFICULTY_PROFILE_V33_PATH)" = /app/review-config/difficulty-v33.json
mount_before=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/app/data"}}{{.Name}}{{end}}{{end}}' "$container")
test "$mount_before" = tcjstory-cocos-zyx-staging_cocos_zyx_staging_data
printf '%s  %s\n' 5f9ac9b45a789643b69782b1e02b236c9515066040d54811e034907b2db0aaa2 "$base" | sha256sum -c -

test ! -e "$new_override"
cat > "$new_override" <<EOF
services:
  cocos_zyx_api_staging:
    image: $image
    build:
      context: $candidate/source
      dockerfile: ../Dockerfile.release
    environment:
      NODE_ENV: staging
      ENABLE_GM_ROUTES: "1"
      DIFFICULTY_PROFILE_V32_PATH: /app/review-config/difficulty-v32.json
      DIFFICULTY_PROFILE_V33_PATH: /app/review-config/difficulty-v33.json
EOF
test "$(docker compose -f "$base" -f "$new_override" config --services)" = "$service"
mkdir "$backup"
cp before-runtime.txt "$backup/"
cp "$old_override" "$backup/previous.override.yml"
cp "$base" "$backup/docker-compose.staging.yml"
if test -f "$app/staging-current-release.json"; then cp "$app/staging-current-release.json" "$backup/previous-pointer.json"; fi
install -m 600 "$app/server/.env.staging" "$backup/.env.staging"

audit() {
  docker run --rm --network none -v "$backup:/audit:ro" -v "$candidate/audit-staging-migration.cjs:/audit-check.cjs:ro" \
    --entrypoint node "$image" /audit-check.cjs "$@"
}
docker cp "$container:$db" "$backup/rehearsal.sqlite"
chmod 600 "$backup/rehearsal.sqlite"
audit /audit/rehearsal.sqlite | tee "$backup/migration-rehearsal.json"

rollback() {
  echo 'Staging switch verification failed. Restoring the previous staging image without replacing the database.' >&2
  docker compose -f "$base" -f "$old_override" up -d --no-deps --no-build "$service" || true
}
trap rollback ERR
switch_started=$(date +%s.%N)
docker compose -f "$base" -f "$old_override" stop "$service"
docker cp "$container:$db" "$backup/before.sqlite"
chmod 600 "$backup/before.sqlite"
sha256sum "$backup/before.sqlite" > "$backup/before.sqlite.sha256"
docker compose -f "$base" -f "$new_override" up -d --no-deps --no-build "$service"
for attempt in {1..24}; do
  if curl -fsS --max-time 3 "$staging_url" > "$backup/health.json" && grep -q '"apiVersion":39' "$backup/health.json"; then break; fi
  sleep 1
done
grep -q '"apiVersion":39' "$backup/health.json"
grep -q '"schemaVersion":13' "$backup/health.json"
grep -q 'top-space-rise-v34' "$backup/health.json"
switch_ended=$(date +%s.%N)
python3 -c 'import sys; print(round(float(sys.argv[2])-float(sys.argv[1]),2))' "$switch_started" "$switch_ended" > "$backup/switch-seconds.txt"
docker cp "$container:$db" "$backup/after.sqlite"
chmod 600 "$backup/after.sqlite"
audit /audit/before.sqlite /audit/after.sqlite | tee "$backup/db-audit.json"
test "$(docker inspect -f '{{.Image}}' "$container")" = "$(cat image-id.txt)"
test "$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/app/data"}}{{.Name}}{{end}}{{end}}' "$container")" = "$mount_before"
test "$(docker exec "$container" printenv NODE_ENV)" = staging
test "$(docker exec "$container" printenv ENABLE_GM_ROUTES)" = 1
test "$(docker exec "$container" printenv DB_PATH)" = "$db"
test "$(docker exec "$container" printenv DIFFICULTY_PROFILE_V32_PATH)" = /app/review-config/difficulty-v32.json
test "$(docker exec "$container" printenv DIFFICULTY_PROFILE_V33_PATH)" = /app/review-config/difficulty-v33.json
docker exec "$container" sh -c 'cd /app && sha256sum package.json package-lock.json src/*.js' | tee "$backup/actual-runtime.sha256"
diff -u expected-runtime.sha256 "$backup/actual-runtime.sha256"
test "$(docker exec "$container" sha256sum /app/review-config/difficulty-v32.json | awk '{print $1}')" = "$(cat profile-v32.sha256)"
test "$(docker exec "$container" sha256sum /app/review-config/difficulty-v33.json | awk '{print $1}')" = "$(cat profile-v33.sha256)"
test "$(docker inspect -f '{{.Id}}' "$production")" = "$production_container"
test "$(docker inspect -f '{{.Image}}' "$production")" = "$production_image"
test "$(docker inspect -f '{{.Id}}' "$gateway")" = "$gateway_container"
docker inspect -f '{{.Name}} {{.Id}} {{.Image}}' "$container" "$production" "$gateway" | tee "$backup/after-runtime.txt"
curl -fsS --max-time 8 https://api.tcjstory.cn/v1/cocos-zyx/health > "$backup/production-health.json"
grep -q '"apiVersion":38' "$backup/production-health.json"
curl -fsS --max-time 8 https://api.tcjstory.cn/health > "$backup/dawn-health.json"
grep -q '"ok":true' "$backup/dawn-health.json"
trap - ERR
echo "Staging V34 verified. Backup: $backup"
