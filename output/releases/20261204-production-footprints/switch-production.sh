#!/usr/bin/env bash
set -eEuo pipefail
umask 077
cd "$(dirname "$0")"

app=/opt/tcjstory/apps/cocos-zyx
release=20261204-production-footprints
approved="$app/releases/20261204-staging-footprints-review-01"
backup="/opt/tcjstory/backups/cocos-zyx-production-$release"
base="$app/server/docker-compose.yml"
old_override="$app/releases/20261203-production-kunming/production-image.override.yml"
new_override="$PWD/production-image.override.yml"
old_image=sha256:03225f7dca9584d3a69e4ac87a992fa5d2adc6ba23ced64d51f83547d5072c51
approved_image=sha256:7b4b6549e1237addc6628db9067c662b7ff5fbe7389bda96fbfc3b244ab23492
old_tag=cocos-zyx-production:20261203-production-kunming
stage_tag=cocos-zyx-staging:20261204-staging-footprints-review-01
new_tag="cocos-zyx-production:$release"
service=cocos_zyx_api
production=tcjstory-cocos-zyx-cocos_zyx_api-1
staging=tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1
gateway=tcjstory-dawn-gateway-1
db=/app/data/game.sqlite
url=https://api.tcjstory.cn/v1/cocos-zyx

exec 9>"$app/.production-release.lock"
flock -n 9
test ! -e "$backup/before.sqlite"
cmp -s "$app/production-current-release.json" "$backup/previous-pointer.json"
cmp -s "$base" "$backup/docker-compose.yml"
cmp -s "$old_override" "$backup/previous.override.yml"
cmp -s "$app/server/.env" "$backup/.env"
docker inspect -f '{{.Name}} {{.Id}} {{.Image}}' "$production" "$staging" "$gateway" > before-runtime.txt
diff -u baseline-runtime.txt before-runtime.txt
test "$(docker image inspect -f '{{.Id}}' "$old_tag")" = "$old_image"
test "$(docker image inspect -f '{{.Id}}' "$stage_tag")" = "$approved_image"
sha256sum -c "$backup/running-image.sha256"
python3 - <<'PY'
import json
r=json.load(open('rehearsal-smoke.json'))
assert r['passed'] and r['versions']==[5,15,22,31,32,33,34]
assert r['openingSteps']==[{'round':5,'steps':15},{'round':6,'steps':10}] and r['realV34Gameplay']['actions']>=11
assert r['checkpointResumeAndSettlement'] and r['rankingsVerified'] and r['duplicateChargedOnce']
assert r['footprints']['videoReceipts']['zeroBalanceUnlock'] and r['footprints']['videoReceipts']['oldClientSeesOwnership']
assert {k:len(v) for k,v in r['footprints']['videoIds'].items()}=={'chongqing':10,'chengdu':9,'kunming':7}
assert r['cities']==[
    {'id':'chengdu','admission':50,'decorations':43,'decorationCost':130,'total':180},
    {'id':'chongqing','admission':0,'decorations':48,'decorationCost':110,'total':110},
    {'id':'kunming','admission':50,'decorations':32,'decorationCost':130,'total':180},
]
PY

verify_config() {
    test "$(docker exec "$production" printenv NODE_ENV)" = production
    test "$(docker exec "$production" printenv ENABLE_GM_ROUTES)" = 0
    test "$(docker exec "$production" printenv FOOTPRINTS_CDN)" = 1
    test "$(docker exec "$production" printenv DB_PATH)" = "$db"
    test "$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/app/data"}}{{.Name}}{{end}}{{end}}' "$production")" = tcjstory-cocos-zyx_cocos_zyx_data
}

config_without_image() {
    docker compose -f "$base" -f "$1" config --format json |
        python3 -c 'import json,sys; c=json.load(sys.stdin); del c["services"]["cocos_zyx_api"]["image"]; print(json.dumps(c,sort_keys=True))' |
        sha256sum | cut -d ' ' -f 1
}

verify_config
docker image tag "$approved_image" "$new_tag"
test "$(docker compose -f "$base" -f "$new_override" config --services)" = "$service"
test "$(docker compose -f "$base" -f "$new_override" config --images)" = "$new_tag"
previous_config=$(config_without_image "$old_override")
candidate_config=$(config_without_image "$new_override")
test "$previous_config" = "$candidate_config"
printf '%s\n' "$candidate_config" > compose-config-excluding-image.sha256

