const fs = require('node:fs');
const path = require('node:path');
const { DEFAULT_V22_DIFFICULTY_PROFILE, isDifficultyProfile } = require('./boardEngine');

function difficultyProfilePath(dbPath) {
  return path.resolve(process.env.DIFFICULTY_PROFILE_PATH || `${dbPath}.difficulty.json`);
}

function readDifficultyProfile(file) {
  let content;
  try { content = fs.readFileSync(file, 'utf8'); }
  catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
  const profile = JSON.parse(content);
  if (!isDifficultyProfile(profile)) throw new Error('出排配置字段或取值异常');
  return profile;
}

function getRoundDifficultyProfile(round) {
  return round.difficulty_profile_json ? JSON.parse(round.difficulty_profile_json) : undefined;
}

function readActiveDifficultyProfile(file) {
  return readDifficultyProfile(file) || DEFAULT_V22_DIFFICULTY_PROFILE;
}

function readDifficultyProfileForRules(dbPath, rulesVersion) {
  const override = process.env[`DIFFICULTY_PROFILE_V${rulesVersion}_PATH`]
    || (rulesVersion === 34 ? process.env.DIFFICULTY_PROFILE_V33_PATH : undefined);
  if (!override) return readActiveDifficultyProfile(difficultyProfilePath(dbPath));
  const profile = readDifficultyProfile(path.resolve(override));
  if (!profile) throw new Error(`找不到 V${rulesVersion} 出排配置`);
  return profile;
}

module.exports = { difficultyProfilePath, readDifficultyProfile, readActiveDifficultyProfile,
  readDifficultyProfileForRules, getRoundDifficultyProfile };
