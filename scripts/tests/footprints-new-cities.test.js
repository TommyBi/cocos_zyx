const test = require('node:test');
const assert = require('node:assert/strict');
const { readContentSource, prepareCities } = require('../../server/src/footprints-cities');

test('新增城市至少有 20 个独立点亮 ID，按约定比例向上取整，分摊后装饰总价不变', () => {
    const previous = new Set(['chongqing', 'chengdu', 'kunming', 'guiyang', 'guangzhou']);
    const content = readContentSource();
    const { published } = prepareCities(undefined, { content, includeTrial: true });
    for (const { id, pricing } of content.cities) {
        const { unlocks } = published.get(id);
        if (previous.has(id) && pricing.videoPercent === undefined) {
            assert.equal(unlocks.filter(item => item.unlockMethod === 'video').length, Math.ceil(unlocks.length / 5), id);
            continue;
        }
        const oneThird = id === 'shanghai' || id === 'beijing';
        if (oneThird) assert.equal(pricing.videoFraction, '1/3');
        else assert.equal(pricing.videoPercent, 30, id);
        assert.ok(new Set(unlocks.map(item => item.id)).size >= 20, id);
        const videos = unlocks.filter(item => item.unlockMethod === 'video');
        assert.equal(videos.length, Math.ceil(oneThird ? unlocks.length / 3 : 0.3 * unlocks.length), id);
        assert.ok(videos.every(item => item.beanCost === 0), id);
        assert.equal(unlocks.reduce((sum, item) => sum + item.beanCost, 0),
            Object.values(pricing.elementPrices).reduce((sum, cost) => sum + cost, 0), id);
    }
});

for (const id of ['shanghai', 'beijing']) test(id + ' 30 组中 10 组看视频，另 20 组合计 90 豆，旧客户端逐件付豆总额相同', () => {
    const content = readContentSource();
    const get = (videoPricing = true) => prepareCities(undefined, { content, includeTrial: true, videoPricing }).published.get(id);
    const { entryCost, unlocks } = get();
    assert.equal(entryCost, 50);
    assert.equal(unlocks.length, 30);
    assert.equal(unlocks.filter(u => u.unlockMethod === 'video').length, 10);
    assert.deepEqual(unlocks.filter(u => u.beanCost).map(u => u.beanCost).sort(), [...Array(10).fill(4), ...Array(10).fill(5)]);
    assert.equal(get(false).unlocks.reduce((sum, u) => sum + u.beanCost, 0), 90);
    const { pricing } = content.cities.find(c => c.id === id);
    pricing.videoPercent = 30;
    assert.throws(get, /二选一/);
    delete pricing.videoPercent;
    pricing.videoFraction = '1/4';
    assert.throws(get, /1\/3/);
});

test('新版定价拦截不足 20 件、少配视频、非三成和分摊缺失', () => {
    const content = readContentSource();
    const city = content.cities.find(item => item.id === 'wuhan');
    const check = () => prepareCities(undefined, { content, includeTrial: true });
    const { pricing } = city;
    pricing.videoPercent = 20;
    assert.throws(check, /30%/);
    pricing.videoPercent = 30;
    const video = pricing.videoElements.pop();
    assert.throws(check, /最低原价/);
    pricing.videoElements.push(video);
    const key = Object.keys(pricing.beanIncreases)[0];
    pricing.beanIncreases[key]++;
    assert.throws(check, /全部分摊/);
    pricing.beanIncreases[key]--;
    for (const id of city.order.splice(19)) delete pricing.elementPrices[id];
    assert.throws(check, /至少需要 20/);
});
