set -euo pipefail
umask 077
cd /opt/tcjstory/apps/cocos-zyx/releases/20261217-production-tasks-02
app=/opt/tcjstory/apps/cocos-zyx
exec 9>"$app/.production-release.lock";flock -n 9
exec 8>"$app/.staging-release.lock";flock -n 8
dir="$PWD"
ev="$PWD/evidence"
b=/opt/tcjstory/backups/cocos-zyx-20261217-production-tasks-02/production
vol=/var/lib/docker/volumes/tcjstory-cocos-zyx_cocos_zyx_data/_data
prod=tcjstory-cocos-zyx-cocos_zyx_api-1
stage=tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1
img=sha256:56213e52038f3e0c196b831c32d0454918ef7d2df82d9befea3671eb8471707b
sha256sum --quiet -c inputs.sha256 switch.sha256 evidence/{rollback,cutover,encrypted-cutover,prior-image}.sha256
test "$(docker inspect -f '{{.Image}}' "$prod")" = "$img"
test "$(docker inspect -f '{{.Image}}' "$stage")" = "$img"
docker inspect -f '{{.Id}} {{.Image}} {{.Config.Image}}' "$prod" "$stage" tcjstory-dawn-gateway-1 |cmp - evidence/after-ids
test "$(docker exec "$prod" printenv ENABLE_GM_ROUTES)" = 0
test "$(docker exec "$prod" printenv NODE_ENV)" = production
test "$(docker exec "$prod" printenv FOOTPRINTS_CDN)" = 1
cmp "$vol/footprints-content/active" cities.json
python3 ops/public.py 20 >public-after.json
echo 'Production and staging health, gateway, GM and authorization OK'
docker run --rm --network none --entrypoint node --read-only --tmpfs /tmp:rw,nosuid,nodev,size=512m -v "$PWD/ops/accept-tasks.cjs:/probe/check.cjs:ro" -v "$PWD/ops/legacy-engine.js:/probe/legacy.js:ro" -v "$b/post.sqlite:/probe/input.sqlite:ro" -v "$vol/footprints-content:/probe/cities:ro" -e FOOTPRINTS_CONTENT_DIR=/probe/cities -e FOOTPRINTS_CDN=1 "$img" /probe/check.cjs /probe/input.sqlite /probe/legacy.js >"$ev/post-functional.log" 2>&1
if grep -q '加载失败' "$ev/post-functional.log";then exit 1;fi
grep '"passed": *true' "$ev/post-functional.log" > "$ev/post-functional.json"
echo 'Legacy gameplay and task retries OK'
bash ops/intro.sh after
echo 'New daily tasks and two introductory levels OK'
docker exec -i "$prod" node - <ops/production-readback.cjs >production-readback.json
python3 ops/check-cdn.py
python3 ops/public.py 20 >public-final.json
docker inspect "$prod" |python3 -c 'import json,sys;d=json.load(sys.stdin)[0];s=d["State"];print(json.dumps(dict(container=d["Id"],image=d["Image"],running=s["Running"],oom=s["OOMKilled"],restarts=d["RestartCount"],startedAt=s["StartedAt"],compose=d["Config"]["Labels"]["com.docker.compose.project.config_files"])))' >running.json
docker inspect -f '{{.Id}} {{.Image}} {{.Config.Image}}' "$prod" "$stage" tcjstory-dawn-gateway-1 |cmp - evidence/after-ids
cmp evidence/after-runtime.txt evidence/staging-runtime.txt
cat running.json
