/**
 * 把微信构建出的 remote 目录上传到游戏自己的 OSS 桶。
 * --footprints 按城市校验并追加带内容哈希的插画，--footprints-check 只校验本地。
 * 两种模式均可加 --city <id> 只选择该城，--manifest-sha256 <摘要> 锁定该城的资源版本。
 * --footprints-music 只追加足迹的三首配乐，--footprints-music-check 只校验本地。
 * --share 只上传 share-assets/20261112/manifest.json 列出的三张压缩分享图。
 * 音乐写入 cocos-zyx/remote/...；分享图写入 cocos-zyx/share/20261112/ 下带内容哈希的文件名。
 * 只追加文件，不删除桶内已有对象，也不访问其他桶。
 *
 * 凭证放在项目根目录 .oss.local.env（已 gitignore），不要写进仓库或聊天。
 */
const crypto = require('crypto');
const fs = require('fs');
const https = require('https');
const path = require('path');

const repoRoot = path.resolve(__dirname, '../../..');
const envPath = path.join(repoRoot, '.oss.local.env');
const mode = process.argv[2];
const publishShare = mode === '--share';
const checkFootprints = mode === '--footprints-check';
const publishFootprints = mode === '--footprints' || checkFootprints;
const checkFootprintsMusic = mode === '--footprints-music-check';
const publishFootprintsMusic = mode === '--footprints-music' || checkFootprintsMusic;
if (mode && !publishShare && !publishFootprints && !publishFootprintsMusic) throw new Error('未知 CDN 发布模式：' + mode);
const { values: options } = require('node:util').parseArgs({
    args: process.argv.slice(3),
    options: { city: { type: 'string' }, 'manifest-sha256': { type: 'string' } },
});
const cityId = options.city;
const expectedManifest = options['manifest-sha256'];
if (cityId !== undefined && (!publishFootprints || !/^[a-z0-9-]+$/.test(cityId))) {
    throw new Error('--city 仅接受足迹模式下的单个城市 ID');
}
if (expectedManifest !== undefined && (!cityId || !/^[a-f0-9]{64}$/.test(expectedManifest))) {
    throw new Error('--manifest-sha256 需要指定城市和完整 SHA-256');
}
const immutable = true;
const remoteRoot = publishShare ? path.join(repoRoot, 'share-assets', '20261112')
    : publishFootprints ? path.join(repoRoot, 'server', 'src', 'footprints-art', 'v4')
    : publishFootprintsMusic ? path.join(repoRoot, 'music-assets', 'footprints')
    : path.join(repoRoot, 'build', 'wechatgame-cdn', 'remote');
const BUCKET = 'tcjstory-cocos-zyx';
const REGION = 'oss-cn-beijing';
const KEY_PREFIX = publishShare ? 'cocos-zyx/share/20261112/'
    : publishFootprints ? 'cocos-zyx/footprints/v4/'
    : publishFootprintsMusic ? 'cocos-zyx/remote/music/footprints/' : 'cocos-zyx/remote/';

function loadEnv(filePath) {
    if (!fs.existsSync(filePath)) {
        throw new Error(`缺少 ${filePath}。请按脚本顶部说明在本机创建，不要把密钥发到聊天里。`);
    }
    const env = {};
    fs.readFileSync(filePath, 'utf8').split('\n').forEach((line) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) return;
        const index = trimmed.indexOf('=');
        env[trimmed.slice(0, index).trim()] = trimmed.slice(index + 1).trim();
    });
    return env;
}

function walk(dir, files = []) {
    fs.readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
        const absolute = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(absolute, files);
        else files.push(absolute);
    });
    return files;
}

function contentType(filePath) {
    const ext = path.extname(filePath).toLowerCase();
    if (ext === '.json') return 'application/json';
    if (ext === '.js') return 'application/javascript';
    if (ext === '.mp3') return 'audio/mpeg';
    if (ext === '.png') return 'image/png';
    if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
    if (ext === '.atlas') return 'text/plain; charset=utf-8';
    return 'application/octet-stream';
}

