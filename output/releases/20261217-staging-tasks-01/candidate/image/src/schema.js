/** 核心消除版本的唯一数据库结构与迁移入口。迁移与持久化成功后才能监听端口。 */
const { migrateDefaultNicknames } = require('./defaultNickname');
function migrateSchema(db) {
  db.run('BEGIN IMMEDIATE');
  try {
    db.run(`
      CREATE TABLE IF NOT EXISTS players (
        player_id TEXT PRIMARY KEY,
        device_id TEXT NOT NULL UNIQUE,
        wechat_openid TEXT,
        token TEXT NOT NULL UNIQUE,
        nickname TEXT NOT NULL DEFAULT '解忧玩家',
        avatar_url TEXT NOT NULL DEFAULT '',
        level INTEGER NOT NULL DEFAULT 1,
        experience INTEGER NOT NULL DEFAULT 0,
        mood_bean_balance INTEGER NOT NULL DEFAULT 0,
        total_mood_beans INTEGER NOT NULL DEFAULT 0,
        highest_single_game_score INTEGER NOT NULL DEFAULT 0,
        stamina_current INTEGER NOT NULL DEFAULT 10,
        stamina_updated_at INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS game_rounds (
        player_id TEXT NOT NULL,
        round_id TEXT NOT NULL,
        started_at INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        settled_at INTEGER,
        PRIMARY KEY (player_id, round_id)
      );
      CREATE TABLE IF NOT EXISTS stamina_share_claims (
        player_id TEXT NOT NULL,
        day_key TEXT NOT NULL,
        claim_id TEXT NOT NULL,
        claimed_at INTEGER NOT NULL,
        PRIMARY KEY (player_id, day_key),
        UNIQUE (player_id, claim_id)
      );
      CREATE TABLE IF NOT EXISTS round_settlements (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        player_id TEXT NOT NULL,
        round_id TEXT NOT NULL,
        score INTEGER NOT NULL,
        mood_token_count INTEGER NOT NULL DEFAULT 0,
        awarded_mood_beans INTEGER NOT NULL DEFAULT 0,
        payload_json TEXT NOT NULL DEFAULT '',
        result_json TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL,
        UNIQUE (player_id, round_id)
      );
      CREATE INDEX IF NOT EXISTS idx_players_high_score ON players(highest_single_game_score DESC);
      CREATE TABLE IF NOT EXISTS release_resets (
        generation TEXT PRIMARY KEY,
        applied_at INTEGER NOT NULL,
        player_count INTEGER NOT NULL
      );
    `);
    // 原地升级保留玩家资产和已结算对局。
    const playerColumns = db.exec('PRAGMA table_info(players)')[0].values.map((row) => row[1]);
    if (!playerColumns.includes('stamina_current')) db.run('ALTER TABLE players ADD COLUMN stamina_current INTEGER NOT NULL DEFAULT 10');
    if (!playerColumns.includes('stamina_updated_at')) db.run('ALTER TABLE players ADD COLUMN stamina_updated_at INTEGER NOT NULL DEFAULT 0');
    if (!playerColumns.includes('wechat_openid')) db.run('ALTER TABLE players ADD COLUMN wechat_openid TEXT');
    for (const column of ['hammer_count', 'wand_count', 'revive_card_count', 'asset_revision', 'security_version']) {
      if (!playerColumns.includes(column)) db.run(`ALTER TABLE players ADD COLUMN ${column} INTEGER NOT NULL DEFAULT 0`);
    }
    db.run(`CREATE TABLE IF NOT EXISTS tool_transactions (
      player_id TEXT NOT NULL, action_id TEXT NOT NULL, kind TEXT NOT NULL,
      item TEXT NOT NULL, round_id TEXT NOT NULL DEFAULT '', action_index INTEGER NOT NULL DEFAULT -1,
      target INTEGER NOT NULL DEFAULT -1, created_at INTEGER NOT NULL,
      PRIMARY KEY (player_id, action_id)
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_tool_round_action ON tool_transactions(player_id, round_id, action_index)
      WHERE kind = 'use';`);
    db.run('CREATE UNIQUE INDEX IF NOT EXISTS idx_players_wechat_openid ON players(wechat_openid) WHERE wechat_openid IS NOT NULL AND wechat_openid <> \'\'');
    db.run(`CREATE TABLE IF NOT EXISTS round_checkpoints (
      player_id TEXT NOT NULL, round_id TEXT NOT NULL,
      actions_json TEXT NOT NULL, operation_count INTEGER NOT NULL DEFAULT 0,
      score INTEGER NOT NULL DEFAULT 0, collected_blocks INTEGER NOT NULL DEFAULT 0,
      elapsed_ms INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL,
      session_token TEXT NOT NULL, resume_generation INTEGER NOT NULL DEFAULT 0,
      resume_request_id TEXT NOT NULL DEFAULT '', resume_payload_hash TEXT NOT NULL DEFAULT '',
      PRIMARY KEY (player_id, round_id)
    );`);

    migrateDefaultNicknames(db);

    const roundColumns = db.exec('PRAGMA table_info(game_rounds)')[0].values.map((row) => row[1]);
    if (!roundColumns.includes('seed')) db.run('ALTER TABLE game_rounds ADD COLUMN seed INTEGER NOT NULL DEFAULT 0');
    if (!roundColumns.includes('is_tutorial')) db.run('ALTER TABLE game_rounds ADD COLUMN is_tutorial INTEGER NOT NULL DEFAULT 0');
    // 已开局和历史补传继续使用原规则，新客户端显式选择进度规则。
    if (!roundColumns.includes('collection_rule')) db.run("ALTER TABLE game_rounds ADD COLUMN collection_rule TEXT NOT NULL DEFAULT 'legacy'");

    if (!roundColumns.includes('rules_version')) db.run('ALTER TABLE game_rounds ADD COLUMN rules_version INTEGER NOT NULL DEFAULT 1');
    // 在途旧局保持原道具校验协议，新局才强制服务端扣库存凭据。
    if (!roundColumns.includes('tool_rules_version')) db.run('ALTER TABLE game_rounds ADD COLUMN tool_rules_version INTEGER NOT NULL DEFAULT 0');

    const settlementColumns = db.exec('PRAGMA table_info(round_settlements)')[0].values.map((row) => row[1]);
    // 最早的线上库以 round_id 单列为主键，尚无幂等快照；统一迁移到玩家作用域。
    if (!settlementColumns.includes('id') || !settlementColumns.includes('payload_json') || !settlementColumns.includes('result_json')) {
      db.run(`
        CREATE TABLE round_settlements_core (
          id INTEGER PRIMARY KEY AUTOINCREMENT, player_id TEXT NOT NULL, round_id TEXT NOT NULL,
          score INTEGER NOT NULL, mood_token_count INTEGER NOT NULL DEFAULT 0,
          awarded_mood_beans INTEGER NOT NULL DEFAULT 0, payload_json TEXT NOT NULL DEFAULT '',
          result_json TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL,
          UNIQUE (player_id, round_id)
        );
        INSERT INTO round_settlements_core
          (player_id, round_id, score, mood_token_count, awarded_mood_beans, payload_json, result_json, created_at)
          SELECT player_id, round_id, score, mood_token_count, awarded_mood_beans,
            ${settlementColumns.includes('payload_json') ? 'payload_json' : "''"},
            ${settlementColumns.includes('result_json') ? 'result_json' : "''"}, created_at
          FROM round_settlements;
        DROP TABLE round_settlements;
        ALTER TABLE round_settlements_core RENAME TO round_settlements;
      `);
    }

    // 这些功能已退役。玩家余额、经验、最高分与历史结算均保留，不返还旧投入。
    // 周排行榜改为永久单局最高分榜，直接读取 players.highest_single_game_score，周表整体废弃。
    db.run(`
      DROP TABLE IF EXISTS official_art_actions;
      DROP TABLE IF EXISTS official_art_progress;
      DROP TABLE IF EXISTS reward_mail;
      DROP TABLE IF EXISTS app_state;
      DROP TABLE IF EXISTS weekly_stats;
      DROP INDEX IF EXISTS idx_week_happiness;
      DROP INDEX IF EXISTS idx_week_power;
    `);
    // 返还与清库存同一事务；版本标记和逐玩家凭据一起提交。
    db.run(`CREATE TABLE IF NOT EXISTS tool_inventory_refunds (
      player_id TEXT PRIMARY KEY, hammer_count INTEGER NOT NULL, wand_count INTEGER NOT NULL,
      awarded_beans INTEGER NOT NULL, created_at INTEGER NOT NULL
    );`);
    const schemaVersion = Number(db.exec('PRAGMA user_version')[0].values[0][0]);
    if (schemaVersion < 11) {
      db.run(`INSERT OR IGNORE INTO tool_inventory_refunds (player_id, hammer_count, wand_count, awarded_beans, created_at)
        SELECT player_id, hammer_count, wand_count, (hammer_count + wand_count) * 3,
          CAST(strftime('%s','now') AS INTEGER) * 1000 FROM players;
        UPDATE players SET mood_bean_balance = mood_bean_balance + (hammer_count + wand_count) * 3,
          hammer_count = 0, wand_count = 0, asset_revision = asset_revision + 1
          WHERE hammer_count > 0 OR wand_count > 0;`);
    }
    if (!roundColumns.includes('security_version')) db.run('ALTER TABLE game_rounds ADD COLUMN security_version INTEGER NOT NULL DEFAULT 0');
    if (!roundColumns.includes('difficulty_profile_json')) db.run('ALTER TABLE game_rounds ADD COLUMN difficulty_profile_json TEXT');
    db.run(`CREATE TABLE IF NOT EXISTS reward_intents (
      intent_id TEXT PRIMARY KEY, player_id TEXT NOT NULL, round_id TEXT NOT NULL,
      placement TEXT NOT NULL, action_index INTEGER NOT NULL, effect_type TEXT NOT NULL,
      session_hash TEXT NOT NULL, issued_at INTEGER NOT NULL, min_claim_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL, completed_at INTEGER, consumed_at INTEGER, claim_key TEXT NOT NULL DEFAULT '',
      UNIQUE(player_id, round_id, placement, action_index)
    );
    CREATE INDEX IF NOT EXISTS idx_reward_round ON reward_intents(player_id, round_id, action_index);
    CREATE TABLE IF NOT EXISTS risk_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT, event_key TEXT NOT NULL UNIQUE,
      player_id TEXT NOT NULL, round_id TEXT NOT NULL, code TEXT NOT NULL,
      category TEXT NOT NULL, weight INTEGER NOT NULL, occurrences INTEGER NOT NULL DEFAULT 1,
      first_seen INTEGER NOT NULL, last_seen INTEGER NOT NULL, evidence_json TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_risk_player_time ON risk_events(player_id, last_seen);
    CREATE TABLE IF NOT EXISTS risk_reviews (
      player_id TEXT PRIMARY KEY, status TEXT NOT NULL DEFAULT 'pending', notes TEXT NOT NULL DEFAULT '', updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS risk_admin_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT, action TEXT NOT NULL, actor TEXT NOT NULL,
      created_at INTEGER NOT NULL, detail_json TEXT NOT NULL
    );`);
    db.run(`CREATE TABLE IF NOT EXISTS footprint_unlocks (
      player_id TEXT NOT NULL, city_id TEXT NOT NULL, element_id TEXT NOT NULL,
      paid_beans INTEGER NOT NULL, created_at INTEGER NOT NULL,
      PRIMARY KEY (player_id, city_id, element_id)
    );`);
    db.run(`CREATE TABLE IF NOT EXISTS footprint_city_passes (
      player_id TEXT NOT NULL, city_id TEXT NOT NULL, paid_beans INTEGER NOT NULL, created_at INTEGER NOT NULL,
      PRIMARY KEY (player_id, city_id)
    );
    CREATE TABLE IF NOT EXISTS footprint_journeys (
      player_id TEXT PRIMARY KEY, city_id TEXT NOT NULL
    );`);
    db.run(`CREATE TABLE IF NOT EXISTS footprint_stars (
      player_id TEXT NOT NULL, city_id TEXT NOT NULL, element_id TEXT NOT NULL, earned_at INTEGER NOT NULL,
      PRIMARY KEY (player_id, city_id, element_id)
    );
    CREATE TRIGGER IF NOT EXISTS footprint_unlock_star AFTER INSERT ON footprint_unlocks BEGIN
      INSERT OR IGNORE INTO footprint_stars VALUES (NEW.player_id, NEW.city_id, NEW.element_id, NEW.created_at);
    END;
    CREATE TABLE IF NOT EXISTS footprint_ticket_refunds (
      player_id TEXT NOT NULL, city_id TEXT NOT NULL, beans INTEGER NOT NULL, refunded_at INTEGER NOT NULL,
      PRIMARY KEY (player_id, city_id)
    );
    CREATE TABLE IF NOT EXISTS footprint_legacy_benefits (
      player_id TEXT PRIMARY KEY, stars INTEGER NOT NULL, beans INTEGER NOT NULL, seen_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS footprint_policy_migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL);`);
    if (!db.exec('SELECT 1 FROM footprint_policy_migrations WHERE version=1').length) {
      const at = Date.now();
      db.run(`INSERT OR IGNORE INTO footprint_city_passes
        SELECT player_id, 'chongqing', 0, ? FROM players`, [at]);
      db.run(`INSERT INTO footprint_ticket_refunds
        SELECT p.player_id, city_id, paid_beans - 50, ? FROM footprint_city_passes p
        JOIN players USING (player_id) WHERE paid_beans > 50`, [at]);
      db.run(`INSERT OR IGNORE INTO footprint_stars
        SELECT u.player_id, city_id, element_id, u.created_at FROM footprint_unlocks u JOIN players USING (player_id);
        INSERT INTO footprint_legacy_benefits (player_id, stars, beans)
          SELECT player_id, (SELECT COUNT(*) FROM footprint_stars s WHERE s.player_id=p.player_id),
            COALESCE((SELECT SUM(beans) FROM footprint_ticket_refunds r WHERE r.player_id=p.player_id),0)
          FROM players p WHERE player_id IN (SELECT player_id FROM footprint_stars UNION SELECT player_id FROM footprint_ticket_refunds);
        UPDATE players SET asset_revision = asset_revision + 1,
          mood_bean_balance = mood_bean_balance + COALESCE((
            SELECT SUM(beans) FROM footprint_ticket_refunds WHERE player_id=players.player_id), 0)
        WHERE player_id IN (SELECT player_id FROM footprint_stars UNION SELECT player_id FROM footprint_ticket_refunds)`);
      db.run('INSERT INTO footprint_policy_migrations VALUES (1, ?)', [at]);
    }
    // 显式零豆通行资格兼容只查询票表的客户端服务版本。
    db.run(`CREATE TRIGGER IF NOT EXISTS footprint_free_chongqing AFTER INSERT ON players BEGIN
      INSERT OR IGNORE INTO footprint_city_passes(player_id, city_id, paid_beans, created_at)
        VALUES (NEW.player_id, 'chongqing', 0, NEW.created_at);
    END;
    CREATE TABLE IF NOT EXISTS footprint_chongqing_refunds (
      player_id TEXT PRIMARY KEY, beans INTEGER NOT NULL CHECK(beans > 0), refunded_at INTEGER NOT NULL
    );`);
    if (!db.exec('SELECT 1 FROM footprint_policy_migrations WHERE version=2').length) {
      const at = Date.now();
      db.run(`INSERT OR IGNORE INTO footprint_city_passes
        SELECT player_id, 'chongqing', 0, ? FROM players`, [at]);
      // 保留原票及此前已经退还的款项，本次仅补足实付与已退款之差。
      db.run(`INSERT INTO footprint_chongqing_refunds
        SELECT p.player_id, p.paid_beans - COALESCE(r.beans, 0), ?
        FROM footprint_city_passes p JOIN players USING(player_id)
        LEFT JOIN footprint_ticket_refunds r USING(player_id, city_id)
        WHERE p.city_id='chongqing' AND p.paid_beans > COALESCE(r.beans, 0)`, [at]);
      db.run(`UPDATE players SET mood_bean_balance = mood_bean_balance +
          (SELECT beans FROM footprint_chongqing_refunds WHERE player_id=players.player_id),
          asset_revision = asset_revision + 1
        WHERE player_id IN (SELECT player_id FROM footprint_chongqing_refunds);
        INSERT INTO footprint_legacy_benefits(player_id,stars,beans,seen_at)
          SELECT player_id,0,beans,NULL FROM footprint_chongqing_refunds WHERE beans > 0
        ON CONFLICT(player_id) DO UPDATE SET
          stars=CASE WHEN seen_at IS NULL THEN stars ELSE 0 END,
          beans=excluded.beans + CASE WHEN seen_at IS NULL THEN footprint_legacy_benefits.beans ELSE 0 END,
          seen_at=NULL;`);
      db.run('INSERT INTO footprint_policy_migrations VALUES (2, ?)', [at]);
    }
    db.run(`CREATE TABLE IF NOT EXISTS night_rounds (
      player_id TEXT PRIMARY KEY, round_id TEXT NOT NULL, version INTEGER NOT NULL, started_at INTEGER NOT NULL,
      plan_json TEXT NOT NULL, state_json TEXT NOT NULL, last_action TEXT, last_result TEXT
    );
    CREATE TABLE IF NOT EXISTS night_wins (
      player_id TEXT NOT NULL, level INTEGER NOT NULL, round_id TEXT NOT NULL UNIQUE, beans INTEGER NOT NULL,
      ads INTEGER NOT NULL, won_at INTEGER NOT NULL, PRIMARY KEY (player_id, level)
    );`);
    // 日累计和领取凭据独立于历史对局，旧结算没有可信的满行数，不能按分数倒推。
    // 空 day_key 表示每个账号限领一次的新手任务。
    db.run(`CREATE TABLE IF NOT EXISTS task_clears (
      player_id TEXT NOT NULL, day_key TEXT NOT NULL, cleared_rows INTEGER NOT NULL CHECK(cleared_rows > 0),
      PRIMARY KEY (player_id, day_key)
    );
    CREATE TABLE IF NOT EXISTS task_bombs (
      player_id TEXT NOT NULL, day_key TEXT NOT NULL, detonated_bombs INTEGER NOT NULL CHECK(detonated_bombs > 0),
      PRIMARY KEY (player_id, day_key)
    );
    CREATE TABLE IF NOT EXISTS task_claims (
      player_id TEXT NOT NULL, day_key TEXT NOT NULL, task_id TEXT NOT NULL,
      beans INTEGER NOT NULL CHECK(beans BETWEEN 1 AND 10), claimed_at INTEGER NOT NULL,
      PRIMARY KEY (player_id, day_key, task_id)
    );`);
    db.run('PRAGMA user_version = 20');
    db.run('COMMIT');
  } catch (error) {
    db.run('ROLLBACK');
    throw error;
  }
}
module.exports = { migrateSchema };
