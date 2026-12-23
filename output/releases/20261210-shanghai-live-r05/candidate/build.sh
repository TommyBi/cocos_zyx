#!/bin/bash
set -euo pipefail
umask 077
cd "$(dirname "$0")"
rel=20261210-shanghai-live-r05
app=/opt/tcjstory/apps/cocos-zyx
old=sha256:7b4b6549e1237addc6628db9067c662b7ff5fbe7389bda96fbfc3b244ab23492
tag=cocos-zyx-staging:$rel
prev=819c1ca55a6269f21ea2fd6076b9cfa9927eade2ba9a25737dd28acbe295a52f
mkdir -p ../evidence
sha256sum -c ../candidate.sha256
cmp previous-runtime.sha256 "$app/releases/20261204-staging-footprints-review-01/expected-runtime.sha256"
test "$(df -B1 . | tail -1 | awk '{print $4}')" -gt 1000000000
for x in tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1 tcjstory-cocos-zyx-cocos_zyx_api-1; do
  test "$(docker inspect -f '{{.Image}}' "$x")" = "$old"
  docker exec -i "$x" sh -c 'cd /app; sha256sum -c -' < previous-runtime.sha256 > "../evidence/$x.before"
  test "$(docker exec "$x" readlink /app/data/footprints-content/active)" = "$prev.json"
  docker exec "$x" cat /app/data/footprints-content/active | cmp - previous-cities.json
done
docker image tag "$old" "cocos-zyx-base:$rel"
docker build --pull=false --network none -t "$tag" image > ../evidence/build.txt 2>&1
id=$(docker image inspect -f '{{.Id}}' "$tag")
docker image inspect "$old" "$id" | python3 -c 'import json,sys;a,b=json.load(sys.stdin);assert b["RootFS"]["Layers"][:-1]==a["RootFS"]["Layers"];assert a["Config"]==b["Config"]'
docker run --rm -i --network none --entrypoint sh "$id" -c 'cd /app; sha256sum -c -' < runtime.sha256 > ../evidence/image-check.txt
docker run --rm -i --network none --entrypoint node -v "$PWD:/qa:ro" "$id" - <<'JS'
const assert=require('assert/strict'),{prepareCities,validateContent}=require('/app/src/footprints-cities');
const old=require('/qa/previous-cities.json'),next=require('/qa/cities.json');
validateContent(old); validateContent(next);
assert.deepEqual({...next,cities:next.cities.slice(0,-1)},old);
const {published,directory}=prepareCities(undefined,{content:next});
for (const [key,city] of prepareCities(undefined,{content:old}).published) assert.deepEqual(published.get(key),city);
const s=published.get('shanghai');assert.equal(s.unlocks.length,30);assert.equal(s.entryCost,50);assert.equal(s.unlocks.filter(x=>x.unlockMethod==='video').length,10);assert.equal(s.unlocks.reduce((a,x)=>a+x.beanCost,0),90);
console.log('6 cities verified',directory.filter(x=>published.has(x.id)).map(x=>x.id));
JS
echo "$id" > ../evidence/approved-image-id
echo "verified $id"
