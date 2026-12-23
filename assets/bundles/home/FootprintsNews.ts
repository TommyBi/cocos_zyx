import { FootprintsDirectory, getApiBase } from '../../script/manager/CloudService';

export class FootprintsNews {
    private key = '';
    private seen = new Set<string>();
    private stops = new Map<string, string>();

    constructor(private updateBadge: (visible: boolean) => void) {}

    public sync(directory: FootprintsDirectory): void {
        const key = `zyx_footprints_seen_v1:${getApiBase()}:${directory.profile.playerId}`;
        this.stops.clear();
        for (const city of directory.cities) {
            if (!city.available || city.trialOnly || !city.total) continue;
            const route = directory.routes?.find(item => item.region === city.region);
            if (route && (!route.unlocked || !route.ready)) continue;
            this.stops.set(city.id, city.region);
        }
        if (key !== this.key) {
            this.key = key;
            this.seen.clear();
            try {
                const saved = JSON.parse(cc.sys.localStorage.getItem(key) || 'null');
                if (Array.isArray(saved)) this.seen = new Set(saved.filter(item => typeof item === 'string'));
            } catch (_) {}
        }
        this.refresh();
    }

    public hasCity(id: string): boolean {
        return this.stops.has(id) && !this.seen.has(id);
    }

    public hasRoute(region: string): boolean {
        return Array.from(this.stops).some(([id, name]) => name === region && !this.seen.has(`${name}:${id}`));
    }

    public readCity(id: string): void {
        if (!this.hasCity(id)) return;
        this.seen.add(id);
        this.save();
    }

    public readRoute(region: string): void {
        if (!this.hasRoute(region)) return;
        this.stops.forEach((name, id) => {
            if (name === region) this.seen.add(`${name}:${id}`);
        });
        this.save();
    }

    private save(): void {
        try { cc.sys.localStorage.setItem(this.key, JSON.stringify(Array.from(this.seen))); } catch (_) {}
        this.refresh();
    }

    private refresh(): void {
        this.updateBadge(Array.from(this.stops).some(([id, region]) => this.hasCity(id) || !this.seen.has(`${region}:${id}`)));
    }
}
