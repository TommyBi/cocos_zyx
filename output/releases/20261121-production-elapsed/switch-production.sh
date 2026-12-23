#!/usr/bin/env bash
set -euo pipefail
umask 077

release=20261121-production-elapsed
app=/opt/tcjstory/apps/cocos-zyx
src=/tmp/cocos-zyx-elapsed
candidate="$app/releases/$release"
backup="/opt/tcjstory/backups/cocos-zyx-production-$release"
base="$app/server/docker-compose.yml"
old_config="$app/releases/20261120-production-api37/production-image.override.yml"
new_config="$candidate/production-image.override.yml"
service=cocos_zyx_api
container=tcjstory-cocos-zyx-cocos_zyx_api-1
staging=tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1
gateway=tcjstory-dawn-gateway-1
old_image=sha256:75a154bb94be66bc3d60d350cdd7988726d0d472c68b745d847eeebd35756c7d
old_container=8f251e213da144c8e7f80d247c07d4f18ab0607fa87db882fb44d392828dd094
old_staging=aaccdd5fe8ed5ab2a205b5e10d8584c3b9c018298499fd6ace91fcbb08419162
old_gateway=543926df457e8f554209645374d80ead5dc8eeb9dba72789dc7f946486545e32
image_ref="cocos-zyx-production:$release"
rollback_ref="cocos-zyx-production-rollback:$release"
profile_sha=1782f1091364269d3853e9cbf07a9679d8c3c7471c04eef61019ad420df5da68
probe_src=/opt/tcjstory/backups/cocos-zyx-production-20261120-production-api26/smoke/probe-auth.json
health_url=https://api.tcjstory.cn/v1/cocos-zyx/health

test "$(docker inspect -f '{{.Id}}' "$container")" = "$old_container"
test "$(docker inspect -f '{{.Image}}' "$container")" = "$old_image"
test "$(docker inspect -f '{{.Id}}' "$staging")" = "$old_staging"
test "$(docker inspect -f '{{.Id}}' "$gateway")" = "$old_gateway"
test "$(docker exec "$container" printenv NODE_ENV)" = production
test "$(docker exec "$container" printenv ENABLE_GM_ROUTES)" = 0
test "$(docker exec "$container" printenv DB_PATH)" = /app/data/game.sqlite
test "$(docker exec "$container" printenv DIFFICULTY_PROFILE_V32_PATH)" = /app/review-config/difficulty-v32.json
test -z "$(docker exec "$container" sh -c 'printf %s "${DIFFICULTY_PROFILE_PATH:-}"')"
test -s "$old_config"
test -s "$probe_src"
test ! -e "$candidate"
test ! -e "$backup"
(cd "$src" && sha256sum -c expected.sha256)

echo "Building elapsed-skew image from the running production image"
docker build -t "$image_ref" -f "$src/Dockerfile" "$src"
docker tag "$old_image" "$rollback_ref"
test "$(docker image inspect "$rollback_ref" --format '{{.Id}}')" = "$old_image"

mkdir -p "$candidate"
cp "$src/economyConfig.js" "$src/roundProgress.js" "$src/index.js" "$src/Dockerfile" "$src/expected.sha256" "$candidate/"
cat > "$new_config" <<EOF
services:
  cocos_zyx_api:
    image: $image_ref
    environment:
      NODE_ENV: production
      ENABLE_GM_ROUTES: "0"
      DIFFICULTY_PROFILE_V32_PATH: /app/review-config/difficulty-v32.json
EOF
test "$(docker compose -f "$base" -f "$new_config" config --services)" = "$service"

mkdir -m 700 "$backup"
docker inspect -f '{{.Name}} {{.Id}} {{.Image}}' "$container" "$staging" "$gateway" > "$backup/before-runtime.txt"
cp "$old_config" "$backup/previous.override.yml"
install -m 600 "$probe_src" "$backup/probe-auth.json"

