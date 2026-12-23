// Open the east route in this loopback preview's content store and player database.
const fs = require('node:fs');
const path = require('node:path');
const { readContentSource } = require('../../server/src/footprints-cities');
const { activate, digest, encode } = require('../../server/src/footprints-release');

async function start() {
    const root = path.resolve(__dirname, '../..');
    const output = path.join(root, 'output/shanghai-trial');
    const client = path.join(output, 'game/web-mobile');
    fs.mkdirSync(path.dirname(client), { recursive: true });
    if (!fs.existsSync(client)) fs.symlinkSync(path.join(root, 'build/web-mobile'), client, 'dir');
    const store = path.join(output, 'content');
    Object.assign(process.env, { PREVIEW_PORT: '7629', PREVIEW_API_PORT: '8229', PREVIEW_BUILD_DIR: client,
        FOOTPRINTS_CONTENT_DIR: store, FOOTPRINTS_CDN: '0', NODE_ENV: 'development' });
    const content = readContentSource();
    const shanghai = content.cities.find(city => city.id === 'shanghai');
    delete shanghai.trialOnly;
    const bytes = encode(content);
    fs.mkdirSync(store, { recursive: true });
    await activate(store, bytes, digest(bytes));
    require('../../scripts/preview/footprints-v4.cjs');
}

start().catch(error => { console.error(error); process.exitCode = 1; });
