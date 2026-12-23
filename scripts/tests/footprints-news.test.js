const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');

let source;
test.before(() => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'zyx-footprints-news-'));
    try {
        execFileSync('npx', ['--yes', '-p', 'typescript@4.9.5', 'tsc', 'assets/bundles/home/FootprintsNews.ts',
            'creator.d.ts', '--outDir', out, '--module', 'commonjs', '--target', 'es2018', '--skipLibCheck'], { stdio: 'pipe' });
        source = fs.readFileSync(path.join(out, 'bundles/home/FootprintsNews.js'), 'utf8');
    } finally {
        fs.rmSync(out, { recursive: true, force: true });
    }
});

function createNews(store = new Map(), api = 'local') {
    const exports = {};
    const localStorage = { getItem: key => store.get(key), setItem: (key, value) => store.set(key, value) };
    vm.runInNewContext(source, { exports, cc: { sys: { localStorage } }, require: () => ({ getApiBase: () => api }) });
    let badge;
    const news = new exports.FootprintsNews(visible => { badge = visible; });
    return { news, visible: () => badge };
}

const first = { id: 'chongqing', region: '西南', available: true, total: 48, owned: true };
const second = { id: 'chengdu', region: '西南', available: true, total: 43, owned: false };
const third = { id: 'hongkong', region: '港澳台', available: true, total: 22, owned: false };
function directory(cities, playerId = 'one') {
    return { profile: { playerId }, cities, activeCityId: first.id };
}

test('自动定位不消点；路线与站点独立确认，最后一个红点才清首页角标', () => {
    const { news, visible } = createNews();
    news.sync(directory([first, second, third]));
    assert.ok(news.hasCity(first.id) && news.hasRoute(first.region) && visible());
    news.readRoute(first.region);
    assert.ok(!news.hasRoute(first.region) && news.hasCity(first.id) && news.hasCity(second.id));
    news.readCity(first.id);
    news.readCity(second.id);
    news.readCity(third.id);
    assert.ok(visible() && news.hasRoute(third.region));
    news.readRoute(third.region);
    assert.equal(visible(), false);
});

test('同路线新增正式城市重新标红，重排、改名和下架回滚不会重复提醒', () => {
    const store = new Map();
    const { news } = createNews(store);
    news.sync(directory([first, { ...second, available: false }, { ...third, trialOnly: true }]));
    assert.ok(!news.hasCity(second.id) && !news.hasCity(third.id) && !news.hasRoute(third.region));
    news.readRoute(first.region);
    news.readCity(first.id);
    const next = createNews(store);
    next.news.sync(directory([second, { ...first, name: '山城' }]));
    assert.ok(next.visible() && next.news.hasRoute(first.region) && next.news.hasCity(second.id));
    assert.equal(next.news.hasCity(first.id), false);
    next.news.readRoute(first.region);
    assert.equal(next.visible(), true);
    next.news.readCity(second.id);
    next.news.sync(directory([]));
    next.news.sync(directory([first, second]));
    assert.equal(next.visible(), false);
});

test('已读按玩家和接口环境隔离；坏存档或写入失败不阻塞当前会话', () => {
    const store = new Map();
    const { news, visible } = createNews(store);
    news.sync(directory([first]));
    news.readCity(first.id);
    news.readRoute(first.region);
    news.sync(directory([first], 'another'));
    assert.equal(visible(), true);
    news.sync(directory([first]));
    assert.equal(visible(), false);
    const other = createNews(store, 'production');
    other.news.sync(directory([first]));
    assert.equal(other.visible(), true);
    const broken = createNews({ get: () => '{', set: () => { throw Error('quota'); } });
    broken.news.sync(directory([first]));
    broken.news.readCity(first.id);
    broken.news.readRoute(first.region);
    broken.news.sync(directory([first]));
    assert.equal(broken.visible(), false);
});
