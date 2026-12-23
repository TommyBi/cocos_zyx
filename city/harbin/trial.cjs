// Only the local trial instance sees Harbin as an open stop on the Northeast route.
const fs = require('node:fs');
const path = require('node:path');
const {readContentSource} = require('../../server/src/footprints-cities');
const {activate,digest,encode} = require('../../server/src/footprints-release');
async function start() {
    const root = path.resolve(__dirname, '../..');
    const output = path.join(root, 'output/harbin-trial');
    const source = path.join(root, 'build/web-mobile');
    const client = path.join(output, 'game/web-mobile');
    const store = path.join(output, 'content');
    fs.mkdirSync(client,{recursive:true});
    fs.mkdirSync(store,{recursive:true});
    for(const file of fs.readdirSync(source)) {
        if(file==='index.html') continue;
        const target=path.join(client,file);
        if(!fs.existsSync(target))fs.symlinkSync(path.join(source,file),target);
    }
    // Keep the existing Web Mobile build untouched. Only the local launcher gets an optional deep link.
    const shell = fs.readFileSync(path.join(source,'index.html'),'utf8');
    fs.writeFileSync(path.join(client,'index.html'),shell.replace('</body>','<script src="enter-harbin.js"></script></body>'));
    for(const file of ['enter-harbin.js','harbin.html']) fs.copyFileSync(path.join(__dirname,file),path.join(client,file));
    Object.assign(process.env, {PREVIEW_PORT:'7671', PREVIEW_API_PORT:'8271', PREVIEW_BUILD_DIR:client,
        FOOTPRINTS_CONTENT_DIR:store,FOOTPRINTS_CDN:'0',NODE_ENV:'development',REWARD_MIN_VIDEO_MS:'0'});
    const content = readContentSource();
    const harbin = content.cities.find(c=>c.id==='harbin');
    delete harbin.trialOnly;
    const bytes=encode(content),revision=digest(bytes);
    await activate(store,bytes,revision);
    fs.writeFileSync(path.join(output,'cities.json'),bytes);
    fs.writeFileSync(path.join(output,'source-verified.json'),JSON.stringify({revision})+'\n');
    require('../../scripts/preview/footprints-v4.cjs');
    console.log('哈尔滨本机试玩 http://127.0.0.1:7671/harbin.html');
}
start().catch(e=>{ console.error(e);process.exitCode=1; });
