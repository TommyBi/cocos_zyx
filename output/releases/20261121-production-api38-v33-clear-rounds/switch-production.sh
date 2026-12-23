#!/usr/bin/env bash
set -euo pipefail
umask 077

app=/opt/tcjstory/apps/cocos-zyx
release=20261121-production-api38-v33-clear-rounds
previous=20261121-production-elapsed
candidate="$app/releases/$release"
backup=/opt/tcjstory/backups/cocos-zyx-production-$release
image=cocos-zyx-production:$release
rollback_image=cocos-zyx-production:$previous
base="$app/server/docker-compose.yml"
old_override="$app/releases/$previous/production-image.override.yml"
new_override="$candidate/production-image.override.yml"
service=cocos_zyx_api
container=tcjstory-cocos-zyx-cocos_zyx_api-1
staging=tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1
gateway=tcjstory-dawn-gateway-1
volume=tcjstory-cocos-zyx_cocos_zyx_data
db=/app/data/game.sqlite
old_container=720e36ecac4a8e645302defcb21d583f6a631ca9980ff908a152ca116fd6614e
old_image=sha256:deab3ff60eecf8e6841937f7acd259b7a46348e9151a2e517601df67669c4360
new_image=sha256:5730ed6afb2545f657911c3a906270ddffc7df7ab64ab8e004222d87bf96e5a3
staging_container=8b3c6424a4c5d58229a8db330c3a7e0ca193cbe76fa4c4c5bb706790f580bb11
gateway_container=543926df457e8f554209645374d80ead5dc8eeb9dba72789dc7f946486545e32
cleanup_applied=0

rollback() {
  trap - ERR
  set +e
  echo '正式发布或清残局验收失败，恢复发布前数据库与旧镜像。' >&2
  docker compose -f "$base" -f "$old_override" stop "$service"
  if test "$cleanup_applied" = 1; then
    docker run --rm --network none --entrypoint sh \
      -v "$volume:/app/data" -v "$backup:/backup:ro" \
      "$image" -c 'cp /backup/before.sqlite /app/data/game.sqlite && chmod 600 /app/data/game.sqlite'
  fi
  docker compose -f "$base" -f "$old_override" up -d --no-deps --no-build "$service"
  exit 1
}

test "$(docker inspect -f '{{.Id}}' "$container")" = "$old_container"
test "$(docker inspect -f '{{.Image}}' "$container")" = "$old_image"
test "$(docker image inspect "$rollback_image" -f '{{.Id}}')" = "$old_image"
test "$(docker image inspect "$image" -f '{{.Id}}')" = "$new_image"
test "$(docker inspect -f '{{.Id}}' "$staging")" = "$staging_container"
test "$(docker inspect -f '{{.Image}}' "$staging")" = "$new_image"
test "$(docker inspect -f '{{.Id}}' "$gateway")" = "$gateway_container"
test "$(docker exec "$container" printenv DB_PATH)" = "$db"
test "$(docker exec "$container" printenv NODE_ENV)" = production
test "$(docker exec "$container" printenv ENABLE_GM_ROUTES)" = 0
test "$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/app/data"}}{{.Name}}{{end}}{{end}}' "$container")" = "$volume"
test "$(docker compose -f "$base" -f "$new_override" config --services)" = "$service"
test ! -e "$backup"
mkdir "$backup"
cp "$candidate/before-runtime.txt" "$candidate/before-audit.json" "$backup/"
cp "$old_override" "$backup/previous.override.yml"
cp "$base" "$backup/docker-compose.yml"
install -m 600 "$app/server/.env" "$backup/.env"
docker cp "$container:$db" "$backup/pre-stop.sqlite"
chmod 600 "$backup/pre-stop.sqlite"

trap rollback ERR
switch_started=$(date +%s.%N)
docker compose -f "$base" -f "$old_override" stop "$service"
docker cp "$container:$db" "$backup/before.sqlite"
chmod 600 "$backup/before.sqlite"
sha256sum "$backup/before.sqlite" > "$backup/before.sqlite.sha256"

