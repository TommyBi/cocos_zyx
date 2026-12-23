#!/usr/bin/env bash
set -euo pipefail
umask 077

release=20261120-production-api26
app=/opt/tcjstory/apps/cocos-zyx
candidate="$app/releases/$release"
backup="/opt/tcjstory/backups/cocos-zyx-production-$release"
base="$app/server/docker-compose.yml"
old_config="$app/releases/20261118-production-api20-135431/production-image.override.yml"
new_config="$candidate/production-image.override.yml"
service=cocos_zyx_api
container=tcjstory-cocos-zyx-cocos_zyx_api-1
staging=tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1
gateway=tcjstory-dawn-gateway-1
old_image=sha256:2406aca78d8d7c67acd454af7f4d8a5a480ee6809fc99c9410b1e7d420c81f3f
new_image=sha256:f38d0176811c5c9c1bab124dd219f8e6416754bcf6981b319f46b4049abff635
image_ref="cocos-zyx-production:$release"
rollback_ref="cocos-zyx-production-rollback:$release"
staging_source="$app/releases/20261119-staging-v21-review-05/server"
health_url=https://api.tcjstory.cn/v1/cocos-zyx/health

test "$(docker inspect -f '{{.Id}}' "$container")" = 3604c503cac9481344a39fa52c827a8b228fec018cbf31681e97e9a53eab9e83
test "$(docker inspect -f '{{.Image}}' "$container")" = "$old_image"
test "$(docker inspect -f '{{.Id}}' "$staging")" = f112ba1619922c1a2e37e4650a1c7cba819998491cc6bd959f278fd3e4e9b42b
test "$(docker inspect -f '{{.Image}}' "$staging")" = "$new_image"
test "$(docker inspect -f '{{.Id}}' "$gateway")" = 543926df457e8f554209645374d80ead5dc8eeb9dba72789dc7f946486545e32
test "$(docker exec "$container" printenv NODE_ENV)" = production
test "$(docker exec "$container" printenv ENABLE_GM_ROUTES)" = 0
test "$(docker exec "$container" printenv DB_PATH)" = /app/data/game.sqlite
test -s "$old_config"
test -s "$app/server/.env"
test ! -e "$candidate"
test ! -e "$backup"

mkdir -p "$candidate"
cp -a "$staging_source" "$candidate/server"
test ! -e "$candidate/server/.env"
test ! -e "$candidate/server/data"
test ! -e "$candidate/server/node_modules"
cat > "$candidate/expected-runtime.sha256" <<'EOF'
1fab771b371199d858cf1c5025cbbdaddb31a2dc89a409a71e3d263665ac3cb9  package.json
97ac8dac2247972c8be80714eeed54a63e2822b3e07290fbe324d161c7544868  package-lock.json
e3dcf9efd8786224fcbddfbb3aace481ddcc8c5cce79f5638afd5b143ef60d97  src/boardEngine.js
0d7f91cc058f19d9fb85e4ddf5750e59deeff34f47ee005264d5fa59992bb009  src/databaseAudit.js
09d2ed5a2c9a2898b591697e34d4ca671cc57d29c43dc8fa9949c6ce534ae4e0  src/defaultNickname.js
7b751c2ba528afbd1d8bfeb706154729536d92ec75246a4c6de59e608eb365e7  src/economyConfig.js
ab3c49c78299b3cf7aecda95fa2d9277969e80893be58e4c630e1b2a446693e4  src/exportRisk.js
a2144e24578226532f031e114f5966ac705a92f0c6aed26d49ef74fab1698546  src/gameEngine.js
2d7c8a772b62f4dfd49c83f3e49ad2794a93e4c06688330eebb2c2124d01e1b3  src/index.js
168e519405319982ebf8cba2295b29af3a5b0261d8a2ceee155c19ca8af998c3  src/replayBoardEngine.js
c26834a21f4aba81ede6c2c4110a926c858909edd4f5b36a6b211d77ee84f1df  src/replayService.js
16c8984728cbd1dcc27c4671e68438a612b65828b8acaaad8d58b152a5390548  src/replayWorker.js
50974f175b5c304efa315b4633b181f619a1a87d41ea30253161532eb19e890b  src/resetProgress.js
0b9e0d1e784550a0aa5e44361c1ec8394638247bddd296c0123ae9989c3fdbe6  src/rewardSecurity.js
751042e7f73ede81dbfed67e266366dadc9c92bfd36bf2ba124149953ec6cc7f  src/riskControl.js
170cd4ea68348cecf31319c28f7cf0237b125ea912d6136e1a7db5a0f7834cab  src/roundProgress.js
fa7915b2ca0166ad190238fc3cf9cfda9fa0443abee24cce196e6e263f50f100  src/schema.js
1b6cf373ef2ee3ff2fad6e66e1061c4384909cf7d612427cae8f21d3929fb6ed  src/wechatAuth.js
EOF
(cd "$candidate/server" && sha256sum -c "$candidate/expected-runtime.sha256")
docker exec "$staging" sh -c 'cd /app && sha256sum package.json package-lock.json src/*.js' > "$candidate/staging-runtime.sha256"
diff -u "$candidate/expected-runtime.sha256" "$candidate/staging-runtime.sha256"

cat > "$new_config" <<EOF
services:
  cocos_zyx_api:
    image: $image_ref
    build:
      context: $candidate/server
    environment:
      NODE_ENV: production
      ENABLE_GM_ROUTES: "0"
