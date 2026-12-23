/** Launch a real Cocos build and its loopback-only, isolated trial database. */
const fs = require('node:fs');
const path = require('node:path');
const client = path.resolve(process.env.PREVIEW_BUILD_DIR || path.join(__dirname, '../../build/preview-footprints-v4/web-mobile'));
if (!fs.existsSync(path.join(client, 'index.html'))) throw new Error('请先把 Web Mobile 构建到 ' + client);
process.env.NODE_ENV = 'development';
process.env.ENABLE_GM_ROUTES = '1';
process.env.FOOTPRINTS_CDN = '0';
process.env.DIFFICULTY_PROFILE_V34_PATH ||= path.resolve(__dirname, '../../docs/difficulty-v33-score-rise.json');
process.env.PREVIEW_FOOTPRINTS_TRIAL = '1';
process.env.PREVIEW_BUILD_DIR = client;
process.env.PREVIEW_PORT = process.env.PREVIEW_PORT || '7486';
process.env.PREVIEW_API_PORT = process.env.PREVIEW_API_PORT || '8099';
const { start } = require('../../server/src/index');
start(path.join(process.env.GZ_PREVIEW_SAVE_DIR, 'trial.sqlite')).then(app => {
    const server = app.listen(Number(process.env.PREVIEW_API_PORT), '127.0.0.1', () => {
        require('./server.cjs');
        console.log('足迹试玩入口 http://127.0.0.1:' + process.env.PREVIEW_PORT + '/footprints-v4.html');
    });
    server.on('error', error => { console.error(error); process.exit(1); });
}).catch(error => { console.error(error); process.exit(1); });
