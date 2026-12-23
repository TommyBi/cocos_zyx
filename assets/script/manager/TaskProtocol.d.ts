import type { CloudProfile } from './CloudService';

export type Task = {
    id: string;
    kind: 'clear' | 'bomb' | 'score' | 'collect' | 'rounds' | 'element' | 'city' | 'specificCity' | 'night' | 'checkin';
    title: string;
    description: string;
    target: number;
    progress: number;
    reward: number;
    claimed: boolean;
    cityId?: string;
};

export type TaskSnapshot = {
    day: string;
    serverTime: string;
    resetAt: string;
    checkin: { day: number; signed: boolean; total: number; rewards: number[] };
    beginner: Task | null;
    daily: Task[];
    profile: CloudProfile;
    awardedBeans: number;
};
