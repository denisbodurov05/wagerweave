export type TableChip = {
  id: number;
  seat?: number;
  amount: number;
  tone: number;
  origin?: { x: number; y: number };
};

export function chipValue(amount: number) {
  return amount < 100 ? `${amount}¢` : `$${amount / 100}`;
}
