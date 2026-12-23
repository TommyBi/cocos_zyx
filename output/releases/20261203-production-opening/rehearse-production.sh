#!/usr/bin/env bash
set -eEuo pipefail
umask 077
cd "$(dirname "$0")"
app=/opt/tcjstory/apps/cocos-zyx
backup=/opt/tcjstory/backups/cocos-zyx-production-20261203-production-opening
prior="$app/releases/20261201-staging-chengdu-review-01"
approved="$app/releases/20261202-staging-opening-review-01"
old_tag=cocos-zyx-production:20261202-production-chengdu
approved_tag=cocos-zyx-staging:20261202-staging-opening-review-01
production=tcjstory-cocos-zyx-cocos_zyx_api-1
staging=tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1
gateway=tcjstory-dawn-gateway-1

test "$(docker inspect -f '{{.Image}}' "$production")" = sha256:c8f728546c2fd76adde998cb59c742012d0d0610e78ad40451631377b7006ce7
test "$(docker inspect -f '{{.Image}}' "$staging")" = sha256:b6c177de24a3b46bac84ee4701ad2c973d89e0bd310b6c2fad6bf1d99309590d
for side in "$production:$old_tag" "$staging:$approved_tag"; do
    container=${side%%:*}
    tag=${side#*:}
    test "$(docker image inspect -f '{{.Id}}' "$tag")" = "$(docker inspect -f '{{.Image}}' "$container")"
done
docker inspect -f '{{.Name}} {{.Id}} {{.Image}}' "$production" "$staging" "$gateway" > baseline-runtime.txt
printf '%s  %s\n' fc63cd873f69a6c0540ef6aa999e971f246a9fd7daf925a7b64bc9fcf36ee244 "$app/production-current-release.json" \
    fdbf8de2c73e8940d72f6fdadb5d70927d97e387bec3e262d5378f692c780f62 "$app/staging-current-release.json" | sha256sum -c
python3 "$approved/release_guard.py" verify --root "$approved/source" --manifest "$approved/server-source.json" > approved-source-verified.json
python3 "$prior/release_guard.py" verify --root "$prior/source" --manifest "$prior/server-source.json" > prior-source-verified.json
docker exec -i "$production" sh -c 'cd /app && sha256sum -c -' < "$prior/expected-runtime.sha256" > prior-runtime-verified.txt
docker exec -i "$staging" sh -c 'cd /app && sha256sum -c -' < "$approved/expected-runtime.sha256" > staging-runtime-verified.txt
curl -fsS --max-time 8 https://api.tcjstory.cn/v1/cocos-zyx/health > prior-health.json

if [[ ! -e "$backup/rehearsal.sqlite" ]]; then
    install -d -m 700 "$backup"
    install -m 600 "$app/server/.env" "$backup/.env"
    install -m 600 "$app/server/docker-compose.yml" "$backup/docker-compose.yml"
    install -m 600 "$app/releases/20261202-production-chengdu/production-image.override.yml" "$backup/previous.override.yml"
    install -m 600 "$app/production-current-release.json" "$backup/previous-pointer.json"
    docker save "$old_tag" | gzip -2 > "$backup/running-image.tar.gz"
    gzip -t "$backup/running-image.tar.gz"
    sha256sum "$backup/running-image.tar.gz" > "$backup/running-image.sha256"
    docker cp "$production:/app/data/game.sqlite" "$backup/rehearsal.sqlite"
    chmod 600 "$backup/rehearsal.sqlite"
fi
sha256sum -c "$backup/running-image.sha256"
python3 audit-sqlite.py "$backup/rehearsal.sqlite" > rehearsal-database.json

docker run --rm --network none --tmpfs /scratch:size=64m \
  -e NODE_ENV=production -e ENABLE_GM_ROUTES=0 -e FOOTPRINTS_CDN=1 -e DB_PATH=/scratch/rehearsed.sqlite \
  -e DIFFICULTY_PROFILE_V32_PATH=/app/review-config/difficulty-v32.json \
  -e DIFFICULTY_PROFILE_V33_PATH=/app/review-config/difficulty-v33.json \
  -v "$backup/rehearsal.sqlite:/audit/rehearsal.sqlite:ro" -v "$PWD/rehearsal.cjs:/scripts/rehearsal.cjs:ro" \
  -v "$PWD/rehearsal-compatibility.cjs:/scripts/rehearsal-compatibility.cjs:ro" \
  --entrypoint node "$approved_tag" /scripts/rehearsal.cjs /audit/rehearsal.sqlite > rehearsal-smoke.json
