set -euo pipefail
app=/opt/tcjstory/apps/cocos-zyx
rel=20261217-staging-tasks-01
svc=tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1
cd "$app/releases/$rel"
cmp staging-release-record.json "$app/staging-current-release.json"
grep 'production-current-release.json$' preflight.txt | (cd "$app"; sha256sum -c -)
{ docker inspect -f '{{.Id}} {{.Image}}' tcjstory-cocos-zyx-cocos_zyx_api-1 tcjstory-dawn-gateway-1; sha256sum "$app/production-current-release.json"; } | cmp - evidence/others-before
docker inspect -f '{{.Id}} {{.Image}} {{.Config.Image}}' "$svc" | cmp - evidence/switched
docker exec -i "$svc" sh -c 'cd /app; sha256sum -cs -' < candidate/runtime.sha256
docker exec "$svc" cat /app/data/footprints-content/active | cmp - cities.json
test "$(docker exec "$svc" printenv ENABLE_GM_ROUTES)" = 0
docker exec "$svc" sh -c "cd /app; find src review-config package*.json -type f | LC_ALL=C sort | xargs sha256sum" | cmp - candidate/runtime.sha256
echo 'Verified Staging runtime, city snapshot, GM isolation and Production/gateway identity'
for url in staging-api api;do
 curl -fsS --max-time 15 https://$url.tcjstory.cn/v1/cocos-zyx/health | python3 -c 'import json,sys; d=json.load(sys.stdin)["data"];st=sys.argv[1]=="staging-api"; assert d["ok"] and (d["apiVersion"],d["schemaVersion"])==((44,20) if st else (43,18)) and ("tasks-v1" in d["capabilities"])==st and "night-layers-v1" in d["capabilities"]; print(sys.argv[1],d["apiVersion"],d["schemaVersion"],d["checkedAt"])' "$url"
done
curl -fsS --max-time 15 -o /dev/null -w 'shared health %{http_code}\n' https://api.tcjstory.cn/health
