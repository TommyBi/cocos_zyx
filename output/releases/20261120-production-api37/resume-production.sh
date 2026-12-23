#!/usr/bin/env bash
set -euo pipefail
umask 077

release=20261120-production-api37
app=/opt/tcjstory/apps/cocos-zyx
tools=$(cd "$(dirname "$0")" && pwd)
candidate="$app/releases/$release"
backup="/opt/tcjstory/backups/cocos-zyx-production-$release"
base="$app/server/docker-compose.yml"
old_config="$app/releases/20261120-production-api26/production-image.override.yml"
new_config="$candidate/production-image.override.yml"
service=cocos_zyx_api
container=tcjstory-cocos-zyx-cocos_zyx_api-1
staging=tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1
gateway=tcjstory-dawn-gateway-1
old_image=sha256:f38d0176811c5c9c1bab124dd219f8e6416754bcf6981b319f46b4049abff635
new_image=sha256:75a154bb94be66bc3d60d350cdd7988726d0d472c68b745d847eeebd35756c7d
image_ref="cocos-zyx-production:$release"
current_container=e6d808ac472eb4a6bcf7973a8c5d87a118a416f4e13c418322d5cd6b7e25a04b
old_staging=aaccdd5fe8ed5ab2a205b5e10d8584c3b9c018298499fd6ace91fcbb08419162
old_gateway=543926df457e8f554209645374d80ead5dc8eeb9dba72789dc7f946486545e32
probe_src="$backup/smoke/probe-auth.json"
profile_sha=1782f1091364269d3853e9cbf07a9679d8c3c7471c04eef61019ad420df5da68

test "$(docker inspect -f '{{.Id}}' "$container")" = "$current_container"
test "$(docker inspect -f '{{.Image}}' "$container")" = "$old_image"
test "$(docker inspect -f '{{.Id}}' "$staging")" = "$old_staging"
test "$(docker inspect -f '{{.Image}}' "$staging")" = "$new_image"
test "$(docker inspect -f '{{.Id}}' "$gateway")" = "$old_gateway"
test "$(docker exec "$container" printenv NODE_ENV)" = production
test "$(docker exec "$container" printenv ENABLE_GM_ROUTES)" = 0
test -z "$(docker exec "$container" sh -c 'printf %s "${DIFFICULTY_PROFILE_V32_PATH:-}"')"
test -s "$new_config"
grep -q 'NODE_ENV: production' "$new_config"
grep -q 'ENABLE_GM_ROUTES: "0"' "$new_config"
grep -q 'DIFFICULTY_PROFILE_V32_PATH: /app/review-config/difficulty-v32.json' "$new_config"
grep -Eq '"passed": true|"passed":true' "$backup/smoke/production-smoke-result.json"
(cd "$candidate/server" && sha256sum -c "$candidate/expected-runtime.sha256")
test "$(docker image inspect "$image_ref" --format '{{.Id}}')" = "$new_image"
gzip -t "$backup/previous-image.tar.gz"

echo "Rehearsing the already migrated production database"
work=/tmp/cocos-zyx-api37-resume
rm -rf "$work"
mkdir -m 700 "$work"
docker cp "$container:/app/data/game.sqlite" "$work/before.sqlite"
chmod 600 "$work/before.sqlite"
docker run --rm --network none -v "$work:/audit" -v "$tools/simulate-migration.cjs:/simulate.cjs:ro" \
  --entrypoint node "$new_image" /simulate.cjs
docker run --rm --network none -v "$work:/audit:ro" -v "$tools/audit-migration.cjs:/audit.cjs:ro" \
  --entrypoint node "$new_image" /audit.cjs /audit/before.sqlite /audit/simulated.sqlite | tee "$work/rehearsal.json"
grep -q '"preserved":true' "$work/rehearsal.json"

