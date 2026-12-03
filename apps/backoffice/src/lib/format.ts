import { timestampDate, type Timestamp } from '@bufbuild/protobuf/wkt';
import { RoundStatus } from '@wagerweave/contracts/rgs';

export const games = [
  { id: 'tumble', name: 'Tumble' },
  { id: 'plinko', name: 'Plinko' },
  { id: 'mines', name: 'Casino Mines' },
  { id: 'spire', name: 'Moon Spire' },
];

export function gameName(id: string) {
  return games.find((game) => game.id === id)?.name ?? id;
}

export function roundStatus(status: RoundStatus) {
  return RoundStatus[status]?.toLowerCase() ?? 'unknown';
}

const dateTime = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
});

export function time(timestamp?: Timestamp) {
  return timestamp ? `${dateTime.format(timestampDate(timestamp))} UTC` : '—';
}

export function money(minor: bigint, currency: string) {
  const amount = minor < 0n ? -minor : minor;
  return `${minor < 0n ? '−' : ''}${currency} ${(amount / 100n).toLocaleString('en-US')}.${(amount % 100n).toString().padStart(2, '0')}`;
}
