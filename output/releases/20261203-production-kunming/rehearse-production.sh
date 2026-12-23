#!/usr/bin/env bash
set -eEuo pipefail
umask 077
cd "$(dirname "$0")"
app=/opt/tcjstory/apps/cocos-zyx
backup=/opt/tcjstory/backups/cocos-zyx-production-20261203-production-kunming
prior="$app/releases/20261203-staging-footprints-video-review-01"
approved="$app/releases/20261203-staging-kunming-review-02"
old_tag=cocos-zyx-production:20261203-production-footprints-video
approved_tag=cocos-zyx-staging:20261203-staging-kunming-review-02
production=tcjstory-cocos-zyx-cocos_zyx_api-1
staging=tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1
gateway=tcjstory-dawn-gateway-1

test "$(docker inspect -f '{{.Image}}' "$production")" = sha256:d04d2a08fe2d27363609624f5b1919d541b3035285cada1c8c7f71f6d647ccfb
test "$(docker inspect -f '{{.Image}}' "$staging")" = sha256:03225f7dca9584d3a69e4ac87a992fa5d2adc6ba23ced64d51f83547d5072c51
for side in "$production:$old_tag" "$staging:$approved_tag"; do
    container=${side%%:*}
    tag=${side#*:}
    test "$(docker image inspect -f '{{.Id}}' "$tag")" = "$(docker inspect -f '{{.Image}}' "$container")"
done
docker inspect -f '{{.Name}} {{.Id}} {{.Image}}' "$production" "$staging" "$gateway" > baseline-runtime.txt
printf '%s  %s\n' e43fcf607b9e150d78f9445c2467c5730b432194bb4b59214c568a73cc99a0af "$app/production-current-release.json" \
    c0ca84fc40d3392ba457d4d36cce38d2a1313ad91599c84a297461f254db8135 "$app/staging-current-release.json" | sha256sum -c
python3 "$approved/release_guard.py" verify --root "$approved/source" --manifest "$approved/server-source.json" > approved-source-verified.json
python3 "$prior/release_guard.py" verify --root "$prior/source" --manifest "$prior/server-source.json" > prior-source-verified.json
docker exec -i "$production" sh -c 'cd /app && sha256sum -c -' < "$prior/expected-runtime.sha256" > prior-runtime-verified.txt
docker exec -i "$staging" sh -c 'cd /app && sha256sum -c -' < "$approved/expected-runtime.sha256" > staging-runtime-verified.txt
curl -fsS --max-time 8 https://api.tcjstory.cn/v1/cocos-zyx/health > prior-health.json

if [[ ! -e "$backup/rehearsal.sqlite" ]]; then
    install -d -m 700 "$backup"
    install -m 600 "$app/server/.env" "$backup/.env"
    install -m 600 "$app/server/docker-compose.yml" "$backup/docker-compose.yml"
    install -m 600 "$app/releases/20261203-production-footprints-video/production-image.override.yml" "$backup/previous.override.yml"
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

docker run --rm -i --network none -v "$backup/rehearsal.sqlite:/audit/rehearsal.sqlite:ro" --entrypoint node "$approved_tag" - < verify-legacy-opening.cjs > legacy-opening.json
