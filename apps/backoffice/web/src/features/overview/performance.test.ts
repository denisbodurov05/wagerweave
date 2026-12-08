import { expect, test } from 'vitest';
import { dayLabel, rtpLabel, sample } from './performance';

test('computes observed RTP from the exact daily wager and payout totals', () => {
  const day = sample({
    date: '2026-12-05',
    rounds: 8,
    wageredMinor: '900719925474099300',
    paidMinor: '867393288231557625',
  });

  expect(day).toMatchObject({
    date: '2026-12-05',
    rounds: 8,
    wagered: 900719925474099300n,
    paid: 867393288231557625n,
  });
  expect(rtpLabel(day.rtp)).toBe('96.30%');
  expect(dayLabel(day.date)).toBe('5 Dec');
});

test('distinguishes a day with no play from wagers with zero payout', () => {
  const idle = sample({ date: '2026-12-05', rounds: 0, wageredMinor: '0', paidMinor: '0' });
  const loss = sample({ date: '2026-12-06', rounds: 1, wageredMinor: '100', paidMinor: '0' });

  expect(idle.rtp).toBeNull();
  expect(rtpLabel(idle.rtp)).toBe('—');
  expect(loss.rtp).toBe(0);
  expect(rtpLabel(loss.rtp)).toBe('0.00%');
});

test('rounds observed RTP to two places using the original minor-unit totals', () => {
  const tie = sample({ date: '2026-12-05', rounds: 20, wageredMinor: '20000', paidMinor: '18411' });
  const justBelow = sample({
    date: '2026-12-06',
    rounds: 30,
    wageredMinor: '100000000000000000',
    paidMinor: '96294999999999999',
  });

  expect(rtpLabel(tie.rtp)).toBe('92.06%');
  expect(rtpLabel(justBelow.rtp)).toBe('96.29%');
});
