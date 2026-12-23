(() => {
    const canvas = document.getElementById('GameCanvas');
    const container = document.createElement('aside');
    container.id = 'preview-ad-intervals';
    container.hidden = true;
    container.innerHTML = `
        <div class="ad-interval-card">
            <span>本段消行</span>
            <div><strong data-rows>0</strong> 行</div>
            <time data-clock>0:00</time>
            <button type="button" aria-controls="preview-ad-history" aria-expanded="false">广告记录</button>
        </div>
        <section id="preview-ad-history" class="ad-interval-history" aria-label="本局广告记录" hidden>
            <h2>本局广告记录</h2>
            <p data-baseline></p>
            <ol data-entries></ol>
            <p data-empty>看完第一条广告后显示记录。</p>
        </section>`;
    document.body.append(container);

    const rowsLabel = container.querySelector('[data-rows]');
    const clock = container.querySelector('[data-clock]');
    const toggle = container.querySelector('button');
    const history = container.querySelector('section');
    const baseline = history.querySelector('[data-baseline]');
    const entries = history.querySelector('[data-entries]');
    const empty = history.querySelector('[data-empty]');
    const storageKey = 'zyx_preview_ad_intervals_v1';
    const adNames = { clear: '清屏救场', balloon: '气球救场', revive: '复活', tool: '魔法棒', lightning: '闪电', hammer: '锤子' };
    let board;
    let Game;
    let game;
    let stats;
    let finishedAt;

    function duration(ms) {
        const seconds = Math.floor(ms / 1000);
        return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    }

    function adTimes(entry) {
        const offer = entry.offeredMs === undefined ? '' : `出现 ${duration(entry.offeredMs)} · `;
        return `${offer}点广告 ${duration(entry.clickedMs)} · 看完 ${duration(entry.completedMs)}`;
    }

    function save() {
        try { localStorage.setItem(storageKey, JSON.stringify(stats)); } catch (_) { /* 页面内仍可查看。 */ }
    }

    function setHistoryOpen(open) {
        toggle.setAttribute('aria-expanded', String(open));
        history.hidden = !open;
    }

    toggle.addEventListener('click', () => setHistoryOpen(history.hidden));
    document.addEventListener('pointerdown', event => {
        if (!history.hidden && !container.contains(event.target)) setHistoryOpen(false);
    }, true);
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !history.hidden) {
            setHistoryOpen(false);
            toggle.focus();
        }
    });

    function renderHistory() {
        baseline.textContent = stats.previousAds
            ? `本局有 ${stats.previousAds} 次较早的广告缺少间隔记录。从启用计数时起统计。`
            : '每段从开局或上一次看完广告开始计时。';
        toggle.textContent = stats.entries.length ? `记录 ${stats.entries.length}` : '广告记录';
        empty.hidden = stats.entries.length > 0;
        entries.replaceChildren(...stats.entries.map(entry => {
            const item = document.createElement('li');
            const title = document.createElement('strong');
            title.textContent = `第 ${entry.index} 次 · ${entry.name} · 消 ${entry.rows} 行`;
            const times = document.createElement('div');
            times.textContent = adTimes(entry);
            item.append(title, times);
            return item;
        }));
    }

    function trackRound(currentGame) {
        if (game === currentGame && stats?.roundId === board.cloudRoundId) return;
        game = currentGame;
        finishedAt = undefined;
        setHistoryOpen(false);
        let saved;
        try { saved = JSON.parse(localStorage.getItem(storageKey)); } catch (_) { /* 从棋盘读取当前进度。 */ }
        if (saved?.roundId === board.cloudRoundId && Array.isArray(saved.entries)) {
            stats = saved;
        } else {
            const previousAds = board.roundActions.filter(action =>
                ['rescueClear', 'balloon', 'revive', 'lightningTool'].includes(action.type)).length
                + board.roundToolClaims.magicWand;
            stats = {
                roundId: board.cloudRoundId, previousAds,
                rows: previousAds ? board.roundClearedRows : 0,
                elapsedMs: previousAds ? game.getRoundElapsedMs() : 0,
                entries: [],
            };
            save();
        }
        renderHistory();
    }

    function recordAd(currentGame, name, clickedMs, offeredMs) {
        trackRound(currentGame);
        const completedMs = game.getRoundElapsedMs();
        const entry = {
            index: stats.previousAds + stats.entries.length + 1,
            name,
            rows: Math.max(0, board.roundClearedRows - stats.rows),
            offeredMs: offeredMs >= stats.elapsedMs ? offeredMs - stats.elapsedMs : undefined,
            clickedMs: Math.max(0, clickedMs - stats.elapsedMs),
            completedMs: Math.max(0, completedMs - stats.elapsedMs),
        };
        stats.entries.push(entry);
        stats.rows = board.roundClearedRows;
        stats.elapsedMs = completedMs;
        save();
        rowsLabel.textContent = '0';
        clock.textContent = '0:00';
        renderHistory();
        console.info(`[广告间隔] 第 ${entry.index} 次 · ${entry.name} · 消 ${entry.rows} 行 · ${adTimes(entry)}`);
    }

    function connect() {
        if (Game) return;
        if (!window.cc || !window.__require) return;
        let currentGameClass;
        let rewardIcon;
        try {
            currentGameClass = window.__require('ZyxGame').default;
            board = window.__require('ZyxGameModule').zyxGameModule;
            rewardIcon = window.__require('ShareReward').getRewardOfferIcon;
        } catch (_) { return; } // 等待游戏分包加载。
        if (!currentGameClass?.prototype.showRewardOffer || !board || !rewardIcon) return;
        Game = currentGameClass;
        const showRewardOffer = Game.prototype.showRewardOffer;
        Game.prototype.showRewardOffer = function (onResult, placement = 'rescue') {
            if (rewardIcon(placement, board.rulesVersion) !== 'video' || !board.cloudRoundId) {
                return showRewardOffer.call(this, onResult, placement);
            }
            const roundId = board.cloudRoundId;
            const clickedMs = this.getRoundElapsedMs();
            const offeredMs = placement === 'rescue'
                ? board.roundActions.findLast(action => action.type === 'rescueOffer')?.elapsedMs : undefined;
            const name = adNames[placement === 'rescue' ? (this.rescueBalloon ? 'balloon' : 'clear') : placement];
            return showRewardOffer.call(this, rewarded => {
                try {
                    if (rewarded && roundId === board.cloudRoundId) recordAd(this, name, clickedMs, offeredMs);
                } catch (error) {
                    console.warn('[广告间隔] 记录失败', error);
                }
                onResult(rewarded);
            }, placement);
        };

        const eliminateFullRows = board.eliminateFullRows;
        board.eliminateFullRows = function () {
            const result = eliminateFullRows.call(this);
            // 仍用棋盘的满行总数，跳过广告救场自身触发的连消。
            if (stats?.roundId === this.cloudRoundId && this.actionSource === 'video' && result.clearedRows) {
                stats.rows += result.clearedRows;
                save();
            }
            return result;
        };
    }

    function update() {
        connect();
        const scene = Game && cc.director.getScene();
        const currentGame = scene && (game?.isValid && game.node.activeInHierarchy
            ? game : scene.getComponentInChildren(Game));
        if (!currentGame?.boardRoot || !board.cloudRoundId || currentGame.restoring) {
            container.hidden = true;
            return;
        }
        trackRound(currentGame);

        const rect = canvas.getBoundingClientRect();
        const world = game.boardRoot.convertToWorldSpaceAR(cc.v2(-game.boardRoot.width / 2, game.boardRoot.height / 2));
        const screen = cc.Camera.findCamera(game.boardRoot)?.getWorldToScreenPoint(world) ?? world;
        const viewport = cc.view.getViewportRect();
        const boardLeft = rect.left + (screen.x * cc.view.getScaleX() + viewport.x) * rect.width / canvas.width;
        const boardTop = rect.bottom - (screen.y * cc.view.getScaleY() + viewport.y) * rect.height / canvas.height;
        const gutterLeft = Math.max(0, rect.left);
        const width = Math.min(88, Math.max(0, boardLeft - gutterLeft - 9));
        const compact = width < 36;
        container.hidden = false;
        container.classList.toggle('ad-interval-compact', compact);
        container.style.width = compact ? '' : `${width}px`;
        container.style.left = `${compact ? Math.max(gutterLeft + 4, boardLeft) : (gutterLeft + boardLeft - width) / 2}px`;
        container.style.top = `${boardTop + (compact ? -22 : 2)}px`;
        history.style.maxHeight = `${Math.max(130, Math.min(392, innerHeight - boardTop - 14))}px`;

        const elapsedMs = game.getRoundElapsedMs();
        if (game.settlementReported && finishedAt === undefined) finishedAt = elapsedMs;
        rowsLabel.textContent = Math.max(0, board.roundClearedRows - stats.rows);
        clock.textContent = duration(Math.max(0, (finishedAt ?? elapsedMs) - stats.elapsedMs));
    }

    setInterval(update, 150);
})();
