#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")"
release=20261120-staging-v32-review-12
previous=cocos-zyx-staging:20261120-staging-v22-review-01
image="cocos-zyx-staging:$release"
staging=tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1

sha256sum -c backend-package.sha256
test "$(docker image inspect -f '{{.Id}}' "$previous")" = sha256:9223af9c7e602bc789e15c305c4325f935dff6590f02d0e0909b7a35275a1efb
test "$(docker inspect -f '{{.Image}}' "$staging")" = "$(docker image inspect -f '{{.Id}}' "$previous")"
mkdir -p source
tar -xzf backend-candidate.tar.gz -C source
python3 release_guard.py verify --root "$PWD/source" --manifest server-source.json | tee server-verified.json
old_lock=$(docker exec "$staging" sha256sum /app/package-lock.json | awk '{print $1}')
test "$(sha256sum source/server/package-lock.json | awk '{print $1}')" = "$old_lock"
cmp source/docs/difficulty-v32-harder-peak.json <(tar -xOzf backend-candidate.tar.gz docs/difficulty-v32-harder-peak.json)
docker build --pull=false -f Dockerfile.release -t "$image" source
docker image inspect -f '{{.Id}}' "$image" > image-id.txt
docker run --rm --network none --entrypoint node "$image" -v > image-environment.txt
docker run --rm --network none --entrypoint sh "$image" -c 'cd /app && sha256sum package.json package-lock.json src/*.js' | diff -u expected-runtime.sha256 -
docker run --rm --network none --entrypoint node -e DIFFICULTY_PROFILE_V32_PATH=/app/review-config/difficulty-v32.json "$image" -e '
const assert=require("node:assert/strict");
const { readDifficultyProfileForRules }=require("./src/difficultyConfig");
const { DEFAULT_V22_DIFFICULTY_PROFILE }=require("./src/boardEngine");
const profile=readDifficultyProfileForRules("/tmp/smoke.sqlite",32);
assert.deepEqual([profile.peakWideBlockChance,profile.peakThreeBlockChance],[0.6,0.35]);
assert.deepEqual(readDifficultyProfileForRules("/tmp/smoke.sqlite",22),DEFAULT_V22_DIFFICULTY_PROFILE);
console.log(JSON.stringify({profile,legacyUnchanged:true}));' > image-profile.json
docker run --rm --network none -e NODE_ENV=test -v "$PWD/source/server/test:/app/test:ro" -v "$PWD/source/scripts/fixtures:/scripts/fixtures:ro" --entrypoint sh "$image" -c 'mkdir -p /server && ln -s /app/src /server/src && npm test' | tee image-tests.log
grep -Eq '^(# fail |ℹ fail )0$' image-tests.log
