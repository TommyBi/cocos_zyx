// Launch the real Web Mobile client against a private copy of the city catalog and an isolated save database.
const fs = require('node:fs');
const path = require('node:path');
const { readContentSource } = require('../../server/src/footprints-cities');
const { activate, digest, encode } = require('../../server/src/footprints-release');

async function start() {
    const root = path.resolve(__dirname, '../..');
    const output = path.join(root, 'output/hongkong-trial');
    const client = path.join(output, 'game/web-mobile');
    const source = path.join(root, 'build/web-mobile');
    const store = path.join(output, 'content');
    fs.mkdirSync(client, { recursive: true });
    for (const file of fs.readdirSync(source)) {
        if (file === 'index.html') continue;
        const target = path.join(client, file);
        if (!fs.existsSync(target)) fs.symlinkSync(path.join(source, file), target);
    }
    const shell = fs.readFileSync(path.join(source, 'index.html'), 'utf8');
    fs.writeFileSync(path.join(client, 'index.html'), shell.replace('</body>', '<script src="/enter-hongkong.js"></script></body>'));
    for (const file of ['enter-hongkong.js', 'hongkong.html']) {
        fs.copyFileSync(path.join(__dirname, file), path.join(client, file));
    }
    Object.assign(process.env, { PREVIEW_PORT: '7673', PREVIEW_API_PORT: '8273', PREVIEW_BUILD_DIR: client,
        FOOTPRINTS_CONTENT_DIR: store, FOOTPRINTS_CDN: '0', NODE_ENV: 'development', REWARD_MIN_VIDEO_MS: '0' });
    const content = readContentSource();
    const city = content.cities.find(item => item.id === 'hongkong');
    delete city.trialOnly;
    const bytes = encode(content);
    await activate(store, bytes, digest(bytes));
    require('../../scripts/preview/footprints-v4.cjs');
}

start().catch(error => { console.error(error); process.exitCode = 1; });
