set -euo pipefail
umask 077
img=sha256:56213e52038f3e0c196b831c32d0454918ef7d2df82d9befea3671eb8471707b
docker run --rm --network none --read-only --tmpfs /tmp:rw,nosuid,nodev,size=128m -e NODE_ENV=development -e ALLOW_GUEST_ACCOUNTS=1 -e ENABLE_GM_ROUTES=0 -e DB_PATH=/tmp/intro.sqlite -v "$PWD/ops/intro-accept.cjs:/probe/intro.cjs:ro" --entrypoint node "$img" /probe/intro.cjs > "evidence/intro-$1.log" 2>&1
grep '"passed":true' "evidence/intro-$1.log" > "evidence/intro-$1.json"
python3 - "$1" <<'END'
import json,sys
r=json.load(open('evidence/intro-'+sys.argv[1]+'.json'))
assert r['passed'] and r['isolated'] and r['thirdLevelPreview']
assert [(t['level'],t['total'],t['layers'],t['beans'],t['duplicateSafe']) for t in r['results']]==[(1,9,2,2,True),(2,18,3,2,True)]
END