rollback() {
    local status=$?
    trap - ERR
    echo 'Production verification failed. Restoring previous container image.' >&2
    if docker compose -f "$base" -f "$old_override" up -d --no-deps --no-build "$service"; then
        for attempt in {1..18}; do
            if [[ "$(docker inspect -f '{{.Image}}' "$production")" == "$old_image" ]] &&
                curl -fsS --max-time 2 "$url/health" > rollback-health.json; then
                echo 'Previous Production image restored and HTTPS healthy.' >&2
                exit "$status"
            fi
            sleep 1
        done
    fi
    echo 'Rollback did not verify.' >&2
    exit "$status"
}

revision=2f7264c6d119b17a3d29adbe5cc6ead2abf9e57b5aac311c6d0cfc823bbcd919
test "$(docker exec "$staging" readlink /app/data/footprints-content/active)" = "$revision.json"
cmp -s "footprints-content/$revision.json" cities.json
docker run --rm --network none -v tcjstory-cocos-zyx_cocos_zyx_data:/data -v "$PWD/footprints-content:/checked:ro" --entrypoint sh "$stage_tag" -eu -c '
  if [ ! -e /data/footprints-content ]; then
    tmp=$(mktemp -d /data/.city-content-XXXXXXXX)
    cp -a /checked/. "$tmp"
    mv -T "$tmp" /data/footprints-content
  fi
  test "$(readlink /data/footprints-content/active)" = "$1.json"
  cmp /data/footprints-content/active /checked/active' sh "$revision"
trap rollback ERR
switch_started=$(date +%s.%N)
docker compose -f "$base" -f "$old_override" stop "$service"
docker cp "$production:$db" "$backup/before.sqlite"
chmod 600 "$backup/before.sqlite"
test ! -e "$backup/after.sqlite"
sha256sum "$backup/before.sqlite" > before.sqlite.sha256
# Migrate the stopped database with the approved image, and verify every old table before serving it.
cp "$backup/before.sqlite" "$backup/after.sqlite"
docker run --rm --network none -v "$backup:/audit" -e NODE_ENV=production --entrypoint node "$stage_tag" -e "require('/app/src/index').start('/audit/after.sqlite').catch(e=>{console.error(e.message);process.exitCode=1})"
docker run --rm --network none -v "$backup:/audit:ro" --entrypoint node "$stage_tag" src/databaseAudit.js /audit/before.sqlite /audit/after.sqlite > db-audit.json
python3 "$approved/verify-tables.py" "$backup/before.sqlite" "$backup/after.sqlite" > table-audit.json
python3 - "$backup/after.sqlite" <<'SQLCHECK'
import sqlite3,sys,json
db=sqlite3.connect('file:'+sys.argv[1]+'?mode=ro',uri=True)
assert db.execute('pragma user_version').fetchone()[0]==17
accounts,stars,beans=db.execute('select count(*),coalesce(sum(stars),0),coalesce(sum(beans),0) from footprint_legacy_benefits').fetchone()
audit=json.load(open('db-audit.json'));assert audit['stars']==stars and audit['returnedBeans']==beans and audit['missingPasses']==0 and audit['integrity']=='ok'
print(json.dumps(dict(beneficiaryAccounts=accounts,stars=stars,refundedBeans=beans)),file=open('legacy-benefits.json','w'))
SQLCHECK
docker run --rm --network none -v tcjstory-cocos-zyx_cocos_zyx_data:/data -v "$backup:/audit:ro" --entrypoint sh "$stage_tag" -eu -c '
    cmp /data/game.sqlite /audit/before.sqlite
    tmp=$(mktemp /data/.migrated-XXXXXXXX)
    cp -p /audit/after.sqlite "$tmp"
    cmp "$tmp" /audit/after.sqlite
    mv -f "$tmp" /data/game.sqlite'
docker compose -f "$base" -f "$new_override" up -d --no-deps --no-build "$service"
for attempt in {1..20}; do
    if curl -fsS --max-time 2 "$url/health" > health.json 2>/dev/null; then break; fi
    sleep 1
