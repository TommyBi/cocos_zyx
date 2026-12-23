const path = require('node:path');
const express = require('express');
const { prepareCities, readContentSource, validateContent, artRoot } = require('./footprints-cities');
const { issueRewardIntent, rewardDelay } = require('./rewardSecurity');
const { activeRevision, readRelease, storePath, encode, digest, cdnRoot } = require('./footprints-release');
const legacyArt = require('./footprints-art/chongqing-static-v2/manifest.json');

const prefix = '/v1/cocos-zyx';
const artPath = '/footprints/art';
const legacyRoot = artPath + '/chongqing-static-v2';
const cityRoot = artPath + '/v4';
const legacyScene = { ...legacyArt, artRoot: legacyRoot };
const visibleCount = 3;

function registerFootprints(dependencies) {
  const seed = readContentSource();
  validateContent(seed);
  const seedRevision = digest(encode(seed));
  const store = dependencies.cities ? null : dependencies.contentStore || storePath();
  function routes(content) {
    const router = express.Router();
    const taskCities = attachRoutes({ ...dependencies, app: router }, content);
    return { router, taskCities };
  }
  let current = routes(seed);
  let revision = seedRevision;
  let lastError;
  function refresh() {
    if (!store) return;
    let selected;
    try {
      selected = activeRevision(store);
      if (!selected && revision !== seedRevision) throw new Error('足迹版本指针缺失');
      if (selected && selected !== revision) {
        const next = routes(readRelease(store, selected));
        current = next;
        revision = selected;
      }
      lastError = undefined;
    } catch (error) {
      const message = String(selected || 'active') + ': ' + error.message;
      if (message !== lastError) console.error('足迹内容加载失败，继续使用 ' + revision, message);
      lastError = message;
    }
  }
  refresh();
  dependencies.app.use(prefix, (req, res, next) => {
    if (!/^\/(?:debug\/)?footprints(?:\/|$)/i.test(req.path)) return next();
    refresh();
    res.setHeader('X-Footprints-Revision', revision);
    return current.router(req, res, next);
  });
  // 任务与足迹共用生效中的城市快照，热更新后不再指向未开放的城市。
  return player => {
    refresh();
    return current.taskCities(player);
  };
}