docker run --rm --network none --entrypoint node \
  -v "$backup:/backup:ro" -v "$candidate:/release:ro" "$image" \
  /release/clear-active-rounds.cjs audit /backup/before.sqlite > "$backup/stopped-audit.json"
docker run --rm --network none --entrypoint node \
  -v "$backup:/backup" -v "$candidate:/release:ro" "$image" \
  /release/clear-active-rounds.cjs rehearse /backup/before.sqlite /backup/rehearsal.sqlite \
  > "$backup/rehearsal-report.json"
docker run --rm --network none --entrypoint node \
  -v "$backup:/backup:ro" -v "$candidate:/release:ro" "$image" \
  /release/clear-active-rounds.cjs audit /backup/rehearsal.sqlite > "$backup/rehearsal-audit.json"

python3 - "$backup/stopped-audit.json" "$backup/rehearsal-audit.json" "$backup/rehearsal-report.json" <<'PY'
import json, sys
with open(sys.argv[1]) as f: before = json.load(f)
with open(sys.argv[2]) as f: after = json.load(f)
with open(sys.argv[3]) as f: report = json.load(f)
for key in ['players', 'playersSha256', 'highestSingleGameScore', 'moodBeanBalanceTotal',
            'totalMoodBeans', 'experienceTotal', 'settlements', 'settlementsSha256',
            'nonActiveRoundsSha256', 'staminaShareClaims', 'staminaShareClaimsSha256', 'riskEventsSha256']:
    assert before[key] == after[key], 'rehearsal changed preserved data: ' + key
assert after['activeRounds'] == 0 and after['checkpoints'] == 0
assert after['activeToolTransactions'] == 0 and after['activeRewardIntents'] == 0
assert after['integrity'] == 'ok' and after['schemaVersion'] == 13 and after['clearGenerationApplied']
assert report['deletedActiveRounds'] == before['activeRounds']
assert report['deletedCheckpoints'] == before['checkpoints']
print(json.dumps({'rehearsalPassed': True, 'deletedActiveRounds': before['activeRounds'],
                  'deletedCheckpoints': before['checkpoints'], 'preservedPlayers': after['players'],
                  'preservedSettlements': after['settlements']}))
PY

# 在真正数据卷上执行同一脚本；服务仍停止，任何失败都会恢复 before.sqlite。
cleanup_applied=1
docker run --rm --network none --entrypoint node \
  -e CLEAR_ACTIVE_ROUNDS_OFFLINE=1 \
  -v "$volume:/app/data" -v "$candidate:/release:ro" "$image" \
  /release/clear-active-rounds.cjs apply "$db" --offline > "$backup/apply-report.json"
docker run --rm --network none --entrypoint node \
  -v "$volume:/app/data:ro" -v "$candidate:/release:ro" "$image" \
  /release/clear-active-rounds.cjs audit "$db" > "$backup/after-cleanup-audit.json"
python3 - "$backup/stopped-audit.json" "$backup/after-cleanup-audit.json" "$backup/apply-report.json" <<'PY'
import json, sys
with open(sys.argv[1]) as f: before = json.load(f)
with open(sys.argv[2]) as f: after = json.load(f)
with open(sys.argv[3]) as f: report = json.load(f)
for key in ['players', 'playersSha256', 'highestSingleGameScore', 'moodBeanBalanceTotal',
            'totalMoodBeans', 'experienceTotal', 'settlements', 'settlementsSha256',
            'nonActiveRoundsSha256', 'staminaShareClaims', 'staminaShareClaimsSha256', 'riskEventsSha256']:
    assert before[key] == after[key], 'production cleanup changed preserved data: ' + key
