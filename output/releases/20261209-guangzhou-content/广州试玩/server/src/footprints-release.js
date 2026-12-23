const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { artRoot, readContentSource, validateContent } = require('./footprints-cities');

const cdnRoot = 'https://cdn.tcjstory.cn/cocos-zyx/footprints/v4';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const encode = content => Buffer.from(JSON.stringify(content) + '\n');
const revisionPattern = /^[a-f0-9]{64}$/;

function storePath() {
  return process.env.FOOTPRINTS_CONTENT_DIR ? path.resolve(process.env.FOOTPRINTS_CONTENT_DIR) : null;
}

function activeRevision(store) {
  let target;
  try { target = fs.readlinkSync(path.join(store, 'active')); }
  catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
  assert.match(target, /^[a-f0-9]{64}\.json$/, '足迹版本指针无效');
  return target.slice(0, -5);
}

function decode(bytes, revision) {
  assert.match(revision, revisionPattern);
  assert.equal(digest(bytes), revision, '足迹内容与冻结摘要不符');
  const content = JSON.parse(bytes);
  validateContent(content);
  return content;
}

function readRelease(store, revision) {
  assert.match(revision, revisionPattern);
  return decode(fs.readFileSync(path.join(store, revision + '.json')), revision);
}

async function verifyAssets(content, verifiedCdnCities) {
  const verified = new Map(verifiedCdnCities.map(city => [city.id, city.art.files]));
  for (const city of content.cities) {
    for (const [file, metadata] of Object.entries(city.art.files)) {
      let bytes;
      if (process.env.FOOTPRINTS_CDN === '1' && !city.trialOnly) {
        const prior = verified.get(city.id)?.[file];
        if (prior?.sha256 === metadata.sha256 && prior.bytes === metadata.bytes) continue;
        const url = cdnRoot + '/' + city.id + '/' + file;
        const response = await fetch(url, { headers: { Referer: 'https://servicewechat.com/wxdc39c78bfd045896/0/page-frame.html' },
          signal: AbortSignal.timeout(20000) });
        if (!response.ok) throw new Error('足迹 CDN 返回 ' + response.status + '：' + url);
        bytes = Buffer.from(await response.arrayBuffer());
      } else {
        bytes = fs.readFileSync(path.join(process.env.FOOTPRINTS_ART_DIR || artRoot, city.id, file));
      }
      assert.ok(bytes.length === metadata.bytes && digest(bytes) === metadata.sha256, '足迹资源校验失败：' + city.id + '/' + file);
    }
  }
}

function archive(store, bytes) {
  const revision = digest(bytes);
  const target = path.join(store, revision + '.json');
  if (fs.existsSync(target)) {
    assert.equal(digest(fs.readFileSync(target)), revision, '已归档城市版本损坏');
  } else {
    const temp = path.join(store, randomUUID() + '.tmp');
    try {
      fs.writeFileSync(temp, bytes, { flag: 'wx' });
      fs.renameSync(temp, target);
    } finally { fs.rmSync(temp, { force: true }); }
  }
}

function preserveIds(previous, next) {
  const cities = new Map(next.cities.map(city => [city.id, city]));
  for (const old of previous.cities.filter(city => !city.trialOnly)) {
    const city = cities.get(old.id);
    assert.ok(city && !city.trialOnly, '缺少已发布城市：' + old.id);
    const elements = new Set(city.order);
    assert.ok(old.order.every(id => elements.has(id)), '缺少已发布装饰：' + old.id);
  }
}

async function activate(store, bytes, revision, rollback = false) {
  const next = decode(bytes, revision);
  const before = activeRevision(store);
  let previous;
  let verifiedCities = [];
  if (rollback) {
    readRelease(store, revision);
  } else {
    previous = before ? readRelease(store, before) : readContentSource();
    preserveIds(previous, next);
    if (before && process.env.FOOTPRINTS_CDN === '1' && fs.existsSync(path.join(store, before + '.cdn-ok'))) {
      verifiedCities = previous.cities.filter(city => !city.trialOnly);
    }
  }
  await verifyAssets(next, verifiedCities);
  fs.mkdirSync(store, { recursive: true });
  // Serialize the short commit after downloads. A slow publisher cannot overwrite a newer activation.
  const lock = path.join(store, 'activate.lock');
  fs.mkdirSync(lock);
  const pointer = path.join(store, randomUUID() + '.link');
  try {
    const current = activeRevision(store);
    assert.ok(current === before || current === revision, '内容版本在资源核对期间已改变，请重新核对');
    if (!current && previous) archive(store, encode(previous));
    archive(store, bytes);
    if (process.env.FOOTPRINTS_CDN === '1') fs.writeFileSync(path.join(store, revision + '.cdn-ok'), '');
    if (current === revision) return;
    fs.symlinkSync(revision + '.json', pointer);
    fs.renameSync(pointer, path.join(store, 'active'));
  } finally {
    fs.rmSync(pointer, { force: true });
    fs.rmdirSync(lock);
  }
}

async function main([command, ...args]) {
  const store = storePath();
  if (command === 'pack' && args.length === 1) {
    const content = readContentSource();
    validateContent(content);
    const bytes = encode(content);
    const dest = path.resolve(args[0]);
    fs.writeFileSync(dest, bytes, { flag: 'wx' });
    console.log(digest(bytes), dest);
    return;
  }
  if (command === 'status' && !args.length) {
    const revision = store && activeRevision(store);
    if (revision) readRelease(store, revision);
    console.log(revision || digest(encode(readContentSource())), revision ? store : '内置目录');
    return;
  }
  if (command === 'activate' && args.length === 2) {
    assert.ok(store, '请设置目标环境的 FOOTPRINTS_CONTENT_DIR');
    await activate(store, fs.readFileSync(args[0]), args[1]);
    console.log('已启用', args[1], store);
    return;
  }
  if (command === 'rollback' && args.length === 1) {
    assert.ok(store, '请设置目标环境的 FOOTPRINTS_CONTENT_DIR');
    assert.match(args[0], revisionPattern);
    await activate(store, fs.readFileSync(path.join(store, args[0] + '.json')), args[0], true);
    console.log('已恢复', args[0], store);
    return;
  }
  throw new Error('用法：footprints-release.js pack <新文件> | status | activate <文件> <SHA256> | rollback <已归档SHA256>');
}

if (require.main === module) main(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});

module.exports = { activeRevision, activate, cdnRoot, digest, encode, readRelease, storePath };
