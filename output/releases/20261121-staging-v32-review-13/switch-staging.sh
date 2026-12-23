#!/usr/bin/env bash
set -euo pipefail
umask 077

release=20261121-staging-v32-review-13
app=/opt/tcjstory/apps/cocos-zyx
candidate="$app/releases/$release"
backup="/opt/tcjstory/backups/cocos-zyx-staging-$release"
base="$app/server/docker-compose.staging.yml"
old_config="$app/releases/20261120-staging-v32-review-12/staging-image.override.yml"
new_config="$candidate/staging-image.override.yml"
service=cocos_zyx_api_staging
container=tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1
production=tcjstory-cocos-zyx-cocos_zyx_api-1
gateway=tcjstory-dawn-gateway-1
old_image=sha256:75a154bb94be66bc3d60d350cdd7988726d0d472c68b745d847eeebd35756c7d
old_container=aaccdd5fe8ed5ab2a205b5e10d8584c3b9c018298499fd6ace91fcbb08419162
production_container=720e36ecac4a8e645302defcb21d583f6a631ca9980ff908a152ca116fd6614e
production_image=sha256:deab3ff60eecf8e6841937f7acd259b7a46348e9151a2e517601df67669c4360
old_gateway=543926df457e8f554209645374d80ead5dc8eeb9dba72789dc7f946486545e32
image_ref="cocos-zyx-staging:$release"
rollback_ref="cocos-zyx-staging-rollback:$release"
profile_sha=1782f1091364269d3853e9cbf07a9679d8c3c7471c04eef61019ad420df5da68
health_url=https://staging-api.tcjstory.cn/v1/cocos-zyx/health
src=/tmp/cocos-zyx-elapsed

test "$(docker inspect -f '{{.Id}}' "$container")" = "$old_container"
test "$(docker inspect -f '{{.Image}}' "$container")" = "$old_image"
test "$(docker inspect -f '{{.Id}}' "$production")" = "$production_container"
test "$(docker inspect -f '{{.Image}}' "$production")" = "$production_image"
test "$(docker inspect -f '{{.Id}}' "$gateway")" = "$old_gateway"
test "$(docker exec "$container" printenv NODE_ENV)" = staging
test "$(docker exec "$container" printenv ENABLE_GM_ROUTES)" = 1
test "$(docker exec "$container" printenv DB_PATH)" = /app/data/game-staging.sqlite
test "$(docker exec "$container" printenv DIFFICULTY_PROFILE_V32_PATH)" = /app/review-config/difficulty-v32.json
test ! -e "$candidate"
test ! -e "$backup"
docker tag cocos-zyx-production:20261121-production-elapsed "$image_ref"
docker tag "$old_image" "$rollback_ref"

mkdir -p "$candidate/server/src"
cp "$src/economyConfig.js" "$src/roundProgress.js" "$src/index.js" "$candidate/server/src/"
cp "$src/expected.sha256" "$candidate/expected.sha256"
(cd "$candidate/server/src" && sha256sum -c "$candidate/expected.sha256")
cat > "$new_config" <<EOF
services:
  cocos_zyx_api_staging:
    image: $image_ref
    environment:
      NODE_ENV: staging
      ENABLE_GM_ROUTES: "1"
      DIFFICULTY_PROFILE_V32_PATH: /app/review-config/difficulty-v32.json
EOF

mkdir -m 700 "$backup"
docker inspect -f '{{.Name}} {{.Id}} {{.Image}}' "$container" "$production" "$gateway" > "$backup/before-runtime.txt"
cp "$old_config" "$backup/previous.override.yml"

rollback() {
  echo "Staging switch failed. Restoring the previous image without touching the database." >&2
  docker compose -f "$base" -f "$old_config" up -d --no-deps --no-build "$service" || true
}
trap rollback ERR

echo "Switching staging"
started=$(date +%s.%N)
docker compose -f "$base" -f "$old_config" stop "$service"
docker cp "$container:/app/data/game-staging.sqlite" "$backup/before.sqlite"
chmod 600 "$backup/before.sqlite"
docker compose -f "$base" -f "$new_config" up -d --no-deps --no-build "$service"
for attempt in $(seq 1 30); do
  if curl -fsS --max-time 3 "$health_url" > "$backup/health.json" &&
     grep -q '"apiVersion":37' "$backup/health.json" &&
     grep -q '"schemaVersion":13' "$backup/health.json"; then
    break
  fi
  sleep 1
done
grep -q '"apiVersion":37' "$backup/health.json"
grep -q '"schemaVersion":13' "$backup/health.json"
ended=$(date +%s.%N)
python3 -c 'import sys; print(round(float(sys.argv[2]) - float(sys.argv[1]), 2))' "$started" "$ended" | tee "$backup/switch-seconds.txt"
test "$(docker exec "$container" printenv NODE_ENV)" = staging
test "$(docker exec "$container" printenv ENABLE_GM_ROUTES)" = 1
test "$(docker exec "$container" printenv DB_PATH)" = /app/data/game-staging.sqlite
test "$(docker exec "$container" printenv DIFFICULTY_PROFILE_V32_PATH)" = /app/review-config/difficulty-v32.json
test "$(docker exec "$container" sha256sum /app/review-config/difficulty-v32.json | awk '{print $1}')" = "$profile_sha"
docker exec "$container" sh -c 'cd /app/src && sha256sum economyConfig.js roundProgress.js index.js' > "$backup/runtime.sha256"
diff -u "$src/expected.sha256" "$backup/runtime.sha256"
test "$(docker inspect -f '{{.Id}}' "$production")" = "$production_container"
test "$(docker inspect -f '{{.Id}}' "$gateway")" = "$old_gateway"
curl -fsS --max-time 8 https://api.tcjstory.cn/v1/cocos-zyx/health > "$backup/production-health.json"
grep -q '"apiVersion":37' "$backup/production-health.json"
curl -fsS --max-time 8 https://api.tcjstory.cn/health > "$backup/dawn-health.json"
grep -q '"ok":true' "$backup/dawn-health.json"
docker inspect -f '{{.Name}} {{.Id}} {{.Image}}' "$container" "$production" "$gateway" > "$backup/after-runtime.txt"
trap - ERR
echo "STAGING_ELAPSED_OK $(cat "$backup/switch-seconds.txt")"
