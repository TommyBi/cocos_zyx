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
rollback_ref="cocos-zyx-production-rollback:$release"
staging_source="$app/releases/20261120-staging-v32-review-12/source/server"
probe_src=/opt/tcjstory/backups/cocos-zyx-production-20261120-production-api26/smoke/probe-auth.json
health_url=https://api.tcjstory.cn/v1/cocos-zyx/health
profile_sha=1782f1091364269d3853e9cbf07a9679d8c3c7471c04eef61019ad420df5da68
old_container=a970ee0e52e5c0bbc856be741eb17e4714971219a960ed0f6ae38fd08002227b
old_staging=aaccdd5fe8ed5ab2a205b5e10d8584c3b9c018298499fd6ace91fcbb08419162
old_gateway=543926df457e8f554209645374d80ead5dc8eeb9dba72789dc7f946486545e32

test "$(docker inspect -f '{{.Id}}' "$container")" = "$old_container"
test "$(docker inspect -f '{{.Image}}' "$container")" = "$old_image"
test "$(docker inspect -f '{{.Id}}' "$staging")" = "$old_staging"
test "$(docker inspect -f '{{.Image}}' "$staging")" = "$new_image"
test "$(docker inspect -f '{{.Id}}' "$gateway")" = "$old_gateway"
test "$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}} {{index .Config.Labels "com.docker.compose.service"}}' "$container")" = "tcjstory-cocos-zyx $service"
test "$(docker exec "$container" printenv NODE_ENV)" = production
test "$(docker exec "$container" printenv ENABLE_GM_ROUTES)" = 0
test "$(docker exec "$container" printenv DB_PATH)" = /app/data/game.sqlite
test -z "$(docker exec "$container" sh -c 'printf %s "${DIFFICULTY_PROFILE_PATH:-}"')"
test -z "$(docker exec "$container" sh -c 'printf %s "${DIFFICULTY_PROFILE_V32_PATH:-}"')"
test "$(docker exec "$container" sh -c 'ls -1 /app/data')" = game.sqlite
test "$(docker exec "$staging" printenv NODE_ENV)" = staging
test "$(docker exec "$staging" printenv ENABLE_GM_ROUTES)" = 1
test "$(docker exec "$staging" printenv DIFFICULTY_PROFILE_V32_PATH)" = /app/review-config/difficulty-v32.json
test "$(docker exec "$staging" sha256sum /app/review-config/difficulty-v32.json | awk '{print $1}')" = "$profile_sha"
test -s "$old_config"
test -s "$app/server/.env"
test -s "$probe_src"
test -d "$staging_source/src"
(cd "$staging_source" && sha256sum -c "$tools/expected-runtime.sha256")
test ! -e "$candidate"
test ! -e "$backup"
avail=$(df -Pk /opt/tcjstory | awk 'NR==2 {print $4}')
test "$avail" -gt 2000000

echo "Rehearsing migration before stopping production"
work=/tmp/cocos-zyx-api37-rehearsal
rm -rf "$work"
mkdir -m 700 "$work"
docker cp "$container:/app/data/game.sqlite" "$work/before.sqlite"
chmod 600 "$work/before.sqlite"
install -m 600 "$probe_src" "$work/probe-auth.json"
docker run --rm --network none \
  -v "$work:/audit:ro" \
  -v "$tools/rehearse-migration.cjs:/rehearse.cjs:ro" \
  --entrypoint node "$new_image" /rehearse.cjs | tee "$work/rehearsal.json"
grep -q '"ok":true' "$work/rehearsal.json"
python3 - "$probe_src" <<'PY'
import json, sys, urllib.request
probe = json.load(open(sys.argv[1]))
request = urllib.request.Request(
    "https://api.tcjstory.cn/v1/cocos-zyx/games/active",
    headers={"Authorization": "Bearer " + probe["token"]},
)
with urllib.request.urlopen(request, timeout=20) as response:
    body = json.load(response)
    if response.status != 200 or body.get("code") != 0:
        raise SystemExit("probe authentication failed")
    print("probe_auth_ok", "active_round=" + ("present" if (body.get("data") or {}).get("round") else "absent"))
PY

