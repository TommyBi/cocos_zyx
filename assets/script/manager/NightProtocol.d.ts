export type Reward = 'hole' | 'clear' | 'melt' | 'revive' | number;
export type NightAction = { type: 'pick'; plate: number; pin: number } | { type: 'melt'; plate: number }
    | { type: 'reward'; reward: Reward; intentId: string };
export type NightOutline = { depth: number; style: number; size: number; slots: number[]; turn?: number };
export type NightLayer = NightOutline & { colors: number[][] };
export type NightUpdate = {
    roundId: string; level: number; version: number; total: number; layerCount: number;
    layers: NightLayer[]; preview?: NightOutline; orders: number[]; beans?: number; credited?: boolean; finished?: boolean; failed?: boolean;
};
