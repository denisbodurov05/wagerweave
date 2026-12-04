import { read, write } from '../../lib/api';
import type { GameType } from '../../lib/games';

type Plan = { key: string; title: string; family: GameType };
export type PlannedGame = Plan & { createdBy: string; createdAt: string };

export const readPlans = read<PlannedGame[]>;

export function savePlan(plan: Plan) {
  return write<PlannedGame>('/planned-games', plan);
}
