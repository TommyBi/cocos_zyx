#!/bin/bash
set -euo pipefail
umask 077
cd /opt/tcjstory/apps/cocos-zyx/releases/20261217-production-tasks-01
b=/opt/tcjstory/backups/cocos-zyx-20261217-production-tasks-01/production
ev=$PWD/evidence
age=/opt/tcjstory/ops/chloe-rollback/age
test "$(sha256sum "$age" | cut -d' ' -f1)" = 6626cb0c408c915ed7a0142e07a372407b7026acc851ae9850bdfed17f5707af
test ! -e "$b/rollback.tar.gz.age"
sha256sum --quiet -c inputs.sha256
(cd "$b"; sha256sum --quiet -c "$ev/backup-content.sha256")
cmp "$b/.env" ../../server/.env
tar -czf - -C "$b" before.sqlite .env docker-compose.yml production-image.override.yml production-current-release.json footprints-content | "$age" -R ops/recipient.pub -o "$b/rollback.tar.gz.age"
sha256sum "$b/rollback.tar.gz.age" |tee evidence/rollback.sha256
