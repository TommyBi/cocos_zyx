set -euo pipefail
cd /opt/tcjstory/apps/cocos-zyx/releases/20261217-production-tasks-02
p=tcjstory-cocos-zyx-cocos_zyx_api-1
s=tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1
g=tcjstory-dawn-gateway-1
cmp production-release-record.json ../../production-current-release.json
cmp staging-release-record.json ../../staging-current-release.json
docker inspect -f '{{.Id}} {{.Image}} {{.Config.Image}}' "$p" "$s" "$g"|cmp - evidence/after-ids
docker inspect -f '{{.Name}} {{.State.Status}} {{.RestartCount}} {{.Image}}' "$p" "$s" "$g"
test "$(docker inspect -f '{{.State.Running}} {{.RestartCount}} {{.State.OOMKilled}}' "$p")" = 'true 0 false'
test "$(docker exec "$p" printenv ENABLE_GM_ROUTES)" = 0
docker exec "$p" sh -c 'cd /app; find src review-config package*.json -type f | LC_ALL=C sort | xargs sha256sum'|cmp - runtime.sha256
docker logs --since "$(docker inspect -f '{{.State.StartedAt}}' "$p")" "$p" 2>&1 |python3 -c 'import sys,re;lines=sys.stdin.readlines();n=sum(1 for s in lines if re.search(r"panic|uncaught|unhandled|fatal|out of memory|SQLITE_CORRUPT|加载失败|TypeError:|ReferenceError:|syntaxerror:|database disk image is malformed| 50[0-9] ",s,re.I));print(dict(lines=len(lines),critical=n));assert n==0'
sha256sum --quiet -c evidence/production-rollback-image.sha256 evidence/rollback.sha256 evidence/encrypted-cutover.sha256
python3 ops/public.py 20 |python3 -c 'import json,sys;r=json.load(sys.stdin);print(r["checkedAt"],"Dawn",r["dawn"],[(x["host"], x["api"], x["schema"]) for x in r["servers"]])'
