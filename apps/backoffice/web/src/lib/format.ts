import { timestampDate, type Timestamp } from '@bufbuild/protobuf/wkt';
import { RoundStatus } from '@wagerweave/contracts/rgs';
import { allGames, playableGames } from './games';

export const games = playableGames;

export function gameName(id: string) {
  return allGames.find((game) => game.id === id)?.name ?? id;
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

export function usd(minor: bigint | number | string) {
  return money(BigInt(minor), 'USD');
}

export function recordedAt(value: string) {
  return `${dateTime.format(new Date(value))} UTC`;
}

export function parseDollars(value: string) {
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(value)) {
    throw new Error('Enter a USD amount with up to two decimals.');
  }
  const [whole, cents = ''] = value.split('.');
  const minor = Number(whole) * 100 + Number(cents.padEnd(2, '0'));
  if (minor < 1) throw new Error('The amount must be greater than zero.');
  return minor;
}