done
switch_ended=$(date +%s.%N)
test "$(docker exec "$production" node /app/src/footprints-release.js status | cut -d' ' -f1)" = "$revision"
test "$(docker exec "$production" sha256sum /app/data/footprints-content/active | cut -d' ' -f1)" = "$revision"
python3 - <<'PY'
import json
x=json.load(open('health.json'))['data']
assert x['ok'] and x['apiVersion']==43 and x['schemaVersion']==17
assert {'top-space-rise-v34','footprints-v4'}.issubset(x['capabilities'])
PY
test "$(docker inspect -f '{{.Image}}' "$production")" = "$approved_image"
verify_config
cmp -s "$app/server/.env" "$backup/.env"
docker exec -i "$production" sh -c 'cd /app && sha256sum -c -' < "$approved/expected-runtime.sha256" > actual-runtime-verified.txt
docker exec -i "$production" node - < verify-running-fallback.cjs > running-fallback.json
docker exec -i "$production" node - > live-pricing.json <<'JS'
const assert = require('node:assert/strict');
const { prepareCities } = require('/app/src/footprints-cities');
const { published } = prepareCities();
const summary = ['chongqing','chengdu','kunming'].map(id => {
    const city = published.get(id);
    const decorationCost = city.unlocks.reduce((total, offer) => total + offer.beanCost, 0);
    return { id, admission: city.entryCost, decorations: city.unlocks.length,
        decorationCost, total: city.entryCost + decorationCost };
});
assert.deepEqual(summary,[
    { id:'chongqing',admission:0,decorations:48,decorationCost:110,total:110 },
    { id:'chengdu',admission:50,decorations:43,decorationCost:130,total:180 },
    { id:'kunming',admission:50,decorations:32,decorationCost:130,total:180 },
]);
const legacy=prepareCities(undefined,{videoPricing:false}).published;
const expected={"chongqing": ["bench-cat", "bus-stop-sign", "balcony-laundry", "metro-wayfinding", "restaurant-food-rack", "shop-lantern-left", "lantern-upper-right", "lantern-lower-middle", "lantern-lower-right", "airplane"], "chengdu": ["opera-tea-back", "park-wayfinding", "opera-lanterns", "west-plaza-walkers", "shrine-gate-visitors", "jinli-distant-walkers", "shop-browsers", "shrine-backpacker", "pink-city-tree"], "kunming": ["winter-gulls", "noodle-lamp", "camellia", "station-clock", "uphill-walkers", "cuihu-listener", "noodle-stools"]};
for (const [id, ids] of Object.entries(expected)) {
    assert.deepEqual(published.get(id).unlocks.filter(offer=>offer.unlockMethod==='video').map(o=>o.id),ids);
    assert.ok(legacy.get(id).unlocks.every(o=>o.unlockMethod==='beans' && o.beanCost>0));
}
console.log(JSON.stringify(summary,null,2));
JS

test "$(curl -sS -o auth.json -w '%{http_code}' --max-time 8 "$url/games/active")" = 401
test "$(curl -sS -D footprints-headers.txt -o footprints-auth.json -w '%{http_code}' --max-time 8 "$url/footprints")" = 401
test "$(tr -d '\r' < footprints-headers.txt | awk 'tolower($1)=="x-footprints-revision:" {print $2}')" = "$revision"
for route in profile reset footprints/cities/chengdu/reset; do
    test "$(curl -sS -X POST -o "gm-${route//\//-}.json" -w '%{http_code}' --max-time 8 "$url/debug/$route")" = 404
done

python3 - "$approved" "$url" <<'PY'
import hashlib,json,sys
from pathlib import Path
from urllib.request import urlopen
approved=Path(sys.argv[1])/'source/server/src/footprints-art/v4'
evidence=[]
for city in ('chongqing','chengdu','kunming'):
    d=json.loads((approved/city/'manifest.json').read_text())
    for name in (d['window']['file'],d['blur']):
        uri=f'{sys.argv[2]}/footprints/art/v4/{city}/{name}'
        with urlopen(uri,timeout=8) as resp:
            data=resp.read()
            expected=d['files'][name]
            digest=hashlib.sha256(data).hexdigest()
            assert resp.status==200 and len(data)==expected['bytes'] and digest==expected['sha256']
            evidence.append({'url':uri,'status':resp.status,'bytes':len(data),'sha256':digest})
Path('https-assets.json').write_text(json.dumps(evidence,indent=2)+'\n')
PY

docker inspect -f '{{.Name}} {{.Id}} {{.Image}}' "$production" "$staging" "$gateway" > after-runtime.txt
diff -u <(tail -n 2 before-runtime.txt) <(tail -n 2 after-runtime.txt)
curl -fsS --max-time 8 https://staging-api.tcjstory.cn/v1/cocos-zyx/health > staging-health.json
curl -fsS --max-time 8 https://api.tcjstory.cn/health > dawn-health.json
python3 - "$switch_started" "$switch_ended" <<'PY'
import json,sys
from pathlib import Path
assert json.load(open('staging-health.json'))['data']['apiVersion']==43
assert json.load(open('dawn-health.json'))['ok']
Path('switch-seconds.txt').write_text(str(round(float(sys.argv[2])-float(sys.argv[1]),2))+'\n')
PY
date -u +%Y-%m-%dT%H:%M:%SZ > released-at.txt
trap - ERR
printf 'Production verified. Backup: %s\n' "$backup"
