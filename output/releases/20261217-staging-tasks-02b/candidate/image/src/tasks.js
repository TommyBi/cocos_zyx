'use strict';

const dayMs = 86400000;
const chinaOffsetMs = 8 * 3600000;
const checkinRewards = [1, 2, 3, 4, 5, 6, 10];
const chinaDay = at => new Date(at + chinaOffsetMs).toISOString().slice(0, 10);
const roundScore = 500;
const shortGoals = { score: 3000, collect: 300, rounds: 3 };
const shortPairs = [['rounds', 'score'], ['collect', 'rounds'], ['score', 'collect']];

// 每个目标都有固定的领取 ID，进度从同一份累计记录计算，领完不会清零。
const beginnerRewards = {
  clear:   [1, 1, 1, 1, 2],
  element: [1, 1, 2, 2, 3],
  checkin: [1, 1, 2, 2, 3],
  night:   [1, 2, 2, 3, 3],
  city:    [2, 3, 3, 3, 3],
};
const milestones = [];
for (let n = 1; n <= 5; n++) {
  for (const kind of ['clear', 'element', 'checkin', 'night']) milestones.push([kind, n]);
}
// 等玩家熟悉各个玩法并攒下开心豆后，再引导解锁付费城市。
milestones.push(['city', 1], ['specificCity', 'chengdu'], ['city', 2], ['specificCity', 'kunming'],
  ['city', 3], ['city', 4], ['city', 5]);

function task(id, kind, target, count, reward, claimed, city) {
  const when = id.startsWith('daily-') ? '' : '累计';
  const [title, description] = {
    clear: ['消除心情块', '累计消除' + target + '行' + (when ? '并结算' : '')],
    bomb: ['引爆炸弹', '累计引爆' + target + '枚炸弹'],
    score: ['单局得分', '单局达到' + target + '分'],
    collect: ['收集心情块', '累计收集' + target + '个心情块'],
    rounds: ['多局达分', target + '局各达' + roundScore + '分'],
    element: ['点亮风景', when + '点亮' + target + '个场景元素'],
    checkin: ['每日签到', when + '签到' + target + '次'],
    night: ['心情收纳铺', when + '通关心情收纳铺' + target + '关'],
    city: ['解锁城市', '除重庆外，累计解锁' + target + '座城市'],
    specificCity: ['解锁' + city?.name, '在足迹中解锁' + city?.name],
  }[kind];
  return { id, kind, title, description, target, progress: Math.min(count, target), reward, claimed,
    ...(city?.id ? { cityId: city.id } : {}) };
}

function beginnerTask(counts, claimed, cities, elementCityId) {
  for (const [kind, goal] of milestones) {
    const id = 'beginner-' + kind + '-' + goal;
    if (claimed.has(id)) continue;
    if (kind === 'specificCity') {
      const city = cities.find(c => c.id === goal);
      if (!city) continue;
      return task(id, kind, 1, Number(city.owned), 3, false, city);
    }
    if (kind === 'city' && goal > cities.length) continue;
    if (kind === 'element' && !elementCityId && counts.element < goal) continue;
    const city = kind === 'city' ? cities.find(c => !c.owned) : kind === 'element' ? { id: elementCityId } : null;
    return task(id, kind, goal, counts[kind], beginnerRewards[kind][goal - 1], false, city);
  }
  return null;
}

