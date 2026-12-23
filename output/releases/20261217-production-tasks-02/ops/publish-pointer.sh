#!/bin/bash
set -euo pipefail
umask 077
app=/opt/tcjstory/apps/cocos-zyx
rel=20261217-production-tasks-02
cd "$app/releases/$rel"
exec 9>"$app/.production-release.lock";flock -n 9
exec 8>"$app/.staging-release.lock";flock -n 8
b=/opt/tcjstory/backups/cocos-zyx-$rel/production
from=/opt/tcjstory/backups/cocos-zyx-20261217-staging-tasks-02b/staging/image.tar.gz
sha256sum --quiet -c inputs.sha256
sha256sum --quiet -c switch.sha256
sha256sum --quiet -c record.sha256
sha256sum --quiet -c evidence/{rollback,encrypted-cutover,cutover}.sha256
(cd "$app"; sha256sum --quiet -c "releases/$rel/initial-state.sha256")
svc=tcjstory-cocos-zyx-cocos_zyx_api-1
stage=tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1
docker inspect -f '{{.Id}} {{.Image}} {{.Config.Image}}' "$svc" "$stage" tcjstory-dawn-gateway-1 | cmp - evidence/after-ids
test "$(docker inspect -f '{{.State.Running}} {{.RestartCount}}' "$svc")" = 'true 0'
test "$(docker inspect -f '{{.Image}}' "$svc")" = "$(docker inspect -f '{{.Image}}' "$stage")"
docker exec "$svc" sh -c 'cd /app; find src review-config package*.json -type f | LC_ALL=C sort | xargs sha256sum'|cmp - runtime.sha256
test "$(docker exec "$svc" printenv ENABLE_GM_ROUTES)" = 0
docker exec "$svc" cat /app/data/footprints-content/active |cmp - cities.json
if test ! -e "$b/image.tar.gz";then cp --reflink=auto "$from" "$b/image.tar.gz";fi
sha256sum "$b/image.tar.gz" >evidence/production-rollback-image.sha256
test "$(cut -d' ' -f1 evidence/production-rollback-image.sha256)" = bec286d712089f441700f32b79c8bf92018cdd246c7b71bf942fa1b479fc2d64
gzip -t "$b/image.tar.gz"
tar -xzOf "$b/image.tar.gz" index.json |python3 -c 'import json,sys;a=json.load(sys.stdin);assert [row["digest"] for row in a["manifests"]]==["sha256:a309716e675b94417ebd74b9e3822519449d7eb64a29e487fc98c9a92c341d18"]'
priorid=a309716e675b94417ebd74b9e3822519449d7eb64a29e487fc98c9a92c341d18
test "$(tar -xzOf "$b/image.tar.gz" "blobs/sha256/$priorid" |sha256sum |cut -d' ' -f1)" = "$priorid"
python3 ops/public.py 20 >public-confirmed.json
python3 - <<'PY'
import json,hashlib,pathlib
r=json.load(open("production-release-record.json"))
assert r["approvedClientVersion"]=="2026.12.17.02"
assert list(pathlib.Path("evidence/after-ids").read_text().splitlines()[0].split())==[r["container"],r["image"],r["imageRef"]]
for k in ("backup","cutoverBackup","backupImage"):
 assert hashlib.sha256(pathlib.Path(r[k]).read_bytes()).hexdigest()==r[k+"Sha256"]
PY
cp production-release-record.json "$app/.$rel.current"
mv "$app/.$rel.current" "$app/production-current-release.json"
cmp production-release-record.json "$app/production-current-release.json"
sha256sum "$app/production-current-release.json" "$app/staging-current-release.json"
