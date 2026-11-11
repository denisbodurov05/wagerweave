import {
  defaultAutoBetFields,
  readAutoBetSettings,
  settleAutoBet,
  type AutoBetFields,
  type AutoBetRun,
} from '@wagerweave/client-common/reveal/model/autoBet';
export type MinesAutoFields = AutoBetFields & {
  picks: string;
  customPath: boolean;
  path: number[];
};
export const defaultMinesAutoFields: MinesAutoFields = {
  ...defaultAutoBetFields,
  picks: '1',
  customPath: false,
  path: [0],
};
export type MinesAutoRun = AutoBetRun & { picks: number; mineCount: number; path?: number[] };
export function resizeMinesPath(path: number[], count: number) {
  const unique = [...new Set(path)].filter(
    (tile) => Number.isInteger(tile) && tile >= 0 && tile < 25,
  );
  return [
    ...unique,
    ...Array.from({ length: 25 }, (_, tile) => tile).filter((tile) => !unique.includes(tile)),
  ].slice(0, count);
}
export function readMinesAutoSettings(fields: MinesAutoFields, mineCount: number) {
  const limits = readAutoBetSettings(fields);
  const picks = Number(fields.picks);
  if (
    !limits ||
    !Number.isInteger(mineCount) ||
    mineCount < 1 ||
    mineCount > 24 ||
    !Number.isInteger(picks) ||
    picks < 1 ||
    picks > 25 - mineCount
  )
    return;
  if (
    fields.customPath &&
    (fields.path.length !== picks ||
      new Set(fields.path).size !== picks ||
      fields.path.some((tile) => !Number.isInteger(tile) || tile < 0 || tile >= 25))
  )
    return;
  return { ...limits, picks, path: fields.customPath ? [...fields.path] : undefined };
}
export function nextMinesTile(
  picks: readonly number[],
  path: readonly number[] | undefined,
  random = Math.random,
) {
  if (path) return path[picks.length];
  const unopened = Array.from({ length: 25 }, (_, tile) => tile).filter(
    (tile) => !picks.includes(tile),
  );
  return unopened[Math.floor(random() * unopened.length)];
}
export const settleMinesAuto = settleAutoBet<MinesAutoRun>;