const dailyGoals = { clear: 500, bomb: 100, element: 5, night: 5, clearMore: 750 };
const previousDailyTargets = { 'daily-checkin': 1, 'daily-clear': 5, 'daily-element': 1, 'daily-clear-more': 10, 'daily-night': 1 };
function dailyTasks({ today, claimed, elementCityId, remainingElements }) {
  const daily = (kind, target, id = 'daily-' + kind) => {
    // 当天已领取的旧任务按原目标、实际到账数展示，更新不会补发或撤回奖励。
    const paid = claimed.get(id);
    const goal = paid === 1 ? previousDailyTargets[id] : target;
    return task(id, kind, goal, paid ? goal : today[kind], paid ?? 2, claimed.has(id),
      kind === 'element' ? { id: elementCityId } : null);
  };
  // 今日已点亮也计入可完成总量，避免每次点亮都降低目标。
  // 同一天上新或回退城市后，已领的点亮与替代消行任务一直占用同一个名额。
  const lit = claimed.has('daily-element');
  const available = today.element + remainingElements;
  const useElement = lit || (!claimed.has('daily-clear-more') && available > 0);
  const elementGoal = Math.max(1, Math.min(dailyGoals.element, lit ? today.element : available));
  // 当天已领过旧签到任务的玩家保留对应记录，防止切换任务后多领一份。
  return [daily('clear', dailyGoals.clear),
    claimed.has('daily-checkin') ? daily('checkin', 1) : daily('bomb', dailyGoals.bomb),
    useElement ? daily('element', elementGoal) : daily('clear', dailyGoals.clearMore, 'daily-clear-more'),
    daily('night', dailyGoals.night)];
}

// 成功写入的真实增量与未封顶累计值一起判断，单局跨过目标也只提示当前这一项。
function reachedNow({ beginner, counts, cities }, change) {
  if (!change || !beginner || beginner.progress < beginner.target) return false;
  if (change.kind === 'city') {
    if (beginner.kind === 'specificCity') return beginner.cityId === change.cityId;
    if (!cities.some(city => city.id === change.cityId && city.owned)) return false;
  }
  return beginner.kind === change.kind && counts[beginner.kind] - change.amount < beginner.target;
}

