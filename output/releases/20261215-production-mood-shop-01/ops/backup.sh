#!/usr/bin/env bash
set -euo pipefail
umask 077
cd /opt/tcjstory/apps/cocos-zyx/releases/20261215-production-mood-shop-01
app=/opt/tcjstory/apps/cocos-zyx
vol=/var/lib/docker/volumes/tcjstory-cocos-zyx_cocos_zyx_data/_data
age=/opt/tcjstory/ops/chloe-rollback/age
test "$(sha256sum "$age" | cut -d' ' -f1)" = 6626cb0c408c915ed7a0142e07a372407b7026acc851ae9850bdfed17f5707af
sha256sum -c rehearsal.sha256 >/dev/null
test ! -e rollback.tar.gz.age
test "$(docker inspect -f '{{.Id}}' tcjstory-cocos-zyx-cocos_zyx_api-1)" = f1a2fb318480958c75f58ab124c47d5985420069dd79131c53a92d45d70ad6e7
cmp cities.json "$vol/footprints-content/active"
work=$(mktemp -d "$app/.backup-XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
cp -p "$vol/game.sqlite" "$work/game.sqlite"
cp -a "$vol/footprints-content" "$work/"
cp -p "$app/server/.env" "$app/server/docker-compose.yml" "$app/production-current-release.json" "$app/releases/20261210-shanghai-live-r05/production-image.override.yml" "$work/"
python3 - "$work/game.sqlite" <<'PY'
import sqlite3,sys
d=sqlite3.connect("file:"+sys.argv[1]+"?mode=ro&immutable=1",uri=True)
assert d.execute('pragma integrity_check').fetchone()==('ok',)
assert d.execute('pragma user_version').fetchone()==(17,)
PY
(cd "$work" && sha256sum game.sqlite footprints-content/active > checksums.sha256)
cp "$work/checksums.sha256" evidence/backup-content.sha256
tar -czf - -C "$work" . | "$age" -R ops/recipient.pub -o rollback.tar.gz.age
sha256sum rollback.tar.gz.age > evidence/rollback.sha256
