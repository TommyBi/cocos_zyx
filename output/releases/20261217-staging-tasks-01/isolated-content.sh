set -euo pipefail
umask 077
cd /opt/tcjstory/apps/cocos-zyx/releases/20261217-staging-tasks-01
ev=$PWD/evidence
img=$(cat "$ev/image-id")
svc=tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1
test "$(docker inspect -f '{{.Image}}' "$svc")" = "$img"
vol=$(docker inspect -f '{{(index .Mounts 0).Source}}' "$svc")
backup=/opt/tcjstory/backups/cocos-zyx-20261217-staging-tasks-01/staging
sha256sum --quiet -c files.sha256
sha256sum --quiet -c "$ev/db.sha256"
cmp "$vol/footprints-content/active" cities.json
test "$(readlink "$vol/footprints-content/active")" = "$(sha256sum cities.json|cut -c1-64).json"
docker run --rm --network none --entrypoint node --read-only --tmpfs /tmp:rw,nosuid,nodev,size=512m -v "$PWD/ops/accept-tasks.cjs:/probe/check.cjs:ro" -v "$ev/legacy-engine.js:/probe/legacy.js:ro" -v "$backup/before.sqlite:/probe/input.sqlite:ro" -v "$vol/footprints-content:/probe/cities:ro" -e FOOTPRINTS_CONTENT_DIR=/probe/cities -e FOOTPRINTS_CDN=1 "$img" /probe/check.cjs /probe/input.sqlite /probe/legacy.js >"$ev/isolated-content.log" 2>&1
! grep -q '加载失败' "$ev/isolated-content.log" || exit 1
grep '"passed": *true' "$ev/isolated-content.log" > "$ev/isolated-content.json"
sha256sum --quiet -c "$ev/db.sha256"
cat "$ev/isolated-content.json"
