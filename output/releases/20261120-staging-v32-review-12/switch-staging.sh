#!/usr/bin/env bash
set -euo pipefail
umask 077

app=/opt/tcjstory/apps/cocos-zyx
release=20261120-staging-v32-review-12
previous=20261120-staging-v22-review-01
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

cd "$candidate"
grep -Eq '^(# fail |ℹ fail )0$' image-tests.log
test "$(docker image inspect "$image" -f '{{.Id}}')" = "$(cat image-id.txt)"
test "$(docker image inspect "$rollback_image" -f '{{.Id}}')" = sha256:9223af9c7e602bc789e15c305c4325f935dff6590f02d0e0909b7a35275a1efb
docker inspect -f '{{.Name}} {{.Id}} {{.Image}}' "$container" "$production" "$gateway" | diff -u before-runtime.txt -
test "$(docker exec "$container" printenv DB_PATH)" = "$db"
test "$(docker exec "$container" printenv NODE_ENV)" = staging
test "$(docker exec "$container" printenv ENABLE_GM_ROUTES)" = 1
docker exec "$container" sh -c 'test -z "${DIFFICULTY_PROFILE_PATH:-}" && test ! -f "${DB_PATH}.difficulty.json"'
mount_before=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/app/data"}}{{.Name}}{{end}}{{end}}' "$container")
test "$mount_before" = tcjstory-cocos-zyx-staging_cocos_zyx_staging_data
printf '%s  %s\n' 5f9ac9b45a789643b69782b1e02b236c9515066040d54811e034907b2db0aaa2 "$base" | sha256sum -c -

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
EOF
test "$(docker compose -f "$base" -f "$new_override" config --services)" = "$service"
mkdir "$backup"
cp before-runtime.txt "$backup/"
cp "$old_override" "$backup/previous.override.yml"
cp "$base" "$backup/docker-compose.staging.yml"
cp "$app/staging-current-release.json" "$backup/previous-pointer.json"
install -m 600 "$app/server/.env.staging" "$backup/.env.staging"
docker save "$rollback_image" | gzip -1 > "$backup/previous-image.tar.gz"
gzip -t "$backup/previous-image.tar.gz"

audit() {
  docker run --rm --network none -v "$backup:/audit:ro" -v "$candidate/audit-staging-migration.cjs:/audit-check.cjs:ro" \
    --entrypoint node "$image" /audit-check.cjs "$@"
}
docker cp "$container:$db" "$backup/rehearsal.sqlite"
chmod 600 "$backup/rehearsal.sqlite"
audit /audit/rehearsal.sqlite | tee "$backup/migration-rehearsal.json"

rollback() {
  echo 'Staging switch verification failed. Restoring the previous staging image.' >&2
  docker compose -f "$base" -f "$old_override" up -d --no-deps --no-build "$service" || true
}
trap rollback ERR
switch_started=$(date +%s.%N)
docker compose -f "$base" -f "$old_override" stop "$service"
docker cp "$container:$db" "$backup/before.sqlite"
chmod 600 "$backup/before.sqlite"
sha256sum "$backup/before.sqlite" > "$backup/before.sqlite.sha256"
docker compose -f "$base" -f "$new_override" up -d --no-deps --no-build "$service"
for attempt in {1..18}; do
  if curl -fsS --max-time 3 "$staging_url" > "$backup/health.json" && grep -q '"apiVersion":37' "$backup/health.json"; then break; fi
  sleep 1
done
grep -q '"apiVersion":37' "$backup/health.json"
grep -q '"schemaVersion":13' "$backup/health.json"
grep -q 'peak-row-width-v32' "$backup/health.json"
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
docker exec "$container" sh -c 'cd /app && sha256sum package.json package-lock.json src/*.js' | tee "$backup/actual-runtime.sha256"
diff -u expected-runtime.sha256 "$backup/actual-runtime.sha256"
test "$(docker exec "$container" printenv DIFFICULTY_PROFILE_V32_PATH)" = /app/review-config/difficulty-v32.json
runtime_profile_hash=$(docker exec "$container" sha256sum /app/review-config/difficulty-v32.json | awk '{print $1}')
test "$runtime_profile_hash" = "$(cat profile.sha256)"
printf '%s
' "$runtime_profile_hash" > "$backup/actual-profile.sha256"
docker inspect -f '{{.Name}} {{.Id}} {{.Image}}' "$container" "$production" "$gateway" | tee "$backup/after-runtime.txt"
diff -u <(tail -n 2 before-runtime.txt) <(tail -n 2 "$backup/after-runtime.txt")
curl -fsS --max-time 8 https://api.tcjstory.cn/v1/cocos-zyx/health > "$backup/production-health.json"
grep -q '"apiVersion":26' "$backup/production-health.json"
curl -fsS --max-time 8 https://api.tcjstory.cn/health > "$backup/dawn-health.json"
grep -q '"ok":true' "$backup/dawn-health.json"
trap - ERR
echo "Staging verified. Backup: $backup"
