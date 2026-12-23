const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

async function verify() {
  const root = '/app/src/footprints-art';
  const base = 'http://127.0.0.1:8080/v1/cocos-zyx/footprints/art';
  const results = {};
  for (const city of ['chongqing-static-v2', 'v4/chongqing', 'v4/chengdu', 'v4/kunming']) {
    const dir = path.join(root, city);
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
    const names = manifest.files ? Object.keys(manifest.files) :
      [manifest.poster, ...manifest.bases.map(layer => layer.file), ...manifest.unlocks.map(item => item.layer.file)];
    let total = 0;
    for (const name of names) {
      const local = fs.readFileSync(path.join(dir, name));
      const expected = manifest.files?.[name]?.sha256 || crypto.createHash('sha256').update(local).digest('hex');
      const response = await fetch(base + '/' + city + '/' + name);
      assert.equal(response.status, 200, name);
      const body = Buffer.from(await response.arrayBuffer());
      assert.equal(body.length, local.length, name);
      assert.equal(crypto.createHash('sha256').update(body).digest('hex'), expected, name);
      total += body.length;
    }
    results[city] = { files: names.length, bytes: total };
  }
  console.log(JSON.stringify({ passed: true, runningLocalFallback: results }, null, 2));
}
verify().catch(error => { console.error(error.message); process.exitCode = 1; });
