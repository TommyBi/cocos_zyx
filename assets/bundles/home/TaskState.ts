import type { CloudProfile } from '../../script/manager/CloudService';
import type { Task, TaskSnapshot } from '../../script/manager/TaskProtocol';

type TaskApi = {
    getTasks(): Promise<TaskSnapshot>;
    claimTask(id: string, day: string): Promise<TaskSnapshot>;
};

export function claimable(task: Task): boolean {
    return !!task && !task.claimed && task.progress >= task.target;
}

/** 首页仅缓存服务端快照。按回包中的剩余时长刷新，不依赖设备时区或日期。 */
export class TaskState {
    public data: TaskSnapshot = null;
    public claiming = false;
    public loading = false;
    public error = false;
    private due = Infinity;
    private retryAt = Infinity;
    private request = 0;
    private pending = false;
    private disposed = false;

    constructor(private api: TaskApi, private ready: () => Promise<void>,
        private render: () => void, private apply: (profile: CloudProfile) => void,
        private toast: (message: string, earned?: number) => void) {}

    public dispose(): void {
        this.disposed = true;
        this.request++;
    }

    private accept(data: TaskSnapshot): void {
        const interval = Date.parse(data.resetAt) - Date.parse(data.serverTime);
        this.due = Date.now() + Math.max(500, interval);
        this.retryAt = Infinity;
        this.data = data;
        this.error = false;
        this.apply(data.profile);
    }

    public tick(): void {
        if (Date.now() >= Math.min(this.due, this.retryAt) && !this.loading && !this.claiming) void this.refresh();
    }

    public async refresh(): Promise<void> {
        if (this.disposed) return;
        if (this.claiming) { this.pending = true; return; }
        const request = ++this.request;
        this.loading = true;
        try {
            await this.ready();
            if (request !== this.request) return;
            const data = await this.api.getTasks();
            if (request === this.request) this.accept(data);
        } catch (_) {
            if (request !== this.request) return;
            this.error = true;
            if (Date.now() >= this.due) {
                this.data = null;
                this.due = Infinity;
            }
            this.retryAt = Date.now() + 30000;
        } finally {
            if (request === this.request) {
                this.loading = false;
                this.render();
            }
        }
    }

    public async claim(id: string): Promise<void> {
        const data = this.data;
        if (this.disposed || !data || this.claiming) return;
        if (Date.now() >= this.due) return this.refresh();
        if (id === 'checkin' ? data.checkin.signed :
            ![data.beginner, ...data.daily].some(task => claimable(task) && task.id === id)) return;
        // 使所有在途查询失效，避免晚到的旧快照覆盖领取回执。
        const request = ++this.request;
        this.loading = false;
        this.claiming = true;
        this.render();
        try {
            const result = await this.api.claimTask(id, data.day);
            if (request !== this.request) return;
            this.accept(result);
            this.toast(result.awardedBeans > 0 ? '获得 ' + result.awardedBeans + ' 个开心豆' : '奖励已领取', result.awardedBeans);
        } catch (error) {
            if (request !== this.request) return;
            const changed = error?.businessCode === 'TASK_DAY_CHANGED';
            if (changed) this.data = null;
            this.toast(changed ? '新的一天，正在刷新任务' : '正在核对奖励，请稍后再试');
            // 可能已入账但回包丢失。重新读取，不在本地补发或自动领取新一天的奖励。
            this.pending = true;
        } finally {
            if (request === this.request) {
                this.claiming = false;
                this.render();
                if (this.pending) {
                    this.pending = false;
                    await this.refresh();
                }
            }
        }
    }
}
