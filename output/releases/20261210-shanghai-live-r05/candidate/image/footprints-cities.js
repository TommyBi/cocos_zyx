const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const sourceRoot = path.join(__dirname, 'footprints-content');
const artRoot = path.join(__dirname, 'footprints-art', 'v4');
const cityIdPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'));

function readContentSource() {
  const { schemaVersion, towns, cityIds } = readJson(path.join(sourceRoot, 'catalog.json'));
  const { tiers } = readJson(path.join(__dirname, 'footprints-pricing.json'));
  const cities = cityIds.map(id => {
    assert.match(id, cityIdPattern);
    const city = readJson(path.join(sourceRoot, id + '.json'));
    assert.equal(city.id, id, '足迹城市文件与 ID 不符');
    return { ...city, art: readJson(path.join(artRoot, id, 'manifest.json')) };
  });
  return { schemaVersion, towns, tiers, cities };
}

function validateArt(city) {
  const { art } = city;
  const positive = n => Number.isSafeInteger(n) && n > 0;
  const size = box => positive(box.width) && positive(box.height);
  assert.match(city.id, cityIdPattern);
  assert.ok(typeof city.name === 'string' && city.name.length && typeof city.region === 'string' && city.region.length
    && (city.trialOnly === undefined || typeof city.trialOnly === 'boolean') && typeof city.caption === 'string' && typeof city.completionQuote === 'string');
  assert.ok(city.shareFocus === undefined || (Number.isFinite(city.shareFocus) && city.shareFocus >= 0 && city.shareFocus <= 1));
  assert.ok(art.version === 1 && typeof art.title === 'string' && size(art.canvas) && size(art.window), '不支持的足迹画布');
  assert.ok(art.bases.length && art.elements.length && art.elements.length === city.order.length);
  const referenced = new Set([art.window.file, art.blur]);
  function slice(layer, bounds) {
    assert.ok(size(layer) && Number.isSafeInteger(layer.x) && Number.isSafeInteger(layer.y)
      && layer.x >= 0 && layer.y >= 0 && layer.x + layer.width <= bounds.width && layer.y + layer.height <= bounds.height,
    '足迹裁片超出画布：' + layer.file);
    referenced.add(layer.file);
  }
  for (const base of art.bases) slice(base, art.canvas);
  for (const element of art.elements) {
    assert.match(element.id, cityIdPattern);
    assert.ok(typeof element.label === 'string' && Number.isSafeInteger(element.paintOrder)
      && Number.isFinite(element.marker.x) && Number.isFinite(element.marker.y)
      && element.marker.x >= 0 && element.marker.x <= art.canvas.width
      && element.marker.y >= 0 && element.marker.y <= art.canvas.height, '足迹装饰参数无效：' + element.id);
    slice(element.layer, art.canvas);
    if (element.glimpse) slice(element.glimpse, art.window);
  }
  assert.equal(Object.keys(art.files).length, referenced.size, '美术清单与资源数不符');
  for (const file of referenced) {
    const item = art.files[file];
    assert.ok(item && /^[\w-]+\.[a-f0-9]{16}\.(jpg|png)$/.test(file) && /^[a-f0-9]{64}$/.test(item.sha256)
      && file.split('.')[1] === item.sha256.slice(0, 16) && positive(item.bytes), '足迹文件摘要无效：' + file);
  }
}

// 活动内容快照中的旧门票只用于还原装饰预算。实际通行价由服务规则给出。
const cityTicketPrice = 50;

function priceCities(definitions, tiers, videoPricing) {
  for (const [id, { entryCost, totalCost }] of Object.entries(tiers)) {
    if (!Number.isSafeInteger(entryCost) || entryCost <= 0 || !Number.isSafeInteger(totalCost) || totalCost <= entryCost) {
      throw new Error(`足迹档位预算有误：${id}`);
    }
  }
  return definitions.map(({ pricing: setting, ...city }) => {
    if (!setting) throw new Error(`足迹城市缺少价格配置：${city.id}`);
    const { tier, elementPrices = {}, videoElements = [], beanIncreases = {} } = setting;
    const budget = typeof tier === 'string' && Object.hasOwn(tiers, tier) ? tiers[tier] : null;
    if (city.id === 'chongqing' ? tier !== undefined || setting.entryCost !== 0 : !budget) {
      throw new Error(`足迹城市的定价档位有误：${city.id}`);
    }
    if (Object.keys(elementPrices).length !== city.order.length
        || city.order.some(id => !Object.hasOwn(elementPrices, id))) {
      throw new Error(`足迹城市的装饰价格与解锁顺序不一致：${city.id}`);
    }
    const basePrices = Object.values(elementPrices).sort((a, b) => a - b);
    const videos = new Set(videoElements);
    // 老快照沿用五分之一。精确分数避免把三分之一写成 33% 后发生舍入偏差。
    const { videoPercent, videoFraction } = setting;
    const fractional = videoFraction !== undefined;
    if ((fractional && (videoFraction !== '1/3' || videoPercent !== undefined))
        || (videoPercent !== undefined && videoPercent !== 30)
        || ((fractional || videoPercent !== undefined) && city.order.length < 20)) {
      throw new Error(`足迹新城至少需要 20 个点亮点，视频比例须为 30% 或 1/3，二选一：${city.id}`);
    }
    const videoCount = Math.ceil(fractional ? city.order.length / 3 : city.order.length * (videoPercent ?? 20) / 100);
    if (basePrices.some(price => !Number.isSafeInteger(price) || price <= 0)
        || videos.size !== videoCount || videoElements.length !== videoCount
        || videoElements.some(id => !Object.hasOwn(elementPrices, id))
        || videoElements.map(id => elementPrices[id]).sort((a, b) => a - b).some((price, i) => price !== basePrices[i])) {
      throw new Error(`足迹城市需从最低原价中选 ${videoCount} 项视频装饰：${city.id}`);
    }
    const redistributed = videoElements.reduce((sum, id) => sum + elementPrices[id], 0);
    if (Object.entries(beanIncreases).some(([id, extra]) => !Object.hasOwn(elementPrices, id) || videos.has(id)
        || !Number.isSafeInteger(extra) || extra <= 0)
        || Object.values(beanIncreases).reduce((sum, extra) => sum + extra, 0) !== redistributed) {
      throw new Error(`足迹视频装饰原价须全部分摊到其他装饰：${city.id}`);
    }
    const prices = Object.fromEntries(city.order.map(id => [id, videos.has(id) ? 0 : elementPrices[id] + (beanIncreases[id] || 0)]));
    const entryCost = budget?.entryCost ?? setting.entryCost;
    const total = entryCost + Object.values(prices).reduce((sum, price) => sum + price, 0);
    if (!Number.isSafeInteger(total) || total !== (budget?.totalCost ?? setting.totalCost)) {
      throw new Error(`足迹城市总价与档位预算不符：${city.id}`);
    }
    return videoPricing ? { ...city, entryCost, elementPrices: prices, videoElements: videos } : { ...city, entryCost, elementPrices };
  });
}

