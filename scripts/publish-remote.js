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

const repoRoot = path.resolve(__dirname, '..');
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
const immutable = publishShare || publishFootprints || publishFootprintsMusic;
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

function footprintsFiles() {
    const { published } = require('../server/src/footprints-cities').prepareCities(undefined, { includeTrial: Boolean(cityId) });
    if (cityId && !published.has(cityId)) throw new Error('没有登记足迹资源的城市：' + cityId);
    const cities = cityId ? [published.get(cityId)] : Array.from(published.values());
    return cities.flatMap(city => {
        if (!/^[a-z0-9-]+$/.test(city.id)) throw new Error('足迹城市 ID 无效：' + city.id);
        const directory = path.join(remoteRoot, city.id);
        if (fs.realpathSync(directory) !== path.join(fs.realpathSync(remoteRoot), city.id)) throw new Error('足迹城市目录不可链接到其他位置');
        const bytes = fs.readFileSync(path.join(directory, 'manifest.json'));
        if (expectedManifest && crypto.createHash('sha256').update(bytes).digest('hex') !== expectedManifest) {
            throw new Error('足迹城市清单版本不符：' + city.id);
        }
        const manifest = JSON.parse(bytes);
        const referenced = new Set([manifest.window.file, manifest.blur, ...manifest.bases.map(slice => slice.file),
            ...manifest.elements.flatMap(element => [element.layer.file, ...(element.glimpse ? [element.glimpse.file] : [])])]);
        if (Object.keys(manifest.files).length !== referenced.size) throw new Error('足迹清单存在未引用资源：' + city.id);
        return Array.from(referenced, file => {
            const metadata = manifest.files[file];
            if (!metadata || !/^[a-f0-9]{64}$/.test(metadata.sha256) || !/^[\w-]+\.[a-f0-9]{16}\.(jpg|png)$/.test(file)
                || !file.includes('.' + metadata.sha256.slice(0, 16) + '.')) throw new Error('足迹资源名与校验信息不一致：' + file);
            const filePath = path.join(directory, file);
            if (!fs.lstatSync(filePath).isFile()) throw new Error('足迹资源必须是该城市目录内的文件：' + file);
            const body = fs.readFileSync(filePath);
            if (body.length !== metadata.bytes || crypto.createHash('sha256').update(body).digest('hex') !== metadata.sha256)
                throw new Error('足迹资源版本不符：' + file);
            return { filePath, file: city.id + '/' + file, bytes: metadata.bytes, sha256: metadata.sha256 };
        });
    });
}

function footprintsMusicFiles() {
    const { prefix, tracks } = require('../assets/bundles/home/FootprintsMusic');
    if (prefix !== KEY_PREFIX || tracks.length !== 3 || new Set(tracks.map(track => track.file)).size !== 3) {
        throw new Error('足迹配乐清单的路径或曲目数量无效');
    }
    return tracks.map(({ file, bytes, sha256 }, index) => {
        if (!/^[a-f0-9]{64}$/.test(sha256) || file !== `footprints-${index + 1}.${sha256.slice(0, 16)}.mp3`) {
            throw new Error('足迹配乐文件名与校验信息不一致：' + file);
        }
        const filePath = path.join(remoteRoot, file);
        const body = fs.readFileSync(filePath);
        if (body.length !== bytes || crypto.createHash('sha256').update(body).digest('hex') !== sha256) {
            throw new Error('足迹配乐版本不符：' + file);
        }
        return { filePath, file, bytes, sha256 };
    });
}