EOF
docker tag "$new_image" "$image_ref"
docker tag "$old_image" "$rollback_ref"
test "$(docker image inspect "$image_ref" --format '{{.Id}}')" = "$new_image"
test "$(docker compose -f "$base" -f "$new_config" config --services)" = "$service"

mkdir "$backup"
docker inspect -f '{{.Name}} {{.Id}} {{.Image}}' "$container" "$staging" "$gateway" > "$backup/before-runtime.txt"
cp "$old_config" "$backup/previous.override.yml"
cp "$base" "$backup/docker-compose.yml"
install -m 600 "$app/server/.env" "$backup/.env"
if test -f "$app/production-current-release.json"; then
  cp "$app/production-current-release.json" "$backup/previous-pointer.json"
fi
echo "Saving the previous production image"
docker save "$rollback_ref" | gzip -1 > "$backup/previous-image.tar.gz"
gzip -t "$backup/previous-image.tar.gz"

echo "Rehearsing migration on a live database copy"
mkdir "$backup/rehearsal"
docker cp "$container:/app/data/game.sqlite" "$backup/rehearsal/before.sqlite"
chmod 600 "$backup/rehearsal/before.sqlite"
docker run --rm -i --network none -v "$backup/rehearsal:/audit:ro" --entrypoint node "$image_ref" - <<'NODE' | tee "$backup/migration-rehearsal.json"
const fs = require('fs');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { migrateSchema } = require('./src/schema');
function summarize(db) {
  const query = sql => db.exec(sql)[0]?.values || [];
  assert.deepEqual(query('PRAGMA integrity_check'), [['ok']]);
  const schema = query("SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL ORDER BY type, name");
  const tables = Object.fromEntries(schema.filter(([type]) => type === 'table').map(([, name]) => {
    const rows = query('SELECT * FROM "' + name.replace(/"/g, '""') + '"').map(row => JSON.stringify(row)).sort();
    return [name, { rows: rows.length, sha256: createHash('sha256').update(JSON.stringify(rows)).digest('hex') }];
  }));
  return {
    schemaHash: createHash('sha256').update(JSON.stringify(schema)).digest('hex'),
    tables, userVersion: query('PRAGMA user_version')[0][0],
  };
}
require('sql.js')().then(SQL => {
  const db = new SQL.Database(fs.readFileSync('/audit/before.sqlite'));
  const before = summarize(db);
  migrateSchema(db);
  const after = summarize(db);
  const changed = [];
  if (before.schemaHash !== after.schemaHash || before.userVersion !== after.userVersion) changed.push('schema');
  for (const name of Object.keys(before.tables)) {
    if (JSON.stringify(before.tables[name]) !== JSON.stringify(after.tables[name])) changed.push(name);
  }
  if (changed.length) {
    console.error(JSON.stringify({ preserved: false, changed }));
    process.exit(1);
  }
  console.log(JSON.stringify({ preserved: true, tables: after.tables, schemaVersion: after.userVersion }));
}).catch(error => { console.error(error.message); process.exit(1); });
NODE
grep -q '"preserved":true' "$backup/migration-rehearsal.json"

rollback() {
  echo 'Production switch failed. Restoring the previous image without touching the database.' >&2
  docker compose -f "$base" -f "$old_config" up -d --no-deps --no-build "$service" || true
}
trap rollback ERR
echo "Stopping production for a consistent snapshot"
started=$(date +%s.%N)
docker compose -f "$base" -f "$old_config" stop "$service"
docker cp "$container:/app/data/game.sqlite" "$backup/before.sqlite"
chmod 600 "$backup/before.sqlite"
sha256sum "$backup/before.sqlite" > "$backup/before.sqlite.sha256"
docker compose -f "$base" -f "$new_config" up -d --no-deps --no-build "$service"
for attempt in $(seq 1 20); do
  if curl -fsS --max-time 3 "$health_url" > "$backup/health.json" &&
     grep -q '"apiVersion":26' "$backup/health.json" &&
     grep -q 'short-opening-v21' "$backup/health.json"; then
    break
  fi
  sleep 1
done
grep -q '"apiVersion":26' "$backup/health.json"
ended=$(date +%s.%N)
python3 - <<PY > "$backup/switch-seconds.txt"
print(round($ended - $started, 2))
PY
test "$(docker exec "$container" printenv NODE_ENV)" = production
test "$(docker exec "$container" printenv ENABLE_GM_ROUTES)" = 0
test "$(docker exec "$container" printenv DB_PATH)" = /app/data/game.sqlite
test "$(docker inspect -f '{{.Image}}' "$container")" = "$new_image"
docker exec "$container" sh -c 'cd /app && sha256sum package.json package-lock.json src/*.js' > "$backup/actual-runtime.sha256"
diff -u "$candidate/expected-runtime.sha256" "$backup/actual-runtime.sha256"
docker inspect -f '{{.Name}} {{.Id}} {{.Image}}' "$container" "$staging" "$gateway" > "$backup/after-runtime.txt"
diff -u <(tail -n 2 "$backup/before-runtime.txt") <(tail -n 2 "$backup/after-runtime.txt")
trap - ERR
echo "SWITCH_OK $(cat "$backup/switch-seconds.txt")"
cat "$backup/health.json"
echo
