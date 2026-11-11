import type { SpireRisk } from '@wagerweave/contracts/mines';
import {
  defaultAutoBetFields,
  readAutoBetSettings,
  settleAutoBet,
  type AutoBetFields,
  type AutoBetRun,
} from '@wagerweave/client-common/reveal/model/autoBet';
export type SpireAutoFields = AutoBetFields & {
  floor: string;
  customPath: boolean;
  path: number[];
};
export const defaultSpireAutoFields: SpireAutoFields = {
  ...defaultAutoBetFields,
  floor: '1',
  customPath: false,
  path: Array<number>(8).fill(0),
};
export type SpireAutoRun = AutoBetRun & {
  floor: number;
  path?: number[];
  risk?: SpireRisk;
  columns: number;
};
export function readSpireAutoSettings(fields: SpireAutoFields, columns = 3) {
  const limits = readAutoBetSettings(fields);
  const floor = Number(fields.floor);
  if (!limits || !Number.isInteger(floor) || floor < 1 || floor > 8) return;
  if (
    fields.customPath &&
    (fields.path.length !== 8 ||
      fields.path
        .slice(0, floor)
        .some((column) => !Number.isInteger(column) || column < 0 || column >= columns))
  )
    return;
  return { ...limits, floor, path: fields.customPath ? fields.path.slice(0, floor) : undefined };
}
export const settleSpireAuto = settleAutoBet<SpireAutoRun>;
