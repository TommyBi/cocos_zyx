'use strict';
// 此目录构建时复制到微信开放数据域，不进入 Cocos 主域依赖图。
const { readScore, readOwner, readStars, rankFriends } = require('./ranking');
const canvas = wx.getSharedCanvas();
const ctx = canvas.getContext('2d');
const WIDTH = 398, ROW_HEIGHT = 78;
let height = 320, listHeight = 234;
const ink = '#6a4e3e', muted = '#8e765f';
let visible = false, key = '', scrollOffset = 0, generation = 0;
let ranking = { entries: [], self: null }, state = 'loading';
const avatars = new Map();
let portraitFrame;
let frameReady = false;
let starIcon;
let iconReady = false;
let showsStars = false;
const reported = new Set();

function report(stage, error) {
    if (reported.has(stage)) return;
    reported.add(stage);
    // 不记录好友资料或托管数据；区分读取失败和绘制失败。
    console.warn(`[WeChatFriends] ${stage} failed`, error && error.name || 'Error');
}

function text(value, x, y, size, color = ink, align = 'left') {
    ctx.font = `${size >= 26 ? 'bold ' : ''}${size}px sans-serif`;
    ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
    ctx.fillText(String(value), x, y);
}

function ellipsis(value, maxWidth) {
    let chars = Array.from(value || '微信好友');
    if (ctx.measureText(chars.join('')).width <= maxWidth) return chars.join('');
    while (chars.length && ctx.measureText(chars.join('') + '…').width > maxWidth) chars.pop();
    return chars.join('') + '…';
}