async function main() {
    const footprints = publishFootprints ? footprintsFiles() : publishFootprintsMusic ? footprintsMusicFiles() : [];
    if (checkFootprints || checkFootprintsMusic) {
        const label = checkFootprintsMusic ? '足迹配乐' : '足迹资源' + (cityId ? ' ' + cityId : '');
        console.log(`${label}校验通过：${footprints.length} 个文件，${footprints.reduce((sum, file) => sum + file.bytes, 0)} 字节`);
        return;
    }
    const env = loadEnv(envPath);
    const accessKeyId = env.OSS_ACCESS_KEY_ID || '';
    const accessKeySecret = env.OSS_ACCESS_KEY_SECRET || '';
    if (!accessKeyId || !accessKeySecret) throw new Error('.oss.local.env 里缺少 OSS_ACCESS_KEY_ID 或 OSS_ACCESS_KEY_SECRET');
    if (env.OSS_BUCKET && env.OSS_BUCKET !== BUCKET) throw new Error(`只允许上传到 ${BUCKET}`);
    if (env.OSS_REGION && env.OSS_REGION !== REGION) throw new Error(`只允许上传到 ${REGION}`);
    if (!fs.existsSync(remoteRoot)) throw new Error(`资源目录不存在：${remoteRoot}`);

    const cards = publishShare ? JSON.parse(fs.readFileSync(path.join(remoteRoot, 'manifest.json'), 'utf8')) : [];
    if (publishShare && (cards.length !== 3 || new Set(cards.map(card => card.file)).size !== 3)) {
        throw new Error('分享清单必须包含三张不同图片');
    }
    const files = publishShare ? cards.map(card => {
        if (!/^(burst|comeback|rank)\.[a-f0-9]{12}\.jpg$/.test(card.file)) throw new Error('分享图片文件名无效');
        const file = path.join(remoteRoot, card.file);
        const body = fs.readFileSync(file);
        const hash = crypto.createHash('sha256').update(body).digest('hex');
        if (hash !== card.sha256 || body.length !== card.bytes || card.width !== 500 || card.height !== 400
            || body.length > 96 * 1024 || card.imageUrl !== `https://cdn.tcjstory.cn/${KEY_PREFIX}${card.file}`) {
            throw new Error(`分享图片与清单不一致：${card.file}`);
        }
        return file;
    }) : immutable ? footprints.map(asset => asset.filePath) : walk(remoteRoot);
    if (files.length === 0) throw new Error('remote 目录是空的');
    const expectedFiles = new Map(footprints.map(asset => [asset.filePath, asset]));
    for (const filePath of files) {
        const relative = path.relative(remoteRoot, filePath).split(path.sep).join('/');
        if (relative.startsWith('..') || path.isAbsolute(relative)) throw new Error(`非法路径：${relative}`);
        const objectKey = `${KEY_PREFIX}${relative}`;
        if (!objectKey.startsWith(KEY_PREFIX)) throw new Error(`拒绝写入前缀之外：${objectKey}`);
        const body = fs.readFileSync(filePath);
        const expected = expectedFiles.get(filePath);
        if (expected && (body.length !== expected.bytes || crypto.createHash('sha256').update(body).digest('hex') !== expected.sha256)) {
            throw new Error('足迹文件在校验后发生变化：' + relative);
        }
        const status = await putObject(accessKeyId, accessKeySecret, objectKey, body, contentType(filePath));
        console.log(`${status} ${objectKey}`);
    }
    if (immutable) {
        for (const asset of publishShare ? cards : footprints) {
            const url = asset.imageUrl || 'https://cdn.tcjstory.cn/' + KEY_PREFIX + asset.file;
            const response = await fetch(url, {
                headers: { Referer: 'https://servicewechat.com/wxdc39c78bfd045896/0/page-frame.html' },
                signal: AbortSignal.timeout(20000),
            });
            const body = Buffer.from(await response.arrayBuffer());
            if (!response.ok || crypto.createHash('sha256').update(body).digest('hex') !== asset.sha256) {
                throw new Error(`CDN 资源校验失败：${asset.file} (HTTP ${response.status})`);
            }
            console.log(`verified ${url} (${asset.bytes} bytes, WeChat Referer)`);
        }
    }
    console.log(`完成：${files.length} 个文件已发布到 oss://${BUCKET}/${KEY_PREFIX}${cityId ? cityId + '/' : ''}`);
    console.log('旧文件未删除。');
}

main().catch((error) => {
    console.error(error.message || error);
    process.exit(1);
});
