import { read, write } from '../../lib/api';

export interface LimitRule {
  id: string;
  game: string | null;
  playerReference: string;
  maxWagerMinor: number | null;
  blocked: boolean;
  enabled: boolean;
  reason: string;
  updatedBy: string;
  updatedAt: string;
}

type Change = Pick<
  LimitRule,
  'game' | 'playerReference' | 'maxWagerMinor' | 'blocked' | 'enabled' | 'reason'
>;

const limitsPath = (operator: string) => `/operators/${encodeURIComponent(operator)}/limits`;

export function limitListPath(operator: string, game: string, playerReference: string) {
  return `${limitsPath(operator)}?${new URLSearchParams({ game, playerReference })}`;
}

export const readLimits = read<LimitRule[]>;

export function saveLimit(operator: string, change: Change) {
  return write<LimitRule>(limitsPath(operator), change, 'PUT');
}
