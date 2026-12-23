const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { artRoot, readContentSource } = require('../src/footprints-cities');
const { activate, activeRevision, cdnRoot, digest, encode } = require('../src/footprints-release');

test('CDN 首发逐图核对，新增城市只核对新增资源，读回失败保留原版本', async t => {
  const store = fs.mkdtempSync(path.join(os.tmpdir(), 'footprints-cdn-'));
  const oldCdn = process.env.FOOTPRINTS_CDN;
  process.env.FOOTPRINTS_CDN = '1';
  t.after(() => {
    fs.rmSync(store, { recursive: true, force: true });
    if (oldCdn === undefined) delete process.env.FOOTPRINTS_CDN;
    else process.env.FOOTPRINTS_CDN = oldCdn;
  });
  const reads = [];
  let corrupt = false;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.ok(url.startsWith(cdnRoot + '/'));
    assert.match(options.headers.Referer, /^https:\/\/servicewechat\.com\/.+\/page-frame\.html$/);
    const [id, file] = url.slice(cdnRoot.length + 1).split('/');
    reads.push(id + '/' + file);
    return { ok: true, arrayBuffer: async () => corrupt ? Buffer.from('bad') : fs.readFileSync(path.join(artRoot, id === 'fixture-city' ? 'kunming' : id, file)) };
  });
  const source = readContentSource();
  const bytes = encode(source);
  await activate(store, bytes, digest(bytes));
  assert.equal(reads.length, source.cities.filter(c => !c.trialOnly).reduce((sum, c) => sum + Object.keys(c.art.files).length, 0));
  reads.length = 0;
  const extra = { ...source.cities.find(c => c.id === 'kunming'), id: 'fixture-city', name: '新站' };
  source.cities.push(extra);
  source.towns[extra.region] += ' 新站';
  const update = encode(source);
  corrupt = true;
  await assert.rejects(activate(store, update, digest(update)), /资源校验失败/);
  assert.equal(activeRevision(store), digest(bytes));
  corrupt = false;
  reads.length = 0;
  await activate(store, update, digest(update));
  assert.deepEqual(reads.sort(), Object.keys(extra.art.files).map(file => 'fixture-city/' + file).sort());

  // Two publishers prepared against the same four-city version. Only one may replace it.
  const candidates = ['A', 'B'].map(caption => {
    const changed = structuredClone(source);
    changed.cities.at(-1).caption = caption;
    return encode(changed);
  });
  const results = await Promise.allSettled(candidates.map(candidate => activate(store, candidate, digest(candidate))));
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  const losing = results.find(r => r.status === 'rejected');
  assert.match(losing.reason.message, /版本在资源核对期间已改变/);
  assert.equal(activeRevision(store), digest(candidates[results.findIndex(r => r.status === 'fulfilled')]));
});