rollback() {
  echo "Production switch failed. Restoring the previous image without touching the database." >&2
  docker compose -f "$base" -f "$old_config" up -d --no-deps --no-build "$service" || true
}
trap rollback ERR

echo "Switching production"
started=$(date +%s.%N)
docker compose -f "$base" -f "$old_config" stop "$service"
docker cp "$container:/app/data/game.sqlite" "$backup/before.sqlite"
chmod 600 "$backup/before.sqlite"
docker compose -f "$base" -f "$new_config" up -d --no-deps --no-build "$service"
for attempt in $(seq 1 30); do
  if curl -fsS --max-time 3 "$health_url" > "$backup/health.json" &&
     grep -q '"apiVersion":37' "$backup/health.json" &&
     grep -q '"schemaVersion":13' "$backup/health.json" &&
     grep -q 'peak-row-width-v32' "$backup/health.json"; then
    break
  fi
  sleep 1
done
grep -q '"apiVersion":37' "$backup/health.json"
grep -q '"schemaVersion":13' "$backup/health.json"
ended=$(date +%s.%N)
python3 -c 'import sys; print(round(float(sys.argv[2]) - float(sys.argv[1]), 2))' "$started" "$ended" | tee "$backup/switch-seconds.txt"
test "$(docker exec "$container" printenv NODE_ENV)" = production
test "$(docker exec "$container" printenv ENABLE_GM_ROUTES)" = 0
test "$(docker exec "$container" printenv DB_PATH)" = /app/data/game.sqlite
test "$(docker exec "$container" printenv DIFFICULTY_PROFILE_V32_PATH)" = /app/review-config/difficulty-v32.json
test -z "$(docker exec "$container" sh -c 'printf %s "${DIFFICULTY_PROFILE_PATH:-}"')"
test "$(docker exec "$container" sha256sum /app/review-config/difficulty-v32.json | awk '{print $1}')" = "$profile_sha"
docker exec "$container" sh -c 'cd /app/src && sha256sum economyConfig.js roundProgress.js index.js' > "$backup/runtime.sha256"
diff -u "$src/expected.sha256" "$backup/runtime.sha256"
grep -q 'MAX_FUTURE_SKEW_MS' <(docker exec "$container" cat /app/src/roundProgress.js)
test "$(docker inspect -f '{{.Id}}' "$staging")" = "$old_staging"
test "$(docker inspect -f '{{.Id}}' "$gateway")" = "$old_gateway"
curl -fsS --max-time 8 https://api.tcjstory.cn/health > "$backup/dawn-health.json"
grep -q '"ok":true' "$backup/dawn-health.json"
curl -fsS --max-time 8 https://staging-api.tcjstory.cn/v1/cocos-zyx/health > "$backup/staging-health.json"
grep -q '"apiVersion":37' "$backup/staging-health.json"
python3 - "$probe_src" <<'PY'
import json, sys, urllib.request
probe = json.load(open(sys.argv[1]))
def call(path):
    request = urllib.request.Request(
        "https://api.tcjstory.cn/v1/cocos-zyx" + path,
        headers={"Authorization": "Bearer " + probe["token"]},
    )
    with urllib.request.urlopen(request, timeout=20) as response:
        body = json.load(response)
        if response.status != 200 or body.get("code") != 0:
            raise SystemExit("readback failed " + path)
        return body["data"]
active = call("/games/active")
board = call("/leaderboards?type=power")
print("readback_ok", "active=" + ("present" if active.get("round") else "absent"), "top=" + str(board["entries"][0]["value"]), "self=" + str(board["self"]["bestScore"]))
if board["entries"][0]["value"] != 28660 or board["self"]["bestScore"] != 0:
    raise SystemExit("leaderboard changed")
PY
docker inspect -f '{{.Name}} {{.Id}} {{.Image}}' "$container" "$staging" "$gateway" > "$backup/after-runtime.txt"
trap - ERR
echo "PRODUCTION_ELAPSED_OK $(cat "$backup/switch-seconds.txt")"
