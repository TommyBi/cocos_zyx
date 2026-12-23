#!/usr/bin/env bash
set -eEuo pipefail
umask 077
cd "$(dirname "$0")"
app=/opt/tcjstory/apps/cocos-zyx
release=20261129-production-api41-footprints
approved=20261129-staging-footprints-review-01
backup="/opt/tcjstory/backups/cocos-zyx-production-$release"
prod=tcjstory-cocos-zyx-cocos_zyx_api-1
stage=tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1
image=cocos-zyx-staging:$approved
test "$(docker inspect -f '{{.Image}}' "$prod")" = sha256:ea5e6f853e9a326c0057e8b588d4594dea431c2049723ee96b703b056e79f848
test "$(docker image inspect -f '{{.Id}}' "$image")" = "$(docker inspect -f '{{.Image}}' "$stage")"
test "$(docker inspect -f '{{.Image}}' "$stage")" = sha256:a8baa3f0edc391538f48bd88894de33307467a2b2fe95c3a649f7ed6d5decae1
docker exec "$prod" sh -c 'cd /app && sha256sum package.json package-lock.json src/*.js' > previous-runtime.sha256
diff -u "$app/releases/20261124-staging-v34-review-01/expected-runtime.sha256" previous-runtime.sha256
docker exec -i "$stage" sh -c 'cd /app && sha256sum -c -' < "$app/releases/$approved/expected-runtime.sha256" > staging-runtime-verified.txt
mkdir -p "$backup"
docker cp "$prod:/app/data/game.sqlite" "$backup/rehearsal.sqlite"
chmod 600 "$backup/rehearsal.sqlite"
docker run --rm --network none -v "$backup:/audit:ro" -v "$app/releases/$approved/audit-staging-migration.cjs:/audit-check.cjs:ro" \
  --entrypoint node "$image" /audit-check.cjs /audit/rehearsal.sqlite > "$backup/rehearsal-migration.json"
docker run --rm --network none --tmpfs /scratch:size=64m \
  -e NODE_ENV=production -e ENABLE_GM_ROUTES=0 -e FOOTPRINTS_CDN=1 -e DB_PATH=/scratch/rehearsed.sqlite \
  -e DIFFICULTY_PROFILE_V32_PATH=/app/review-config/difficulty-v32.json \
  -e DIFFICULTY_PROFILE_V33_PATH=/app/review-config/difficulty-v33.json \
  -v "$backup:/audit:ro" -v "$PWD/rehearsal.cjs:/scripts/rehearsal.cjs:ro" \
  -v "$PWD/rehearsal-compatibility.cjs:/scripts/rehearsal-compatibility.cjs:ro" \
  --entrypoint node "$image" /scripts/rehearsal.cjs /audit/rehearsal.sqlite > "$backup/rehearsal-smoke.json"
echo Rehearsal-verified