function registerTasks({ app, all, get, run, withTransaction, ensurePersisted, authenticate, ok, fail, safeProfile, now, taskCities }) {
  function progress(player, day, at) {
    const start = Math.floor((at + chinaOffsetMs) / dayMs) * dayMs - chinaOffsetMs;
    const end = start + dayMs;
    const claimed = new Map(all("SELECT task_id, beans FROM task_claims WHERE player_id=? AND day_key IN ('',?)",
      [player, day]).map(row => [row.task_id, row.beans]));
    const total = get("SELECT COUNT(*) AS n FROM task_claims WHERE player_id=? AND task_id='checkin'", [player]).n;
    const signed = claimed.has('checkin');
    const checkin = { day: (total - Number(signed)) % checkinRewards.length + 1, signed, total, rewards: checkinRewards };
    const { cities, elementCityId, remainingElements } = taskCities(player);
    const clears = get(`SELECT COALESCE(SUM(cleared_rows),0) AS total,
      COALESCE(SUM(CASE WHEN day_key=? THEN cleared_rows END),0) AS today FROM task_clears WHERE player_id=?`, [day, player]);
    const elements = get(`SELECT COUNT(*) AS total, COUNT(CASE WHEN earned_at>=? AND earned_at<? THEN 1 END) AS today
      FROM footprint_stars WHERE player_id=?`, [start, end, player]);
    const wins = get(`SELECT COUNT(*) AS total, COUNT(CASE WHEN won_at>=? AND won_at<? THEN 1 END) AS today
      FROM night_wins WHERE player_id=? AND round_id NOT GLOB 'p-*'`, [start, end, player]);
    const counts = { checkin: total, clear: clears.total, element: elements.total, night: wins.total,
      city: cities.filter(city => city.owned).length };
    const beginner = beginnerTask(counts, claimed, cities, elementCityId);
    const today = { checkin: Number(signed), clear: clears.today, element: elements.today, night: wins.today };
    return { beginner, counts, cities, claimed, elementCityId, remainingElements, today, checkin, end };
  }

  // 只读取当天通过完整安全重放的结算，排除存档、放弃和旧协议。日期同时决定两项短任务。
  function shortTasks(player, at, end, claimed) {
    const counts = get(`SELECT COALESCE(MAX(s.score),0) AS score,
      COALESCE(SUM(s.mood_token_count),0) AS collect, COUNT(CASE WHEN s.score>=? THEN 1 END) AS rounds
      FROM round_settlements s JOIN game_rounds r ON r.player_id=s.player_id AND r.round_id=s.round_id
      WHERE s.player_id=? AND s.created_at>=? AND s.created_at<? AND r.status='settled' AND r.security_version=1`,
    [roundScore, player, end - dayMs, end]);
    const pair = shortPairs[Math.floor((at + chinaOffsetMs) / dayMs) % shortPairs.length];
    return pair.map(kind => {
      const id = 'daily-' + kind;
      return task(id, kind, shortGoals[kind], counts[kind], 1, claimed.has(id));
    });
  }

  function board(player, day, at, expanded, change) {
    const state = progress(player, day, at);
    const { beginner, checkin, end } = state;
    const completed = reachedNow(state, change) ? { beginnerCompleted: beginner } : {};
    state.today.bomb = get('SELECT detonated_bombs FROM task_bombs WHERE player_id=? AND day_key=?',
      [player, day])?.detonated_bombs || 0;
    const daily = dailyTasks(state);
    if (expanded) daily.unshift(...shortTasks(player, at, end, state.claimed));
    return { day, serverTime: new Date(at).toISOString(), resetAt: new Date(end).toISOString(), checkin, beginner, daily, ...completed };
  }

  function claim(player, id, day, at, expanded) {
    const key = id.startsWith('beginner-') ? '' : day;
    if (get('SELECT 1 FROM task_claims WHERE player_id=? AND day_key=? AND task_id=?', [player, key, id])) return 0;
    const { beginner, checkin, daily } = board(player, day, at, expanded);
    let beans;
    if (id === 'checkin') {
      beans = checkin.rewards[checkin.day - 1];
    } else {
      const target = beginner?.id === id ? beginner : daily.find(item => item.id === id);
      if (!target || target.progress < target.target) return null;
      beans = target.reward;
    }
    run('INSERT INTO task_claims (player_id, day_key, task_id, beans, claimed_at) VALUES (?,?,?,?,?)',
      [player, key, id, beans, at]);
    run(`UPDATE players SET mood_bean_balance=mood_bean_balance+?, total_mood_beans=total_mood_beans+?,
      asset_revision=asset_revision+1, updated_at=? WHERE player_id=?`, [beans, beans, at, player]);
    return beans;
  }

  function handle(req, res) {
    try {
      const user = authenticate(req, res);
      if (!user) return;
      const player = user.player_id;
      const at = now();
      const day = chinaDay(at);
      // 老客户端只能绘制四行，查询和领奖回执必须使用同一种布局。
      const expanded = req.get('X-Daily-Tasks') === '2';
      let awardedBeans = 0;
      if (req.method === 'POST') {
        const body = req.body;
        if (typeof body.id !== 'string' || !/^[A-Za-z0-9-]{1,64}$/.test(body.id)
            || typeof body.day !== 'string' || Object.keys(body).length !== 2) {
          return fail(res, '领取信息无效', 400, 'REQUEST_INVALID');
        }
        if (body.day !== day) return fail(res, '新的一天到了，请刷新任务', 409, 'TASK_DAY_CHANGED');
        awardedBeans = withTransaction(() => claim(player, body.id, day, at, expanded));
        if (awardedBeans === null) return fail(res, '任务尚未完成，请刷新进度', 409, 'TASK_NOT_READY');
      }
      // 落盘失败后的重试和主动刷新同样要确认，避免把只存在于内存中的奖励展示给玩家。
      ensurePersisted();
      const profile = safeProfile(awardedBeans ? get('SELECT * FROM players WHERE player_id=?', [player]) : user);
      const change = awardedBeans && req.body.id === 'checkin' ? { kind: 'checkin', amount: 1 } : null;
      ok(res, { ...board(player, day, at, expanded, change), profile, awardedBeans });
    } catch (error) {
      console.error('[tasks]', error.message);
      fail(res, '任务进度暂未确认，请重试', 500, 'TASK_UNAVAILABLE');
    }
  }

  app.get('/v1/cocos-zyx/tasks', handle);
  app.post('/v1/cocos-zyx/tasks/claim', handle);
  return function beginnerCompletion(player, kind, amount = 1, cityId) {
    const at = now();
    const state = progress(player, chinaDay(at), at);
    return reachedNow(state, { kind, amount, cityId }) ? { beginnerCompleted: state.beginner } : {};
  };
}

module.exports = { chinaDay, registerTasks };