function prepareCities(config, { includeTrial = false, routeTowns, videoPricing = true, content = readContentSource() } = {}) {
  const source = config || priceCities(content.cities.filter(city => includeTrial || !city.trialOnly), content.tiers, videoPricing);
  const byName = new Map();
  const published = new Map(source.map(({ art, order, baseElementCost, elementPrices = {}, videoElements = new Set(), ...city }) => {
    const elements = new Map(art.elements.map(element => [element.id, element]));
    if (order.length !== elements.size || new Set(order).size !== elements.size || order.some(id => !elements.has(id))) {
      throw new Error(`足迹城市 ${city.id} 的装饰顺序与美术清单不一致`);
    }
    if (!Number.isSafeInteger(city.entryCost) || city.entryCost < 0 || byName.has(city.name)
        || Object.keys(elementPrices).some(id => !elements.has(id))) {
      throw new Error(`足迹城市配置有误：${city.id}`);
    }
    const pricedCity = { ...city, entryCost: city.id === 'chongqing' ? 0 : cityTicketPrice };
    byName.set(city.name, pricedCity);
    const unlocks = order.map(id => {
      const { glimpse, ...element } = elements.get(id);
      const beanCost = elementPrices[id] ?? baseElementCost;
      const video = videoElements.has(id);
      if (!Number.isSafeInteger(beanCost) || (video ? beanCost !== 0 : beanCost <= 0)) throw new Error(`足迹装饰价格有误：${city.id}/${id}`);
      return { ...element, beanCost, unlockMethod: video ? 'video' : 'beans' };
    });
    return [city.id, { ...pricedCity, art, unlocks, offers: new Map(unlocks.map(element => [element.id, element])) }];
  }));
  const catalog = Object.entries(routeTowns || content.towns).map(([region, names]) => ({
    region,
    cities: names.split(' ').map(name => {
      const city = byName.get(name);
      if (city && city.region !== region) throw new Error(`足迹城市 ${city.id} 的路线有误`);
      return city || { id: `planned:${name}`, name, region };
    }),
  }));
  const directory = catalog.flatMap(route => route.cities);
  const placed = new Set(directory.map(city => city.id));
  const starter = source[0]?.id;
  if (placed.size !== directory.length || published.size !== source.length || source[0]?.entryCost !== 0
      || !catalog[0]?.cities.some(city => city.id === starter) || source.some(city => !placed.has(city.id))) {
    throw new Error('足迹首站或城市标识有误');
  }
  return { catalog, directory, published, starter };
}

function validateContent(content) {
  assert.equal(content.schemaVersion, 1, '不支持的足迹内容版本');
  assert.equal(content.cities[0]?.id, 'chongqing', '需保留重庆首站');
  assert.ok(!content.cities[0].trialOnly, '首站须正式开放');
  for (const city of content.cities) validateArt(city);
  prepareCities(undefined, { content, includeTrial: true });
}

if (require.main === module) {
  const pricing = readContentSource();
  const { published } = prepareCities(undefined, { includeTrial: true });
  console.table(Object.entries(pricing.tiers).map(([tier, { entryCost, totalCost }]) => ({
    档位: { first: '一线', second: '二线', other: '其他' }[tier], 门票: cityTicketPrice, 装饰预算: totalCost - entryCost, 整城预算: cityTicketPrice + totalCost - entryCost,
  })));
  for (const city of published.values()) {
    const total = city.unlocks.reduce((sum, item) => sum + item.beanCost, city.entryCost);
    console.log(`${city.name}${city.trialOnly ? '（筹备试玩）' : ''} · 门票 ${city.entryCost} · 已配置 ${city.unlocks.length} 项 · 合计 ${total} 颗`);
    if (city.unlocks.length) console.table(city.unlocks.map(({ id, label, beanCost, unlockMethod }, i) => ({ 顺位: i + 1, 装饰: label, ID: id, 解锁: unlockMethod === 'video' ? '看视频' : beanCost + ' 豆' })));
  }
}

module.exports = { artRoot, readContentSource, validateContent, prepareCities };