echo "Freezing the reviewed staging image as the production candidate"
mkdir -p "$candidate"
cp -a "$staging_source" "$candidate/server"
test ! -e "$candidate/server/.env"
test ! -e "$candidate/server/data"
test ! -e "$candidate/server/node_modules"
cp "$tools/expected-runtime.sha256" "$candidate/expected-runtime.sha256"
(cd "$candidate/server" && sha256sum -c "$candidate/expected-runtime.sha256")
docker exec "$staging" sh -c 'cd /app && sha256sum package.json package-lock.json src/*.js' > "$candidate/staging-runtime.sha256"
diff -u "$candidate/expected-runtime.sha256" "$candidate/staging-runtime.sha256"
docker run --rm --entrypoint sha256sum "$new_image" /app/review-config/difficulty-v32.json > "$candidate/image-profile.sha256"
grep -q "^$profile_sha  " "$candidate/image-profile.sha256"

cat > "$new_config" <<EOF
services:
  cocos_zyx_api:
    image: $image_ref
    build:
      context: $candidate/server
    environment:
      NODE_ENV: production
      ENABLE_GM_ROUTES: "0"
      DIFFICULTY_PROFILE_V32_PATH: /app/review-config/difficulty-v32.json
EOF
docker tag "$new_image" "$image_ref"
docker tag "$old_image" "$rollback_ref"
test "$(docker image inspect "$image_ref" --format '{{.Id}}')" = "$new_image"
test "$(docker image inspect "$rollback_ref" --format '{{.Id}}')" = "$old_image"
test "$(docker compose -f "$base" -f "$new_config" config --services)" = "$service"

mkdir -m 700 "$backup"
docker inspect -f '{{.Name}} {{.Id}} {{.Image}}' "$container" "$staging" "$gateway" > "$backup/before-runtime.txt"
cp "$old_config" "$backup/previous.override.yml"
cp "$base" "$backup/docker-compose.yml"
install -m 600 "$app/server/.env" "$backup/.env"
if test -f "$app/production-current-release.json"; then
  cp "$app/production-current-release.json" "$backup/previous-pointer.json"
fi
cp "$work/rehearsal.json" "$backup/migration-rehearsal.json"
chmod 600 "$backup/migration-rehearsal.json"
echo "Saving the previous production image"
docker save "$rollback_ref" | gzip -1 > "$backup/previous-image.tar.gz"
gzip -t "$backup/previous-image.tar.gz"
mkdir -m 700 "$backup/smoke"
install -m 600 "$probe_src" "$backup/smoke/probe-auth.json"

rollback() {
  echo "Production switch failed. Restoring the previous image without touching the database." >&2
  docker compose -f "$base" -f "$old_config" up -d --no-deps --no-build "$service" || true
}
trap rollback ERR

echo "Stopping production for a consistent snapshot"
started=$(date +%s.%N)
docker compose -f "$base" -f "$old_config" stop "$service"
docker cp "$container:/app/data/game.sqlite" "$backup/before.sqlite"
chmod 600 "$backup/before.sqlite"
sha256sum "$backup/before.sqlite" > "$backup/before.sqlite.sha256"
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
grep -q 'peak-row-width-v32' "$backup/health.json"
ended=$(date +%s.%N)
python3 -c 'import sys; print(round(float(sys.argv[2]) - float(sys.argv[1]), 2))' "$started" "$ended" > "$backup/switch-seconds.txt"
test "$(docker exec "$container" printenv NODE_ENV)" = production
test "$(docker exec "$container" printenv ENABLE_GM_ROUTES)" = 0
test "$(docker exec "$container" printenv DB_PATH)" = /app/data/game.sqlite
test "$(docker exec "$container" printenv DIFFICULTY_PROFILE_V32_PATH)" = /app/review-config/difficulty-v32.json
test -z "$(docker exec "$container" sh -c 'printf %s "${DIFFICULTY_PROFILE_PATH:-}"')"
test "$(docker exec "$container" sha256sum /app/review-config/difficulty-v32.json | awk '{print $1}')" = "$profile_sha"
test "$(docker inspect -f '{{.Image}}' "$container")" = "$new_image"
test "$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/app/data"}}{{.Name}}{{end}}{{end}}' "$container")" = tcjstory-cocos-zyx_cocos_zyx_data
docker exec "$container" sh -c 'cd /app && sha256sum package.json package-lock.json src/*.js' > "$backup/actual-runtime.sha256"
diff -u "$candidate/expected-runtime.sha256" "$backup/actual-runtime.sha256"
docker cp "$container:/app/data/game.sqlite" "$backup/migrated.sqlite"
chmod 600 "$backup/migrated.sqlite"
docker run --rm --network none \
  -v "$backup:/audit:ro" \
  -v "$tools/audit-migration.cjs:/audit.cjs:ro" \
  --entrypoint node "$image_ref" /audit.cjs /audit/before.sqlite /audit/migrated.sqlite | tee "$backup/migration-audit.json"