// 旧版微信 Canvas 也支持的圆角路径。
function roundedRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.bezierCurveTo(x + w, y, x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.bezierCurveTo(x + w, y + h, x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.bezierCurveTo(x, y + h, x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.bezierCurveTo(x, y, x, y, x + r, y);
    ctx.closePath();
}

function avatar(url, x, y, stars) {
    const size = 58, width = showsStars ? 48 : size, height = showsStars ? 41 : size;
    const left = showsStars ? x + 5 : x, top = showsStars ? y + 3 : y;
    ctx.save();
    try {
        if (showsStars && !frameReady) {
            roundedRect(x, y, size, 63, 10);
            ctx.fillStyle = '#fff2d6'; ctx.fill();
            ctx.strokeStyle = '#a98563'; ctx.lineWidth = 1.5; ctx.stroke();
        }
        ctx.save();
        try {
            roundedRect(left, top, width, height, 8);
            if (typeof ctx.clip === 'function') ctx.clip();
            ctx.fillStyle = '#ede7ce'; ctx.fill();
            const cached = avatars.get(url);
            if (cached && cached.ready) {
                // 微信原始头像在开放域直接绘制，按中心裁切，不拉伸非正方形头像。
                const w = cached.image.width, h = cached.image.height;
                const scale = Math.max(width / w, height / h), sw = width / scale, sh = height / scale;
                ctx.drawImage(cached.image, (w - sw) / 2, (h - sh) / 2, sw, sh, left, top, width, height);
            }
            else {
                // 轻盈的小芽作为缺省头像，无额外远程资源。
                // 用基础贝塞尔接口，避免部分微信 Canvas 缺少 ellipse 时整行停止绘制。
                ctx.fillStyle = '#a0b98a'; ctx.beginPath(); ctx.moveTo(x + 29, y + 32);
                ctx.bezierCurveTo(x + 7, y + 30, x + 12, y + 12, x + 29, y + 27);
                ctx.bezierCurveTo(x + 38, y + 7, x + 53, y + 18, x + 29, y + 32); ctx.fill();
                if (url && !cached) {
                    const image = wx.createImage();
                    const record = { image, ready: false }; avatars.set(url, record);
                    image.onload = () => {
                        if (avatars.get(url) !== record) return;
                        record.ready = true; if (visible) render();
                    };
                    image.onerror = () => { /* 保留小芽占位。 */ };
                    image.src = url;
                    // 只缓存最近浏览的头像，避免长好友榜一直持有全部头像。
                    if (avatars.size > 24) avatars.delete(avatars.keys().next().value);
                }
            }
        } finally {
            ctx.restore();
        }
        if (!showsStars) return;
        if (!portraitFrame) {
            portraitFrame = wx.createImage();
            portraitFrame.onload = () => { frameReady = true; if (visible) render(); };
            portraitFrame.src = 'openDataContext/travel_portrait.png';
        }
        if (frameReady) ctx.drawImage(portraitFrame, x - 1, y - 1, 60, 64);
        if (!starIcon) {
            starIcon = wx.createImage();
            starIcon.onload = () => { iconReady = true; if (visible) render(); };
            starIcon.src = 'openDataContext/footprint_star.png';
        }
        const label = stars == null ? '—' : String(stars);
        ctx.font = '16px sans-serif';
        const font = Math.min(16, 16 * 29 / Math.max(1, ctx.measureText(label).width));
        ctx.font = font + 'px sans-serif';
        const start = x + (size - 18 - ctx.measureText(label).width) / 2;
        if (iconReady) ctx.drawImage(starIcon, start, y + 44, 17, 17);
        text(label, start + 18, y + 53, font, ink);
    } catch (error) {
        report('avatar', error);
    } finally {
        ctx.restore();
    }
}

function row(entry, y, own) {
    if (own || entry.isSelf) {
        ctx.fillStyle = '#e6efd9'; ctx.fillRect(0, y, WIDTH, 66);
    }
    if (!own) text(entry.rank, 16, y + 33, 26, entry.rank <= 3 ? '#aa7046' : muted, 'center');
    avatar(entry.avatarUrl, own ? 8 : 62, y + 4, entry.stars);
    ctx.font = '24px sans-serif';
    const name = own ? (entry.rank ? `我 · 第${entry.rank}名` : '我 · 排名同步中') : `${entry.isSelf ? '我 · ' : ''}${entry.nickname}`;
    text(ellipsis(name, own ? 184 : 134), own ? 78 : 129, y + 33, 24);
    const score = entry.score.toLocaleString('en-US');
    ctx.font = 'bold 28px sans-serif';
    const scoreSize = Math.min(28, Math.floor(28 * 112 / Math.max(1, ctx.measureText(score).width)));
    text(score, WIDTH - 10, y + 33, scoreSize, ink, 'right');
    ctx.strokeStyle = '#e7dac1'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(8, y + 68); ctx.lineTo(WIDTH - 8, y + 68); ctx.stroke();
}

function render() {
    if (!visible) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    try {
        ctx.scale(canvas.width / WIDTH, canvas.height / height);
        if (state === 'loading') text('正在寻找好友的好成绩…', WIDTH / 2, 140, 24, muted, 'center');
        else if (state === 'error') {
            text('好友排名暂时没加载出来', WIDTH / 2, 126, 24, muted, 'center');
            text('下次回到首页时再看看吧', WIDTH / 2, 162, 24, muted, 'center');
        } else {
            const count = ranking.entries.length;
            if (count === 0) {
                text('好友们的好成绩，等你来开启', WIDTH / 2, 115, 24, muted, 'center');
                text('邀请好友一起消除吧', WIDTH / 2, 152, 24, muted, 'center');
            } else {
                ctx.save();
                try {
                    // 裁切仅包住滑动列表，自身名次始终固定在下方。
                    if (typeof ctx.clip === 'function') {
                        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(WIDTH, 0);
                        ctx.lineTo(WIDTH, listHeight); ctx.lineTo(0, listHeight); ctx.closePath(); ctx.clip();
                    }
                    const first = Math.floor(scrollOffset / ROW_HEIGHT);
                    const last = Math.min(count, Math.ceil((scrollOffset + listHeight) / ROW_HEIGHT));
                    for (let index = first; index < last; index++) {
                        const y = index * ROW_HEIGHT - scrollOffset;
                        if (typeof ctx.clip !== 'function' && (y < 0 || y + 70 > listHeight)) continue;
                        row(ranking.entries[index], y, false);
                    }
                } finally { ctx.restore(); }
                if (count * ROW_HEIGHT > listHeight) {
                    const thumb = Math.max(24, listHeight * listHeight / (count * ROW_HEIGHT));
                    ctx.fillStyle = '#c4cfae';
                    ctx.fillRect(WIDTH - 3, scrollOffset / maxScroll() * (listHeight - thumb), 3, thumb);
                }
                if (!ranking.entries.some(entry => !entry.isSelf))
                    text('邀请好友来，看看谁分数更高', WIDTH / 2, 170, 24, muted, 'center');
            }
            if (ranking.self) row(ranking.self, height - 70, true);
            else text('我的成绩同步后显示排名', WIDTH / 2, height - 37, 24, muted, 'center');
        }
    } catch (error) {
        report('render', error);
    } finally {
        ctx.restore();
    }
}

function api(method, options) {
    return new Promise((resolve, reject) => {
        try { wx[method](Object.assign({}, options, { success: resolve, fail: reject })); }
        catch (error) { reject(error); }
    });
}

function load() {
    const request = ++generation;
    state = 'loading'; render();
    // 三项均在开放数据域执行；任何一项失败都不伪装成空榜或未上榜。
    const starKey = key.replace('best_score', 'footprint_stars');
    const keyList = [key, `${key}_owner`];
    if (showsStars) keyList.push(starKey, `${starKey}_owner`);
    Promise.all([
        api('getFriendCloudStorage', { keyList }),
        api('getUserInfo', { openIdList: ['selfOpenId'], lang: 'zh_CN' }),
        api('getUserCloudStorage', { keyList }),
    ]).then(([friends, self, storage]) => {
        if (!visible || request !== generation) return;
        ranking = rankFriends(friends.data, key, self.data && self.data[0],
            readScore(storage.KVDataList, key), readOwner(storage.KVDataList, key),
            readStars(storage.KVDataList, key, readOwner(storage.KVDataList, key)));
        scrollOffset = 0;
        state = 'ready'; render();
    }, error => {
        if (!visible || request !== generation) return;
        report('storage', error);
        state = 'error'; render();
    });
}

function maxScroll() {
    return Math.max(0, ranking.entries.length * ROW_HEIGHT - listHeight);
}

wx.onMessage(message => {
    if (!message || message.fromEngine) return;
    if (message.type === 'friends:hide') {
        visible = false; generation++; avatars.clear();
        ranking = { entries: [], self: null };
        ctx.clearRect(0, 0, canvas.width, canvas.height);
    } else if (message.type === 'friends:show') {
        visible = true; showsStars = message.showsStars === true; key = message.key; scrollOffset = 0;
        height = Math.max(182, Math.round(canvas.height * WIDTH / Math.max(1, canvas.width)));
        listHeight = height - 86;
        // 宽高只能由主域设置，此处仅使用共享画布进行2D绘制。
        load();
    } else if (message.type === 'friends:scroll' && visible && state === 'ready') {
        if (!Number.isFinite(message.delta)) return;
        scrollOffset = Math.max(0, Math.min(maxScroll(), scrollOffset + message.delta));
        render();
    }
});
