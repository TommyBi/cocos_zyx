#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")"
image=cocos-zyx-staging:20261129-staging-footprints-review-01
old_image=sha256:ea5e6f853e9a326c0057e8b588d4594dea431c2049723ee96b703b056e79f848
staging=tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1
prod=tcjstory-cocos-zyx-cocos_zyx_api-1
gateway=tcjstory-dawn-gateway-1
test "$(docker inspect -f '{{.Image}}' "$staging")" = "$old_image"
test "$(docker image inspect -f '{{.Id}}' cocos-zyx-staging:20261124-staging-v34-review-01)" = "$old_image"
docker inspect -f '{{.Name}} {{.Id}} {{.Image}}' "$staging" "$prod" "$gateway" > before-runtime.txt
sha256sum -c backend-package.sha256
mkdir -p source
tar -xzf backend-candidate.tar.gz -C source
python3 release_guard.py verify --root "$PWD/source" --manifest server-source.json | tee server-verified.json
test "$(sha256sum source/server/package-lock.json | awk '{print $1}')" = "$(docker exec "$staging" sha256sum /app/package-lock.json | awk '{print $1}')"
for version in 32 33; do
  if [ "$version" = 32 ]; then profile=source/docs/difficulty-v32-harder-peak.json; else profile=source/docs/difficulty-v33-score-rise.json; fi
  test "$(sha256sum "$profile" | awk '{print $1}')" = "$(docker exec "$staging" sha256sum "/app/review-config/difficulty-v$version.json" | awk '{print $1}')"
done
docker build --pull=false -f Dockerfile.release -t "$image" source
docker image inspect -f '{{.Id}}' "$image" > image-id.txt
docker run --rm -i --network none --entrypoint sh "$image" -c 'cd /app && sha256sum -c -' < expected-runtime.sha256 > image-runtime-verified.txt
docker run --rm --network none --entrypoint node "$image" -v > image-environment.txt
docker run --rm --network none -e NODE_ENV=test \
  -v "$PWD/source/server/test:/app/test:ro" -v "$PWD/source/scripts/fixtures:/scripts/fixtures:ro" \
  --entrypoint sh "$image" -c 'mkdir -p /server && ln -s /app/src /server/src && npm test' > image-tests.log 2>&1
grep -Eq '^(# fail |ℹ fail )0$' image-tests.log