grep -q '"preserved":true' "$backup/migration-audit.json"
docker inspect -f '{{.Name}} {{.Id}} {{.Image}}' "$container" "$staging" "$gateway" > "$backup/after-runtime.txt"
diff -u <(tail -n 2 "$backup/before-runtime.txt") <(tail -n 2 "$backup/after-runtime.txt")
test "$(docker inspect -f '{{.Id}}' "$staging")" = "$old_staging"
test "$(docker inspect -f '{{.Id}}' "$gateway")" = "$old_gateway"

echo "Running production HTTPS verification"
docker run --rm --network host \
  -v "$tools/production-smoke.cjs:/smoke.cjs:ro" \
  -v "$backup/smoke/probe-auth.json:/probe-auth.json:ro" \
  -v "$backup/smoke:/output" \
  --entrypoint node "$image_ref" /smoke.cjs | tee "$backup/smoke/production-smoke.log"
grep -Eq '"passed": true|"passed":true' "$backup/smoke/production-smoke-result.json"
docker cp "$container:/app/data/game.sqlite" "$backup/after.sqlite"
chmod 600 "$backup/after.sqlite"
docker run --rm --network none \
  -v "$backup:/audit:ro" \
  -v "$backup/smoke/probe-auth.json:/probe-auth.json:ro" \
  -v "$tools/audit-after.cjs:/audit.cjs:ro" \
  --entrypoint node "$image_ref" /audit.cjs | tee "$backup/post-verification-audit.json"
grep -q '"preserved":true' "$backup/post-verification-audit.json"
curl -fsS --max-time 8 https://api.tcjstory.cn/health > "$backup/dawn-health.json"
grep -q '"ok":true' "$backup/dawn-health.json"
curl -fsS --max-time 8 https://staging-api.tcjstory.cn/v1/cocos-zyx/health > "$backup/staging-health.json"
grep -q '"apiVersion":37' "$backup/staging-health.json"
test "$(docker exec "$staging" printenv ENABLE_GM_ROUTES)" = 1
trap - ERR

python3 - "$backup" "$candidate" "$container" "$image_ref" <<'PY'
import json, sys
from pathlib import Path
backup, candidate, container, image_ref = sys.argv[1:]
smoke = json.loads(Path(backup, "smoke/production-smoke-result.json").read_text())
audit = json.loads(Path(backup, "post-verification-audit.json").read_text())
migration = json.loads(Path(backup, "migration-audit.json").read_text())
runtime = Path(backup, "after-runtime.txt").read_text().splitlines()
production = next(line for line in runtime if "cocos_zyx_api-1" in line and "staging" not in line)
container_id = production.split()[1]
result = {
    "releaseId": "20261120-production-api37",
    "image": "sha256:75a154bb94be66bc3d60d350cdd7988726d0d472c68b745d847eeebd35756c7d",
    "imageRef": image_ref,
    "promotedFrom": "20261120-staging-v32-review-12",
    "candidateMatchesStagingRuntime": True,
    "schemaVersion": 13,
    "rulesVersion": 32,
    "apiVersion": 37,
    "container": container_id,
    "backup": backup,
    "source": candidate + "/server",
    "switchSeconds": float(Path(backup, "switch-seconds.txt").read_text().strip()),
    "playersUnchanged": migration["players"],
    "topScore": migration["topScore"],
    "newSettlements": audit["newSettlements"],
    "newRounds": audit["newRounds"],
    "smokePassed": smoke["passed"],
    "versions": smoke["versions"],
    "realV32Gameplay": smoke["realV32Gameplay"],
}
Path(backup, "switch-result.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
print("SWITCH_OK", result["switchSeconds"])
print(json.dumps({k: result[k] for k in ("container", "switchSeconds", "playersUnchanged", "topScore", "newSettlements", "newRounds", "realV32Gameplay")}, ensure_ascii=False))
PY
rm -rf "$work"
echo "Production image is live. Backup: $backup"
