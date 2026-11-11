import { SpireRisk } from '@wagerweave/contracts/mines';

export const spireRisks = [
  { value: SpireRisk.LOW, label: 'Low', columns: 4, safe: 3, needle: '6 12' },
  { value: SpireRisk.MEDIUM, label: 'Medium', columns: 3, safe: 2, needle: '12 6' },
  { value: SpireRisk.HIGH, label: 'High', columns: 2, safe: 1, needle: '18 12' },
] as const;

export function spireLayout(risk: SpireRisk | undefined, mineCount = 1) {
  return (
    spireRisks.find((mode) => mode.value === risk) ?? {
      value: undefined,
      label: 'Previous rules',
      columns: 3,
      safe: 3 - mineCount,
    }
  );
}
