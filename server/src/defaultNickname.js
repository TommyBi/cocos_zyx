const crypto = require('node:crypto');

const REGISTRATION_NAMES = [
  '小满', '春日', '谷雨', '芒种', '立夏', '仲夏', '浅秋', '初冬', '冬至', '霜降', '白露', '惊蛰',
  '暖阳', '晨曦', '朝露', '日初', '晓星', '暮云', '晚晴', '落霞', '暮色', '月白', '星眠', '灯初',
  '晚风', '清风', '微雨', '小雨', '听雨', '细雪', '初雪', '流云', '云晴', '轻岚', '雨霁', '薄霜',
  '小芽', '青禾', '南枝', '青苔', '桐叶', '杉杉', '竹语', '松果', '青穗', '兰芽', '青槐', '柳汀',
  '山茶', '木槿', '海棠', '栀子', '铃兰', '茉莉', '鸢尾', '白芷', '花眠', '春桃', '樱晴', '野蔷薇',
  '山岚', '云岫', '鹿鸣', '林深', '松间', '山屿', '青崖', '南山', '远黛', '石泉', '雨林', '竹溪',
  '溪声', '微澜', '江月', '潮生', '听潮', '沐川', '白帆', '舟舟', '汀兰', '泊月', '海盐', '清潭',
  '月芽', '弯月', '星野', '星河', '星屿', '萤火', '萤萤', '银砂', '星灯', '星岑', '月影', '云栖',
  '团团', '安安', '眠眠', '柚柚', '桃桃', '禾禾', '小喜', '拾光', '初见', '暖暖', '阿梨', '浅浅',
  '栗子', '青柚', '糖栗', '甜橙', '山楂', '豆沙', '青梅', '桂花糕', '杏仁酥', '白桃', '糯米', '蜜柑',
  '小鹿', '小雀', '云雀', '松鼠', '小雁', '白鹭', '布谷', '雀儿', '海鸥', '池鱼', '飞鱼', '猫爪',
  '慢慢', '巷尾', '远行', '归舟', '沿溪', '晴川', '风铃', '纸鹤', '信笺', '小桥', '长街', '借月',
];

const ADJECTIVES = ['美丽的', '快乐的', '勇敢的', '温柔的', '机灵的', '幸运的', '恬静的', '活泼的', '善良的', '可爱的'];
const ANIMALS = ['狐狸', '天鹅', '小熊', '猫咪', '兔子', '企鹅', '小鹿', '松鼠', '熊猫', '海豚', '柴犬', '考拉'];
const LEGACY_ADJECTIVES = { 狡猾的: '机灵的', 慵懒的: '温柔的' };
const replacements = new Map();
for (const adjective of [...ADJECTIVES, ...Object.keys(LEGACY_ADJECTIVES)]) {
  for (const animal of ANIMALS) {
    replacements.set(adjective + animal,
      (LEGACY_ADJECTIVES[adjective] || adjective) + (animal.startsWith('小') ? animal : '小' + animal));
  }
}

function createRegistrationNickname() {
  return REGISTRATION_NAMES[crypto.randomInt(REGISTRATION_NAMES.length)];
}

function createDefaultNickname() {
  const adjective = ADJECTIVES[crypto.randomInt(ADJECTIVES.length)];
  const animal = ANIMALS[crypto.randomInt(ANIMALS.length)];
  return adjective + (animal.startsWith('小') ? animal : '小' + animal);
}

function normalizeDefaultNickname(nickname, avatarUrl, playerId) {
  // 只识别原生成器的完整白名单组合；已授权头像及其他昵称均保留。
  if (avatarUrl) return nickname;
  if (playerId && ['解忧玩家', '顺心朋友'].includes(nickname)) {
    // 最早的通用默认名使用账号哈希分配，离线演练与实际迁移得到同一结果。
    const seed = crypto.createHash('sha256').update(playerId).digest();
    const animal = ANIMALS[seed[1] % ANIMALS.length];
    return ADJECTIVES[seed[0] % ADJECTIVES.length] + (animal.startsWith('小') ? animal : '小' + animal);
  }
  return replacements.get(nickname) || nickname;
}

function migrateDefaultNicknames(db) {
  const rows = db.exec('SELECT player_id, nickname, avatar_url FROM players')[0]?.values || [];
  let changed = 0;
  for (const [playerId, nickname, avatarUrl] of rows) {
    const next = normalizeDefaultNickname(nickname, avatarUrl, playerId);
    if (next === nickname) continue;
    // updated_at 参与同分排序，改名不能改变排行；版本递增以通知旧客户端刷新资料。
    db.run('UPDATE players SET nickname = ?, asset_revision = asset_revision + 1 WHERE player_id = ? AND nickname = ?',
      [next, playerId, nickname]);
    changed += db.getRowsModified();
  }
  return changed;
}

module.exports = { createRegistrationNickname, createDefaultNickname, normalizeDefaultNickname, migrateDefaultNicknames };
