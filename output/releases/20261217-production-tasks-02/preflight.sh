set -euo pipefail
cd /opt/tcjstory/apps/cocos-zyx
test ! -e releases/20261217-production-tasks-02
test ! -e /opt/tcjstory/backups/cocos-zyx-20261217-production-tasks-02
p=tcjstory-cocos-zyx-cocos_zyx_api-1
s=tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1
docker inspect -f '{{.Id}} {{.Image}} {{.Config.Image}}' "$p" "$s" tcjstory-dawn-gateway-1
sha256sum production-current-release.json staging-current-release.json server/docker-compose.yml releases/20261217-production-tasks-01/production-image.override.yml
(cd server;find src package*.json Dockerfile docker-compose.staging.yml -type f|LC_ALL=C sort|xargs sha256sum)
echo END
for c in "$p" "$s";do
 docker exec "$c" sh -c 'cd /app; find src review-config package*.json -type f|LC_ALL=C sort|xargs sha256sum'
 echo END
done
test "$(docker inspect -f '{{.State.Running}} {{.RestartCount}}' "$p")" = 'true 0'
test "$(docker inspect -f '{{.State.Running}} {{.RestartCount}}' "$s")" = 'true 0'
docker exec "$p" node --version
docker exec "$s" node --version
docker exec "$p" cat /app/data/footprints-content/active|sha256sum
cat releases/20261217-staging-tasks-02b/evidence/prior-image.sha256
sha256sum -c releases/20261217-staging-tasks-02b/evidence/prior-image.sha256
df -h . | tail -1
