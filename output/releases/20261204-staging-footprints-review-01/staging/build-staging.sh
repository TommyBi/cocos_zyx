#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")"
img=cocos-zyx-staging:20261204-staging-footprints-review-01
base=cocos-zyx-staging:20261203-staging-kunming-review-02
staging=tcjstory-cocos-zyx-staging-cocos_zyx_api_staging-1
backup=/opt/tcjstory/backups/cocos-zyx-staging-20261204-staging-footprints-review-01
test "$(docker image inspect -f '{{.Id}}' "$base")" = "$(cat dependency-base-id.txt)"
sha256sum -c backend-package.sha256
mkdir -p source
tar -xzf backend-candidate.tar.gz -C source
python3 release_guard.py verify --root source --manifest server-source.json | tee server-verified.json
python3 audit-sqlite.py "$backup/rehearsal.sqlite" > rehearsal-database.json
for rt in "$staging" ; do
  for file in package.json package-lock.json review-config/difficulty-v32.json review-config/difficulty-v33.json; do
    expected=$(awk -v key="$file" '$2 == key {print $1}' expected-runtime.sha256)
    test "$(docker exec "$rt" sha256sum "/app/$file" | cut -d' ' -f1)" = "$expected"
  done
done
docker build --pull=false -f Dockerfile.release -t "$img" source
docker image inspect -f '{{.Id}}' "$img" > image-id.txt
docker run --rm -i --network none --entrypoint sh "$img" -c 'cd /app && sha256sum -c -' < expected-runtime.sha256 > image-runtime-verified.txt
awk '$2 ~ /^src\// {print $2}' expected-runtime.sha256 | LC_ALL=C sort > expected-source-files.txt
docker run --rm --network none --entrypoint sh "$img" -c 'cd /app && find src -type f' | LC_ALL=C sort > image-source-files.txt
diff -u expected-source-files.txt image-source-files.txt
docker run --rm --network none --entrypoint node "$img" -v > image-environment.txt
docker run --rm --network none -e NODE_ENV=test -v "$PWD/source/server/test:/app/test:ro" -v "$PWD/source/scripts/fixtures:/scripts/fixtures:ro" --entrypoint sh "$img" -c 'mkdir -p /server && ln -s /app/src /server/src && npm test' > image-tests.log 2>&1
grep -Eq '^(# fail |ℹ fail )0$' image-tests.log
grep -Eq '^(# pass |ℹ pass )105$' image-tests.log
docker run --rm --network none -v "$backup:/audit:ro" --entrypoint node "$img" src/databaseAudit.js /audit/rehearsal.sqlite > rehearsal-migration.json
docker run --rm --network none -v "$backup:/audit:ro" -v "$PWD/check-staging-checkpoints.cjs:/app/check-replay.cjs:ro" --entrypoint node "$img" /app/check-replay.cjs > legacy-checkpoints.json
tail -9 image-tests.log