rollback() {
  echo "Production resume failed. Restoring the previous image without touching the database." >&2
  docker compose -f "$base" -f "$old_config" up -d --no-deps --no-build "$service" || true
}
trap rollback ERR
echo "Switching production back to the verified image"
started=$(date +%s.%N)
docker inspect -f '{{.Name}} {{.Id}} {{.Image}}' "$container" "$staging" "$gateway" > "$backup/resume-before-runtime.txt"
docker compose -f "$base" -f "$old_config" stop "$service"
docker cp "$container:/app/data/game.sqlite" "$backup/resume-before.sqlite"
chmod 600 "$backup/resume-before.sqlite"
sha256sum "$backup/resume-before.sqlite" > "$backup/resume-before.sqlite.sha256"
docker compose -f "$base" -f "$new_config" up -d --no-deps --no-build "$service"
for attempt in $(seq 1 30); do
  if curl -fsS --max-time 3 https://api.tcjstory.cn/v1/cocos-zyx/health > "$backup/resume-health.json" &&
     grep -q '"apiVersion":37' "$backup/resume-health.json" &&
     grep -q '"schemaVersion":13' "$backup/resume-health.json" &&
     grep -q 'peak-row-width-v32' "$backup/resume-health.json"; then
    break
  fi
  sleep 1
done
grep -q '"apiVersion":37' "$backup/resume-health.json"
ended=$(date +%s.%N)
python3 -c 'import sys; print(round(float(sys.argv[2]) - float(sys.argv[1]), 2))' "$started" "$ended" > "$backup/resume-switch-seconds.txt"
test "$(docker exec "$container" printenv NODE_ENV)" = production
test "$(docker exec "$container" printenv ENABLE_GM_ROUTES)" = 0
test "$(docker exec "$container" printenv DB_PATH)" = /app/data/game.sqlite
test "$(docker exec "$container" printenv DIFFICULTY_PROFILE_V32_PATH)" = /app/review-config/difficulty-v32.json
test "$(docker exec "$container" sha256sum /app/review-config/difficulty-v32.json | awk '{print $1}')" = "$profile_sha"
test "$(docker inspect -f '{{.Image}}' "$container")" = "$new_image"
test "$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/app/data"}}{{.Name}}{{end}}{{end}}' "$container")" = tcjstory-cocos-zyx_cocos_zyx_data
docker exec "$container" sh -c 'cd /app && sha256sum package.json package-lock.json src/*.js' > "$backup/resume-runtime.sha256"
diff -u "$candidate/expected-runtime.sha256" "$backup/resume-runtime.sha256"
docker cp "$container:/app/data/game.sqlite" "$backup/resume-after.sqlite"
chmod 600 "$backup/resume-after.sqlite"
docker run --rm --network none -v "$backup:/audit:ro" -v "$tools/audit-migration.cjs:/audit.cjs:ro" \
  --entrypoint node "$image_ref" /audit.cjs /audit/resume-before.sqlite /audit/resume-after.sqlite | tee "$backup/resume-migration-audit.json"
grep -q '"preserved":true' "$backup/resume-migration-audit.json"
docker inspect -f '{{.Name}} {{.Id}} {{.Image}}' "$container" "$staging" "$gateway" > "$backup/resume-after-runtime.txt"
diff -u <(tail -n 2 "$backup/resume-before-runtime.txt") <(tail -n 2 "$backup/resume-after-runtime.txt")
test "$(docker inspect -f '{{.Id}}' "$staging")" = "$old_staging"
test "$(docker inspect -f '{{.Id}}' "$gateway")" = "$old_gateway"
curl -fsS --max-time 8 https://api.tcjstory.cn/health > "$backup/resume-dawn-health.json"
grep -q '"ok":true' "$backup/resume-dawn-health.json"
curl -fsS --max-time 8 https://staging-api.tcjstory.cn/v1/cocos-zyx/health > "$backup/resume-staging-health.json"
grep -q '"apiVersion":37' "$backup/resume-staging-health.json"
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
trap - ERR
cp "$work/rehearsal.json" "$backup/resume-rehearsal.json"
chmod 600 "$backup/resume-rehearsal.json"
rm -rf "$work"
echo "RESUME_OK $(cat "$backup/resume-switch-seconds.txt")"
