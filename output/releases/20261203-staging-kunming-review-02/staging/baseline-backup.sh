#!/usr/bin/env bash
set -euo pipefail
umask 077
release=20261203-staging-kunming-review-02
app=/opt/tcjstory/apps/cocos-zyx
old=20261203-staging-footprints-video-review-01
rr="$app/releases/$release"
prior="$app/releases/$old"
backup="/opt/tcjstory/backups/cocos-zyx-staging-$release"
mkdir -p "$rr" "$backup"
chmod 700 "$rr" "$backup"
cd "$rr"
old_id=sha256:d04d2a08fe2d27363609624f5b1919d541b3035285cada1c8c7f71f6d647ccfb
staging=tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1
prod=tcjstory-cocos-zyx-cocos_zyx_api-1
gateway=tcjstory-dawn-gateway-1
test "$(docker inspect -f '{{.Image}}' "$staging")" = "$old_id"
test "$(docker image inspect -f '{{.Id}}' "cocos-zyx-staging:$old")" = "$old_id"
docker inspect -f '{{.Name}} {{.Id}} {{.Image}}' "$staging" "$prod" "$gateway" > before-runtime.txt
python3 "$prior/release_guard.py" verify --root "$prior/source" --manifest "$prior/server-source.json" > previous-source-verified.json
docker exec -i "$staging" sh -c 'cd /app && sha256sum -c -' < "$prior/expected-runtime.sha256" > previous-running-verified.txt
python3 - "$app/server" "$prior" <<'PY' > shared-checkout-baseline.json
import json,sys,hashlib
from pathlib import Path
shared,prior=map(Path,sys.argv[1:])
m=json.loads((prior/'server-source.json').read_text())['files']
diff=[]; missing=[]; same=[]
for k,v in m.items():
 if not k.startswith('server/'):continue
 p=shared/k[7:]
 if not p.is_file():missing.append(k)
 elif hashlib.sha256(p.read_bytes()).hexdigest()!=v['sha256']:diff.append(k)
 else:same.append(k)
print(json.dumps(dict(sharedCheckout=str(shared),deployedSource=str(prior/'source'),same=len(same),differ=diff,missing=missing)))
PY
install -m600 "$prior/staging-image.override.yml" "$backup/previous.override.yml"
install -m600 "$app/server/docker-compose.staging.yml" "$backup/docker-compose.staging.yml"
install -m600 "$app/server/.env.staging" "$backup/.env.staging"
install -m600 "$app/staging-current-release.json" "$backup/previous-pointer.json"
cp before-runtime.txt "$backup/"
docker save "cocos-zyx-staging:$old" | gzip -2 > "$backup/running-image.tar.gz"
gzip -t "$backup/running-image.tar.gz"
docker cp "$staging:/app/data/game-staging.sqlite" "$backup/rehearsal.sqlite"
chmod 600 "$backup/rehearsal.sqlite"
sha256sum "$backup/running-image.tar.gz" "$backup/rehearsal.sqlite" > backup-baseline.sha256
docker image inspect --format '{{.Id}}' cocos-zyx-staging:20261203-staging-footprints-video-review-01 > dependency-base-id.txt
test "$(cat dependency-base-id.txt)" = sha256:d04d2a08fe2d27363609624f5b1919d541b3035285cada1c8c7f71f6d647ccfb
df -h "$backup"
cat backup-baseline.sha256
