import { read, write } from '../../lib/api';

interface Credit {
  id: string;
  playerReference: string;
  game: string;
  label: string;
  amountMinor: number;
}

interface Grant extends Omit<Credit, 'game'> {
  game: string | null;
  balanceAfterMinor: string;
  createdBy: string;
  createdAt: string;
}

interface GrantPage {
  grants: Grant[];
  nextBefore: string | null;
}

const promotionsPath = (operator: string) =>
  `/operators/${encodeURIComponent(operator)}/promotions`;

export function grantListPath(
  operator: string,
  game: string,
  playerReference: string,
  before?: string,
) {
  const query = new URLSearchParams({ game, playerReference });
  if (before) query.set('before', before);
  return `${promotionsPath(operator)}?${query}`;
}

export const readGrants = read<GrantPage>;

export function grantPromotion(operator: string, credit: Credit) {
  return write<Grant>(promotionsPath(operator), credit);
}
