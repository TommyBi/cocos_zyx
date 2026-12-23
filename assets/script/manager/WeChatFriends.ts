import { getWxApi } from './PlatformAdapter';
import { getEnvName } from './CloudService';

export const FRIEND_SCOPE = 'scope.WxFriendInteraction';

/** 好友成绩与实际 API 环境绑定；同一包在 release 写正式榜，在 develop/trial 写 Staging 榜。 */
export function friendScoreKey(): string {
    return getEnvName() === 'production' ? 'zyx_best_score_v1' : 'zyx_best_score_staging_v1';
}

type ScoreWrite = { owner: string; desired: number; acknowledgedOwner?: string; acknowledged: number; writing: boolean };
const writes: { [key: string]: ScoreWrite } = {};

/** 仅传服务端档案值；串行合并写入，异步旧请求不会把新纪录覆盖回去。失败留待下次档案同步重试。 */
export function syncConfirmedFriendScore(playerId: string, score: number, onSynced?: () => void): void {
    syncConfirmedValue(friendScoreKey(), playerId, score, onSynced);
}

export function syncConfirmedFootprintStars(playerId: string, stars?: number): void {
    syncConfirmedValue(friendScoreKey().replace('best_score', 'footprint_stars'), playerId, stars);
}

function syncConfirmedValue(key: string, playerId: string, score: number, onSynced?: () => void): void {
    const wxApi = getWxApi();
    if (!playerId || !Number.isSafeInteger(score) || score < 0
        || !wxApi || typeof wxApi.setUserCloudStorage !== 'function') return;
    const state = writes[key] || (writes[key] = { owner: playerId, desired: score, acknowledged: -1, writing: false });
    state.desired = state.owner === playerId ? Math.max(state.desired, score) : score;
    state.owner = playerId;
    if (state.writing || (state.acknowledgedOwner === playerId && state.acknowledged === state.desired)) return;
    const write = (): void => {
        const value = state.desired, owner = state.owner;
        state.writing = true;
        const failed = (): void => { state.writing = false; };
        try {
            wxApi.setUserCloudStorage({
                // 微信自身资料可能只返回selfOpenId别名，用同次托管的账号标记精确识别自身。
                KVDataList: [{ key, value: String(value) }, { key: `${key}_owner`, value: owner }],
                success: () => {
                    state.acknowledgedOwner = owner;
                    state.acknowledged = value;
                    state.writing = false;
                    if (state.owner !== owner || state.desired !== value) write();
                    else if (onSynced) onSynced();
                },
                fail: failed,
            });
        } catch (_) { failed(); }
    };
    write();
}

/** 单向通知；好友昵称、头像、openid 和排名数据始终留在开放数据域。 */
export function postFriendMessage(type: string, extra: object = {}): boolean {
    const wxApi = getWxApi();
    if (!wxApi || typeof wxApi.getOpenDataContext !== 'function') return false;
    try {
        wxApi.getOpenDataContext().postMessage({ type, key: friendScoreKey(), ...extra });
        return true;
    } catch (_) { return false; }
}