function putObject(accessKeyId, accessKeySecret, objectKey, body, mime) {
    const date = new Date().toUTCString();
    const cacheControl = 'public, max-age=31536000, immutable';
    const canonicalHeaders = `${immutable ? 'x-oss-forbid-overwrite:true\n' : ''}x-oss-object-acl:private\n`;
    const stringToSign = `PUT\n\n${mime}\n${date}\n${canonicalHeaders}/${BUCKET}/${objectKey}`;
    const signature = crypto.createHmac('sha1', accessKeySecret).update(stringToSign).digest('base64');
    const encodedKey = objectKey.split('/').map(encodeURIComponent).join('/');
    return new Promise((resolve, reject) => {
        const request = https.request({
            host: `${BUCKET}.${REGION}.aliyuncs.com`,
            agent: false,
            method: 'PUT',
            path: `/${encodedKey}`,
            headers: {
                Date: date,
                'Content-Type': mime,
                'Content-Length': body.length,
                'Cache-Control': cacheControl,
                'x-oss-object-acl': 'private',
                ...(immutable ? { 'x-oss-forbid-overwrite': 'true' } : {}),
                Authorization: `OSS ${accessKeyId}:${signature}`,
            },
        }, (response) => {
            const chunks = [];
            response.on('data', (chunk) => chunks.push(chunk));
            response.on('end', () => {
                if (response.statusCode >= 200 && response.statusCode < 300) resolve('uploaded');
                else if (immutable && response.statusCode === 409) resolve('existing'); // 随后从 CDN 校验原对象。
                else reject(new Error(`上传 ${objectKey} 失败：HTTP ${response.statusCode} ${Buffer.concat(chunks).toString('utf8').slice(0, 300)}`));
            });
        });
        request.on('error', reject);
        request.setTimeout(20000, () => request.destroy(new Error(`上传超时：${objectKey}`)));
        request.end(body);
    });
}
const assert = require('node:assert/strict');
const base=path.resolve(__dirname,'cdn');
const old=require('./previous-cdn.json').files, fresh=require('./new-cdn.json').files;
const env=loadEnv(envPath);
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
async function main() {
 const delta=Object.keys(fresh).filter(k=>!old[k]);
 assert.deepEqual(delta.map(k=>path.extname(k)).sort(),['.json','.json','.mp3']);
 assert.ok(delta.some(k=>k.startsWith('remote/music/config.')));
 for(const [k,v] of Object.entries(fresh)){
  assert.ok(/^remote\/music\/[a-z0-9./_-]+\.(mp3|json)$/.test(k)&&!k.includes('..'));
  assert.equal(digest(fs.readFileSync(path.join(base,k))),v.sha256);
  if(old[k])assert.deepEqual(v,old[k]);
 }
 const results=[];
 for(const k of delta.sort((a,b)=>Number(a.includes('/config.'))-Number(b.includes('/config.')))){
  const buf=fs.readFileSync(path.join(base,k));
  const status=await putObject(env.OSS_ACCESS_KEY_ID,env.OSS_ACCESS_KEY_SECRET,'cocos-zyx/'+k,buf,contentType(k));
  console.log(k,status);
 }
 for(const [k,v] of Object.entries({...old,...fresh})){
  const url='https://cdn.tcjstory.cn/cocos-zyx/'+k;
  const r=await fetch(url,{headers:{Referer:'https://servicewechat.com/wxdc39c78bfd045896/0/page-frame.html'},signal:AbortSignal.timeout(20000)});
  assert.equal(r.status,200,k);
  assert.equal(digest(Buffer.from(await r.arrayBuffer())),v.sha256,k);
  results.push({url,...v});
 }
 fs.writeFileSync(path.join(__dirname,'cdn-verified.json'),JSON.stringify(results,null,2));
 console.log('verified',results.length);
}
main().catch(err=>{console.error(err.message.split('HTTP ')[0]);process.exitCode=1});
