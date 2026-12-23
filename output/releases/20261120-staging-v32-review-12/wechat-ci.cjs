const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const [operation, candidate, artifact, privateKeyPath] = process.argv.slice(2);
const ci = require(path.join(candidate, 'node_modules/miniprogram-ci'));
const project = new ci.Project({
  appid: 'wxdc39c78bfd045896',
  type: 'miniGame',
  projectPath: artifact,
  privateKeyPath,
  ignores: ['node_modules/**/*'],
});
const options = {
  project, version: '2026.11.20.12', desc: 'V32 难度梯度与道具救场优化，Staging 提审候选',
  setting: { es6: true, minified: true }, onProgressUpdate: () => undefined,
};
(async () => {
  assert.ok(['preview', 'upload'].includes(operation));
  const result = operation === 'preview'
    ? await ci.preview({ ...options, qrcodeFormat: 'image', qrcodeOutputDest: path.join(__dirname, 'wechat-preview-qr.jpg') })
    : await ci.upload(options);
  assert.ok(result.subPackageInfo.some(item => item.name === '__FULL__' && item.size > 0));
  fs.writeFileSync(path.join(__dirname, 'wechat-' + operation + '-result.json'),
    JSON.stringify({ subPackageInfo: result.subPackageInfo }, null, 2) + '\n', { mode: 0o600 });
})().catch(error => { console.error(error.message); process.exitCode = 1; });
