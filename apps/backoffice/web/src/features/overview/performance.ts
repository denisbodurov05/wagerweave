import { read } from '../../lib/api';

type Day = { date: string; rounds: number; wageredMinor: string; paidMinor: string };

export type Sample = {
  date: string;
  rounds: number;
  wagered: bigint;
  paid: bigint;
  rtp: number | null;
};

export const readPerformance = read<Day[]>;

export function observedRtp(wagered: bigint, paid: bigint) {
  return wagered > 0n ? (Number(paid) / Number(wagered)) * 100 : null;
}

export function sample(day: Day): Sample {
  const wagered = BigInt(day.wageredMinor);
  const paid = BigInt(day.paidMinor);
  return { date: day.date, rounds: day.rounds, wagered, paid, rtp: observedRtp(wagered, paid) };
}

const percentage = new Intl.NumberFormat('en-GB', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const calendarDate = new Intl.DateTimeFormat('en-GB', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

export function rtpLabel(value: number | null) {
  return value === null ? '—' : `${percentage.format(value)}%`;
}

export function dayLabel(date: string) {
  return calendarDate.format(new Date(`${date}T00:00:00Z`));
}
