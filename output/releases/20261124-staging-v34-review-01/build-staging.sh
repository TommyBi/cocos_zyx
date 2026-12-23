#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")"
release=20261124-staging-v34-review-01
previous=cocos-zyx-staging:20261121-staging-v33-review-14
image="cocos-zyx-staging:$release"
staging=tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1
previous_id=sha256:5730ed6afb2545f657911c3a906270ddffc7df7ab64ab8e004222d87bf96e5a3

sha256sum -c backend-package.sha256
test "$(docker image inspect -f '{{.Id}}' "$previous")" = "$previous_id"
test "$(docker inspect -f '{{.Image}}' "$staging")" = "$previous_id"
mkdir -p source
tar -xzf backend-candidate.tar.gz -C source
python3 release_guard.py verify --root "$PWD/source" --manifest server-source.json | tee server-verified.json
old_lock=$(docker exec "$staging" sha256sum /app/package-lock.json | awk '{print $1}')
test "$(sha256sum source/server/package-lock.json | awk '{print $1}')" = "$old_lock"
cmp source/docs/difficulty-v32-harder-peak.json <(tar -xOzf backend-candidate.tar.gz docs/difficulty-v32-harder-peak.json)
cmp source/docs/difficulty-v33-score-rise.json <(tar -xOzf backend-candidate.tar.gz docs/difficulty-v33-score-rise.json)
docker build --pull=false -f Dockerfile.release -t "$image" source
docker image inspect -f '{{.Id}}' "$image" > image-id.txt
docker run --rm --network none --entrypoint node "$image" -v > image-environment.txt
docker run --rm --network none --entrypoint sh "$image" -c 'cd /app && sha256sum package.json package-lock.json src/*.js' | diff -u expected-runtime.sha256 -
docker run --rm --network none \
  -e DIFFICULTY_PROFILE_V32_PATH=/app/review-config/difficulty-v32.json \
  -e DIFFICULTY_PROFILE_V33_PATH=/app/review-config/difficulty-v33.json \
  --entrypoint node "$image" -e '
const assert=require("node:assert/strict");
const {readDifficultyProfileForRules}=require("./src/difficultyConfig");
const {default:BoardEngine,DEFAULT_V22_DIFFICULTY_PROFILE}=require("./src/boardEngine");
const profile32=readDifficultyProfileForRules("/tmp/smoke.sqlite",32);
const profile33=readDifficultyProfileForRules("/tmp/smoke.sqlite",33);
assert.deepEqual(readDifficultyProfileForRules("/tmp/smoke.sqlite",34),profile33);
const board=new BoardEngine();
board.resetBoard(42,false,34,false,profile33);
board.score=18000;
for (const [row,count] of [[3,2],[2,1],[1,1]]) {
  board.pieces=[{row}];
  assert.equal(board.getRiseRowCount(),count);
}
assert.deepEqual(profile32,require("/app/review-config/difficulty-v32.json"));
assert.deepEqual(profile33,require("/app/review-config/difficulty-v33.json"));
assert.deepEqual(readDifficultyProfileForRules("/tmp/smoke.sqlite",22),DEFAULT_V22_DIFFICULTY_PROFILE);
assert.deepEqual(profile33.assistSwitches,{heightBonus:true,missBonus:true,missRow:true,dangerRows:true});
const legacy=new BoardEngine();
legacy.resetBoard(42,false,32,false,profile33);
assert.equal(legacy.difficultyProfile.assistSwitches,undefined);
legacy.difficultyActionCount=28; legacy.recentMisses=3;
assert.ok(Math.abs(legacy.getAssistanceChance(7,0)-0.29)<1e-9);
const current=new BoardEngine();
current.resetBoard(42,false,33,false,{...profile33,assistSwitches:{heightBonus:false,missBonus:false,missRow:false,dangerRows:false}});
current.difficultyActionCount=28; current.recentMisses=3;
assert.ok(Math.abs(current.getAssistanceChance(7,0)-0.15)<1e-9);
console.log(JSON.stringify({profile32,profile33,legacyUnchanged:true,switchesVerified:true}));' > image-profile.json
docker run --rm --network none -e NODE_ENV=test \
  -v "$PWD/source/server/test:/app/test:ro" \
  -v "$PWD/source/scripts/fixtures:/scripts/fixtures:ro" \
  --entrypoint sh "$image" -c 'mkdir -p /server && ln -s /app/src /server/src && npm test' | tee image-tests.log
grep -Eq '^(# fail |ℹ fail )0$' image-tests.log
