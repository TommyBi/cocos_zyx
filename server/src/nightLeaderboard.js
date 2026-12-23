'use strict';

const PAGE_SIZE = 50;

// 每人沿 night_wins 的 (player_id, level) 主键倒序取一行。窗口只按通关者排名，
// 再给前 50 和本人补上当前昵称、头像、足迹星数。未上榜的本人也沿用同一份头像资料。
const standings = `
  WITH ranked AS (
    SELECT p.player_id, w.level,
           ROW_NUMBER() OVER (ORDER BY w.level DESC, w.won_at ASC, p.player_id ASC) AS rank
    FROM players p
    JOIN night_wins w ON w.rowid = (
      SELECT rowid FROM night_wins
      WHERE player_id = p.player_id AND level > 0 AND round_id NOT GLOB 'p-*'
      ORDER BY level DESC LIMIT 1
    )
    WHERE NOT EXISTS (
      SELECT 1 FROM risk_reviews r WHERE r.player_id = p.player_id AND r.status = 'confirmed'
    )
  ), visible AS (
    SELECT player_id, rank, level FROM ranked WHERE rank <= ?2 OR player_id = ?1
    UNION ALL
    SELECT ?1, 0, 0 WHERE NOT EXISTS (SELECT 1 FROM ranked WHERE player_id = ?1)
  )
  SELECT r.rank, r.level, p.nickname, p.avatar_url AS avatarUrl, r.player_id = ?1 AS isSelf,
         (SELECT COUNT(*) FROM footprint_stars s WHERE s.player_id = p.player_id) AS footprintStars
  FROM visible r JOIN players p ON p.player_id = r.player_id
  ORDER BY r.rank`;

function registerNightLeaderboard({ app, all, authenticate, ok, fail }) {
  app.get('/v1/cocos-zyx/night/leaderboard', (req, res) => {
    try {
      const user = authenticate(req, res);
      if (!user) return;
      const rows = all(standings, [user.player_id, PAGE_SIZE]).map(row => ({
        rank: row.rank, level: row.level, nickname: row.nickname, avatarUrl: row.avatarUrl,
        footprintStars: row.footprintStars, isSelf: Boolean(row.isSelf),
      }));
      const self = rows.find(row => row.isSelf);
      ok(res, { list: rows.filter(row => row.rank > 0 && row.rank <= PAGE_SIZE), self });
    } catch (error) {
      console.error('[night-leaderboard]', error.message);
      fail(res, '收纳铺排行榜暂不可用', 500);
    }
  });
}

module.exports = { registerNightLeaderboard };