function attachRoutes({ app, all, get, run, withTransaction, ensurePersisted, authenticate, ok, fail, safeProfile, now, cities, routeTowns, beginnerCompletion }, content) {
  const includeTrial = !cities && process.env.NODE_ENV !== 'production' && process.env.PREVIEW_FOOTPRINTS_TRIAL === '1';
  const { published, directory, starter, catalog } = prepareCities(cities, { content, includeTrial, routeTowns });
  // Already released clients can only display bean prices and have no video playback action.
  const beanCities = prepareCities(cities, { content, includeTrial, routeTowns, videoPricing: false }).published;
  const routeCatalog = catalog.map(({ region, cities: stops }) => {
    const playable = stops.map(city => published.get(city.id)).filter(city => city && !city.trialOnly && city.unlocks.length > 0);
    return { region, playable, fullyPublished: playable.length > 0 && playable.length === stops.length };
  });
  const sceneDecorations = new Map([...published.values(), ...beanCities.values()].map(city => [
    city, city.unlocks.map(({ beanCost, ...decoration }) => decoration),
  ]));
  const files = city => (process.env.FOOTPRINTS_CDN === '1' && !city.trialOnly ? cdnRoot : cityRoot) + '/' + city.id;
  const artOptions = { index: false, immutable: true, maxAge: '1y',
    setHeaders: res => res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin') };
  const source = path.join(__dirname, 'footprints-art');
  app.use(legacyRoot, express.static(path.join(source, 'chongqing-static-v2'), artOptions));
  // Only publish manifest-referenced hashed assets. The manifest itself is assembled by the API.
  app.use(cityRoot, (req, res, next) => {
    const [, id, name] = req.path.split('/');
    const city = published.get(id);
    if (!city || !Object.hasOwn(city.art.files, name) || req.path !== `/${id}/${name}`) return next();
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    return res.sendFile(path.resolve(process.env.FOOTPRINTS_ART_DIR || artRoot, id, name), { headers: { 'Cross-Origin-Resource-Policy': 'cross-origin' } },
      error => { if (error) next(error); });
  });

  function unlocked(player, id) {
    return all('SELECT element_id FROM footprint_unlocks WHERE player_id = ? AND city_id = ?', [player, id])
      .map(row => row.element_id);
  }

  function ownedCities(player) {
    const rows = all('SELECT city_id FROM footprint_city_passes WHERE player_id = ?', [player]);
    return new Set(rows.map(row => row.city_id));
  }

  function journeyProgress(player) {
    const owned = ownedCities(player);
    const unlockedByCity = new Map();
    for (const row of all('SELECT city_id, element_id FROM footprint_unlocks WHERE player_id = ?', [player])) {
      // 保留旧记录，进度只计当前清单中的装饰。
      if (!published.get(row.city_id)?.offers.has(row.element_id)) continue;
      if (!unlockedByCity.has(row.city_id)) unlockedByCity.set(row.city_id, new Set());
      unlockedByCity.get(row.city_id).add(row.element_id);
    }
    const routes = routeCatalog.map(({ region, playable, fullyPublished }) => {
      const completed = fullyPublished && playable.every(city =>
        owned.has(city.id) && unlockedByCity.get(city.id)?.size === city.unlocks.length);
      return { region, unlocked: true, completed, ready: playable.length > 0 };
    });
    return { owned, unlockedByCity, routes };
  }

  function visitedCity(player) {
    return get('SELECT city_id FROM footprint_journeys WHERE player_id = ?', [player])?.city_id;
  }

  function activeCity(player, journey) {
    const city = published.get(visitedCity(player));
    if (!city || !journey.owned.has(city.id)) return starter;
    return city.id;
  }

  function available(city, owned) {
    const unlockedSet = new Set(owned);
    return city.unlocks.filter(offer => !unlockedSet.has(offer.id)).slice(0, visibleCount).map(offer => offer.id);
  }

  function glimpse(city, journey) {
    const own = journey.unlockedByCity.get(city.id);
    const overlays = city.art.elements.filter(element => own?.has(element.id) && element.glimpse)
      .sort((a, b) => a.paintOrder - b.paintOrder).map(element => element.glimpse);
    const { file, width, height } = city.art.window;
    return { cityId: city.id, name: city.name, artRoot: files(city), file, width, height, overlays };
  }

  function progress(city, player, duplicate = false, journey = journeyProgress(player)) {
    const owned = Array.from(journey.unlockedByCity.get(city.id) || []);
    const window = journey.owned.has(city.id) ? available(city, owned) : [];
    const prices = Object.fromEntries(window.map(id => [id, city.offers.get(id).beanCost]));
    const videoReceipts = {};
    for (const id of window) {
      const offer = city.offers.get(id);
      if (offer.unlockMethod !== 'video') continue;
      const receipt = get(`SELECT intent_id FROM reward_intents WHERE player_id=? AND round_id='' AND placement=?
        AND action_index=0 AND completed_at IS NOT NULL AND consumed_at IS NULL`, [player, videoPlacement(city, offer)]);
      if (receipt) videoReceipts[id] = receipt.intent_id;
    }
    return { unlocked: owned, available: window, prices, videoReceipts, duplicate, routes: journey.routes,
      profile: safeProfile(get('SELECT * FROM players WHERE player_id = ?', [player])) };
  }

  function route(method, suffix, handler) {
    app[method]('/footprints' + suffix, (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const user = authenticate(req, res);
      if (user) handler(req, res, user);
    });
  }

  function cityEndpoint(handler) {
    return (req, res, user) => {
      const offers = req.get('X-Footprints-Video') === '1' ? published : beanCities;
      const city = offers.get(req.params.cityId || 'chongqing');
      if (!city || (!city.trialOnly && !city.unlocks.length)) return fail(res, '城市即将开放', 404, 'FOOTPRINT_CITY_UNKNOWN');
      const player = user.player_id;
      const journey = journeyProgress(player);
      return handler(req, res, player, city, journey);
    };
  }

  function requirePass(city, journey, res) {
    if (journey.owned.has(city.id)) return true;
    fail(res, '请先解锁这座城市', 409, 'FOOTPRINT_CITY_LOCKED');
    return false;
  }

  route('post', '/legacy-benefits/seen', (_req, res, user) => {
    run('UPDATE footprint_legacy_benefits SET seen_at=? WHERE player_id=? AND seen_at IS NULL', [now(), user.player_id]);
    ensurePersisted();
    ok(res, { seen: true });
  });

  route('get', '/home', (_req, res, user) => {
    const journey = journeyProgress(user.player_id);
    const city = published.get(activeCity(user.player_id, journey));
    ok(res, { glimpse: glimpse(city, journey) });
  });

  route('get', '', (_req, res, user) => {
    const player = user.player_id;
    const journey = journeyProgress(player);
    ok(res, { activeCityId: activeCity(player, journey), visitedCityId: visitedCity(player) || null,
      legacyBenefits: get('SELECT stars, beans FROM footprint_legacy_benefits WHERE player_id=? AND seen_at IS NULL', [player]),
      profile: safeProfile(user), routes: journey.routes, cities: directory.map(city => {
      const item = published.get(city.id);
      const { id, name, region, caption, completionQuote, shareFocus, trialOnly } = city;
      const owned = journey.owned.has(id);
      const available = Boolean(item && (item.unlocks.length || item.trialOnly));
      return { id, name, region, caption, completionQuote, shareFocus, trialOnly, available, owned,
        entryCost: available && !owned ? item.entryCost : undefined,
        count: journey.unlockedByCity.get(id)?.size || 0, total: item ? item.unlocks.length : 0 };
    }) });
  });

  route('get', '/cities/:cityId', cityEndpoint((_req, res, player, city, journey) => {
    const { canvas, title, blur, bases } = city.art;
    const owned = journey.owned.has(city.id);
    ensurePersisted();
    ok(res, { ...progress(city, player, false, journey), owned, entryCost: owned ? undefined : city.entryCost,
      scene: { id: city.id, name: city.name, canvas, title, blur, bases, artRoot: files(city), unlocks: sceneDecorations.get(city) } });
  }));

  route('post', '/cities/:cityId/pass', cityEndpoint((req, res, player, city) => {
    const result = withTransaction(() => {
      if (get('SELECT 1 FROM footprint_city_passes WHERE player_id = ? AND city_id = ?', [player, city.id])) return 'duplicate';
      if (req.body.expectedBeanCost !== undefined && req.body.expectedBeanCost !== city.entryCost) return 'price';
      if (get('SELECT mood_bean_balance FROM players WHERE player_id = ?', [player]).mood_bean_balance < city.entryCost) return 'short';
      run('INSERT INTO footprint_city_passes (player_id, city_id, paid_beans, created_at) VALUES (?, ?, ?, ?)', [player, city.id, city.entryCost, now()]);
      debit(player, city.entryCost);
      return 'paid';
    });
    if (result === 'price') return fail(res, '价格已更新，请确认后重试', 409, 'FOOTPRINT_PRICE_CHANGED');
    if (result === 'short') return fail(res, '开心豆不足，快去收集吧', 409, 'BEANS_INSUFFICIENT');
    ensurePersisted();
    const completed = result === 'paid' && beginnerCompletion?.(player, 'city', 1, city.id);
    ok(res, { ...progress(city, player, result === 'duplicate'), owned: true, ...completed });
  }));

  route('post', '/cities/:cityId/visits', cityEndpoint((_req, res, player, city, journey) => {
    if (!requirePass(city, journey, res)) return;
    if (visitedCity(player) !== city.id) {
      run('INSERT INTO footprint_journeys (player_id, city_id) VALUES (?, ?) ON CONFLICT(player_id) DO UPDATE SET city_id = excluded.city_id',
        [player, city.id]);
      ensurePersisted();
    }
    ok(res, { activeCityId: city.id });
  }));

  function debit(player, cost) {
    run('UPDATE players SET mood_bean_balance = mood_bean_balance - ?, asset_revision = asset_revision + 1, updated_at = ? WHERE player_id = ?',
      [cost, now(), player]);
  }

  function videoPlacement(city, offer) { return `footprints/${city.id}/${offer.id}`; }

  route('post', '/cities/:cityId/video-intents', cityEndpoint((req, res, player, city, journey) => {
    if (!requirePass(city, journey, res)) return;
    const offer = city.offers.get(req.body.elementId);
    if (offer?.unlockMethod !== 'video') return fail(res, '这个装饰不需要观看视频', 400, 'FOOTPRINT_VIDEO_INVALID');
    if (!available(city, unlocked(player, city.id)).includes(offer.id)) {
      return fail(res, '请先点亮目前可解锁的装饰', 409, 'FOOTPRINT_ELEMENT_NOT_AVAILABLE');
    }
    const intent = withTransaction(() => issueRewardIntent({ get, run, now }, {
      player, roundId: '', placement: videoPlacement(city, offer), index: 0, effectType: 'footprints',
      requestedAt: now(), minDelay: rewardDelay('footprints'),
    }));
    ensurePersisted();
    ok(res, intent);
  }));

  const purchase = cityEndpoint((req, res, player, city, journey) => {
    if (!requirePass(city, journey, res)) return;
    const offer = city.offers.get(req.body.elementId);
    if (!offer) return fail(res, '这个场景元素不存在', 400, 'FOOTPRINT_ELEMENT_UNKNOWN');
    const result = withTransaction(() => {
      const current = unlocked(player, city.id);
      if (current.includes(offer.id)) return 'duplicate';
      if (!available(city, current).includes(offer.id)) return 'early';
      if (req.body.expectedBeanCost !== undefined && req.body.expectedBeanCost !== offer.beanCost) return 'price';
      if (offer.unlockMethod === 'video') {
        const receipt = typeof req.body.intentId === 'string' && get(`SELECT intent_id FROM reward_intents
          WHERE intent_id=? AND player_id=? AND placement=? AND completed_at IS NOT NULL AND consumed_at IS NULL`,
          [req.body.intentId, player, videoPlacement(city, offer)]);
        if (!receipt) return 'video';
        run('UPDATE reward_intents SET consumed_at=?, claim_key=? WHERE intent_id=?', [now(), offer.id, receipt.intent_id]);
      } else if (get('SELECT mood_bean_balance FROM players WHERE player_id = ?', [player]).mood_bean_balance < offer.beanCost) return 'short';
      run('INSERT INTO footprint_unlocks (player_id, city_id, element_id, paid_beans, created_at) VALUES (?, ?, ?, ?, ?)',
        [player, city.id, offer.id, offer.beanCost, now()]);
      debit(player, offer.beanCost);
      return 'paid';
    });
    if (result === 'early') return fail(res, '请先点亮目前可解锁的装饰', 409, 'FOOTPRINT_ELEMENT_NOT_AVAILABLE');
    if (result === 'video') return fail(res, '请使用新版游戏，完整观看视频点亮装饰', 409, 'FOOTPRINT_VIDEO_REQUIRED');
    if (result === 'price') return fail(res, '价格已更新，请确认后重试', 409, 'FOOTPRINT_PRICE_CHANGED');
    if (result === 'short') return fail(res, `开心豆不足，需要 ${offer.beanCost} 颗`, 409, 'BEANS_INSUFFICIENT');
    ensurePersisted();
    const state = progress(city, player, result === 'duplicate');
    const completed = result === 'paid' && beginnerCompletion?.(player, 'element');
    ok(res, { ...state, footprintStars: state.profile.footprintStars, starsAdded: result === 'duplicate' ? 0 : 1, ...completed });
  });

  if (includeTrial && process.env.NODE_ENV === 'development' && process.env.ENABLE_GM_ROUTES === '1') {
    app.post('/debug/footprints/cities/:cityId/reset', (req, res) => {
      if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)) {
        return fail(res, '接口不存在或已下线', 404, 'ENDPOINT_NOT_FOUND');
      }
      const user = authenticate(req, res);
      if (!user) return;
      const city = published.get(req.params.cityId);
      if (!city || (!city.trialOnly && !city.unlocks.length)) return fail(res, '城市即将开放', 404, 'FOOTPRINT_CITY_UNKNOWN');
      const scope = [user.player_id, city.id];
      try {
        const refundedBeans = withTransaction(() => {
          const pass = get('SELECT paid_beans FROM footprint_city_passes WHERE player_id = ? AND city_id = ?', scope);
          const decorations = get('SELECT COUNT(*) AS count, COALESCE(SUM(paid_beans), 0) AS spent FROM footprint_unlocks WHERE player_id = ? AND city_id = ?', scope);
          let refund = decorations.spent;
          if (city.entryCost > 0) {
            const previousRefund = get('SELECT beans FROM footprint_ticket_refunds WHERE player_id=? AND city_id=?', scope);
            refund += Math.max(0, (pass?.paid_beans ?? 0) - (previousRefund?.beans ?? 0));
            run('DELETE FROM footprint_ticket_refunds WHERE player_id=? AND city_id=?', scope);
            run('DELETE FROM footprint_city_passes WHERE player_id=? AND city_id=? AND paid_beans > 0', scope);
          }
          run('DELETE FROM footprint_stars WHERE player_id=? AND city_id=?', scope);
          run('DELETE FROM footprint_unlocks WHERE player_id = ? AND city_id = ?', scope);
          run("DELETE FROM reward_intents WHERE player_id=? AND effect_type='footprints' AND placement GLOB ?",
            [user.player_id, `footprints/${city.id}/*`]);
          run('DELETE FROM footprint_journeys WHERE player_id = ? AND city_id = ?', scope);
          if ((city.entryCost > 0 && pass?.paid_beans > 0) || decorations.count) {
            run('UPDATE players SET mood_bean_balance = mood_bean_balance + ?, asset_revision = asset_revision + 1 WHERE player_id = ?',
              [refund, user.player_id]);
          }
          return refund;
        });
        ensurePersisted();
        const current = journeyProgress(user.player_id);
        ok(res, { refundedBeans, activeCityId: activeCity(user.player_id, current),
          profile: safeProfile(get('SELECT * FROM players WHERE player_id = ?', [user.player_id])) });
      } catch (_) {
        fail(res, '城市场景重置未确认，请重试', 500, 'FOOTPRINTS_RESET_FAILED');
      }
    });
  }

  route('post', '/cities/:cityId/unlocks', purchase);
  route('post', '/chongqing/unlocks', purchase);
  route('get', '/chongqing', cityEndpoint((_req, res, player, city, journey) => {
    ensurePersisted();
    const state = progress(city, player, false, journey);
    ok(res, { ...state, scene: { ...legacyScene,
      unlocks: legacyScene.unlocks.map(offer => ({ ...offer, beanCost: state.prices[offer.id] })) } });
  }));

  const playable = [...published.values()].filter(city => !city.trialOnly && city.unlocks.length > 0);
  return function taskCities(player) {
    const journey = journeyProgress(player);
    const active = activeCity(player, journey);
    const owned = city => journey.owned.has(city.id);
    const remaining = city => city.unlocks.length - (journey.unlockedByCity.get(city.id)?.size || 0);
    const unfinished = playable.filter(city => remaining(city) > 0);
    const target = unfinished.find(city => city.id === active) || unfinished.find(owned) || unfinished[0];
    return {
      cities: playable.filter(city => city.id !== starter).map(city => ({ id: city.id, name: city.name, owned: owned(city) })),
      elementCityId: target?.id,
      remainingElements: unfinished.reduce((sum, city) => sum + remaining(city), 0),
    };
  };
}

module.exports = { registerFootprints };
