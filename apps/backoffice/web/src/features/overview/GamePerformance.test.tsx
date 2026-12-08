// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { GamePerformance } from './GamePerformance';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test('calculates period RTP from total payouts and stakes across unequal days', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      Response.json([
        { date: '2026-12-05', rounds: 10, wageredMinor: '1000', paidMinor: '900' },
        { date: '2026-12-06', rounds: 1, wageredMinor: '100', paidMinor: '100' },
      ]),
    ),
  );
  render(<GamePerformance operators={[]} />);

  expect(await screen.findByText('90.91%', { selector: 'dd' })).toBeTruthy();
  expect(screen.getByText('USD 11.00', { selector: 'dd' })).toBeTruthy();
  expect(screen.getByText('USD 10.00', { selector: 'dd' })).toBeTruthy();
});

test('shows an empty period when the resolved report contains no settled wagers', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValue(
        Response.json([{ date: '2026-12-05', rounds: 0, wageredMinor: '0', paidMinor: '0' }]),
      ),
  );
  render(<GamePerformance operators={[]} />);

  expect(await screen.findByText('No settled rounds in this period.')).toBeTruthy();
  expect(screen.queryByText('Observed RTP')).toBeNull();
});