assert after['activeRounds'] == 0 and after['checkpoints'] == 0
assert after['activeToolTransactions'] == 0 and after['activeRewardIntents'] == 0
assert after['integrity'] == 'ok' and after['schemaVersion'] == 13 and after['clearGenerationApplied']
assert report['deletedActiveRounds'] == before['activeRounds']
assert report['deletedCheckpoints'] == before['checkpoints']
print(json.dumps({'productionCleanupPassed': True, 'deletedActiveRounds': before['activeRounds'],
                  'deletedCheckpoints': before['checkpoints'], 'preservedPlayers': after['players'],
                  'preservedSettlements': after['settlements'], 'highestSingleGameScore': after['highestSingleGameScore']}))
PY

docker compose -f "$base" -f "$new_override" up -d --no-deps --no-build "$service"
for attempt in {1..24}; do
  if curl -fsS --max-time 3 https://api.tcjstory.cn/v1/cocos-zyx/health > "$backup/health.json" \
    && grep -q '"apiVersion":38' "$backup/health.json"; then break; fi
  sleep 1
done
grep -q '"apiVersion":38' "$backup/health.json"
grep -q '"schemaVersion":13' "$backup/health.json"
grep -q 'score-tier-rise-v33' "$backup/health.json"
switch_ended=$(date +%s.%N)
python3 -c 'import sys; print(round(float(sys.argv[2])-float(sys.argv[1]),2))' "$switch_started" "$switch_ended" > "$backup/switch-seconds.txt"

test "$(docker inspect -f '{{.Image}}' "$container")" = "$new_image"
test "$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/app/data"}}{{.Name}}{{end}}{{end}}' "$container")" = "$volume"
test "$(docker exec "$container" printenv DB_PATH)" = "$db"
test "$(docker exec "$container" printenv NODE_ENV)" = production
test "$(docker exec "$container" printenv ENABLE_GM_ROUTES)" = 0
test "$(docker exec "$container" printenv DIFFICULTY_PROFILE_V32_PATH)" = /app/review-config/difficulty-v32.json
test "$(docker exec "$container" printenv DIFFICULTY_PROFILE_V33_PATH)" = /app/review-config/difficulty-v33.json
docker exec "$container" sh -c 'cd /app && sha256sum package.json package-lock.json src/*.js' > "$backup/actual-runtime.sha256"
diff -u "$candidate/expected-runtime.sha256" "$backup/actual-runtime.sha256"
test "$(docker exec "$container" sha256sum /app/review-config/difficulty-v32.json | awk '{print $1}')" = "$(cat "$candidate/profile-v32.sha256")"
test "$(docker exec "$container" sha256sum /app/review-config/difficulty-v33.json | awk '{print $1}')" = "$(cat "$candidate/profile-v33.sha256")"
test "$(curl -sS -o /dev/null -w '%{http_code}' --max-time 8 -X POST https://api.tcjstory.cn/v1/cocos-zyx/debug/profile)" = 404
test "$(docker inspect -f '{{.Id}}' "$staging")" = "$staging_container"
test "$(docker inspect -f '{{.Image}}' "$staging")" = "$new_image"
test "$(docker inspect -f '{{.Id}}' "$gateway")" = "$gateway_container"
curl -fsS --max-time 8 https://staging-api.tcjstory.cn/v1/cocos-zyx/health > "$backup/staging-health.json"
grep -q '"apiVersion":38' "$backup/staging-health.json"
curl -fsS --max-time 8 https://api.tcjstory.cn/health > "$backup/dawn-health.json"
grep -q '"ok":true' "$backup/dawn-health.json"
curl -fsS --max-time 8 https://api.tcjstory.cn/v1/chloe-edu/health > "$backup/chloe-health.json"
docker inspect -f '{{.Name}} {{.Id}} {{.Image}}' "$container" "$staging" "$gateway" > "$backup/after-runtime.txt"
date -u +%Y-%m-%dT%H:%M:%SZ > "$backup/released-at.txt"
trap - ERR
echo "Production API38/V33 deployed and all active rounds cleared. Backup: $backup"
cat "$backup/switch-seconds.txt"
