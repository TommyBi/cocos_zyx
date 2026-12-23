set -euo pipefail
umask 077
cd /opt/tcjstory/apps/cocos-zyx/releases/20261217-staging-tasks-02b
exec 9>../../.staging-release.lock
flock -n 9
grep 'current-release.json$' preflight.txt | (cd ../..; sha256sum -c -)
docker inspect -f '{{.Id}} {{.Image}} {{.Config.Image}}' tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1 | cmp - evidence/switched
{ docker inspect -f '{{.Id}} {{.Image}}' tcjstory-cocos-zyx-cocos_zyx_api-1 tcjstory-dawn-gateway-1;sha256sum /opt/tcjstory/apps/cocos-zyx/production-current-release.json; }|cmp - evidence/others-before
sha256sum --quiet -c files.sha256
echo "$1  staging-release-record.json" | sha256sum -c -
cp staging-release-record.json ../../.staging-current-02b
mv ../../.staging-current-02b ../../staging-current-release.json
