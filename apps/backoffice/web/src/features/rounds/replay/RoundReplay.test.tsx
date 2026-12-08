// @vitest-environment jsdom
import { fromJson, type JsonValue } from '@bufbuild/protobuf';
import { RoundSchema } from '@wagerweave/contracts/rgs';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { RoundReplay } from './RoundReplay';

const renderBoard = vi.hoisted(() => vi.fn());
vi.mock('@wagerweave/plinko-frontend/board', () => ({ PlinkoBoard: renderBoard }));

afterEach(() => {
  cleanup();
  renderBoard.mockClear();
});

function replay(json: JsonValue) {
  return <RoundReplay round={fromJson(RoundSchema, json)} />;
}

test('replays the recorded Tumble base and free-spin frames in order', async () => {
  const user = userEvent.setup();
  render(
    replay({
      playback: {
        baseTimeline: [{ grid: { columns: [{ symbols: [3] }] }, frameWin: 1 }],
        bonus: {
          rounds: [
            {
              timeline: [
                {
                  grid: { columns: [{ symbols: [7] }] },
                  frameWin: 5,
                  explosions: [{ col: 0, row: 0 }],
                },
              ],
            },
          ],
        },
      },
    }),
  );

  expect(screen.getByText('Base spin')).toBeTruthy();
  expect(screen.getByLabelText('Column 1, row 1, symbol 3')).toBeTruthy();

  await user.click(screen.getByRole('button', { name: 'Next step' }));

  expect(screen.getByText('Free spin 1')).toBeTruthy();
  expect(screen.getByText('Frame win 5')).toBeTruthy();
  expect(screen.getByLabelText('Column 1, row 1, symbol 7').dataset.matched).toBe('true');
});

test('passes the captured Plinko board and ball paths to the renderer when replay starts', async () => {
  const user = userEvent.setup();
  render(
    replay({
      plinkoPlayback: {
        roundId: 'plinko-round',
        board: { rows: 8, multipliersHundredths: [100, 200] },
        balls: [
          { rightSteps: [false, true], bucket: 1, payoutMinor: '100' },
          { rightSteps: [true, true], bucket: 2, payoutMinor: '200' },
        ],
      },
    }),
  );

  expect(screen.getByText('2 balls · 8 lines')).toBeTruthy();
  expect(renderBoard.mock.lastCall?.[0].outcome).toBeUndefined();
  await user.click(screen.getByRole('button', { name: 'Play replay' }));

  expect(renderBoard.mock.lastCall?.[0]).toMatchObject({
    board: { rows: 8, multipliersHundredths: [100, 200] },
    outcome: {
      roundId: 'plinko-round',
      balls: [
        { rightSteps: [false, true], bucket: 1, payoutMinor: 100n },
        { rightSteps: [true, true], bucket: 2, payoutMinor: 200n },
      ],
    },
  });
});

test('shows the Star Wheel multiplier and payout from the stored paytable', () => {
  render(
    replay({
      wheelPlayback: {
        roundId: 'wheel-round',
        sectorIndex: 1,
        payoutMinor: '225',
        paytable: { multipliersHundredths: [0, 225, 400] },
      },
    }),
  );

  expect(screen.getByText('2.25×', { selector: 'strong' })).toBeTruthy();
  expect(screen.getByText('Payout USD 2.25')).toBeTruthy();
});

test.each([
  { label: 'one ball and a hit', ballCups: [1], pickedCup: 1, status: 'Ball found' },
  { label: 'two balls and a miss', ballCups: [0, 2], pickedCup: 1, status: 'Empty cup picked' },
])(
  'replays Shell with $label and preserves the recorded pick',
  async ({ ballCups, pickedCup, status }) => {
    const user = userEvent.setup();
    render(replay({ shellPlayback: { roundId: 'shell-round', ballCups, pickedCup } }));
    const cupList = within(screen.getByRole('list', { name: 'Shell cups' }));
    const cups = cupList.getAllByRole('listitem');

    expect(cups[pickedCup].dataset.picked).toBe('true');
    await user.click(screen.getByRole('button', { name: 'Replay round' }));
    expect(cupList.getAllByText(/Covered/)).toHaveLength(3);
    expect(cups[pickedCup].textContent).toContain('Picked');

    await user.click(screen.getByRole('button', { name: 'Reveal cups' }));
    for (const [index, cup] of cups.entries()) {
      expect(cup.textContent).toContain(ballCups.includes(index) ? 'Ball' : 'Empty');
    }
    expect(screen.getByRole('status').textContent).toBe(status);
  },
);

test('reveals recorded Mines picks without displaying hidden tiles on a pending round', async () => {
  const user = userEvent.setup();
  render(replay({ mines: { picks: [0], mineCount: 2, variant: 'VARIANT_CASINO' } }));

  await user.click(screen.getByRole('button', { name: 'Next step' }));

  expect(screen.getByLabelText('Tile 1 safe').dataset.tile).toBe('safe');
  expect(screen.getByLabelText('Tile 2').dataset.tile).toBe('hidden');
  expect(screen.queryByLabelText(/mine$/)).toBeNull();
});

test('replays the Moon Spire layout recorded for its risk level', async () => {
  const user = userEvent.setup();
  render(
    replay({
      mines: { variant: 'VARIANT_SPIRE', spireRisk: 'SPIRE_RISK_HIGH', picks: [0], mineTiles: [1] },
    }),
  );

  const grid = screen.getByLabelText('Recorded tile picks');
  expect(grid.children).toHaveLength(16);
  expect(grid.firstElementChild?.getAttribute('aria-label')).toBe('Tile 15');
  expect(screen.getByText('Moon Spire')).toBeTruthy();

  await user.click(screen.getByRole('button', { name: 'Next step' }));
  expect(screen.getByLabelText('Tile 1 safe')).toBeTruthy();
  expect(screen.getByLabelText('Tile 2 mine')).toBeTruthy();
});

test('shows Blackjack seat cards and can still read older single-hand records', () => {
  const { rerender } = render(
    replay({
      cards: {
        blackjack: {
          dealerCards: [{ rank: 10, suit: 'SUIT_HEARTS' }],
          dealerTotal: 10,
          hands: [{ seat: 2, total: 21, cards: [{ rank: 1, suit: 'SUIT_SPADES' }] }],
        },
      },
    }),
  );

  expect(screen.getByText('Dealer · 10')).toBeTruthy();
  expect(screen.getByText('Seat 2 · 21')).toBeTruthy();
  expect(screen.getByText('A♠')).toBeTruthy();

  rerender(
    replay({
      cards: {
        cards: [{ rank: 10, suit: 'SUIT_DIAMONDS' }],
        blackjack: { playerTotal: 10 },
      },
    }),
  );

  expect(screen.getByText('Player · 10')).toBeTruthy();
  expect(screen.getByText('10♦')).toBeTruthy();
  expect(screen.queryByText('Seat 2 · 21')).toBeNull();
});

test('shows the HiLo streak and card sequence from the saved round', () => {
  render(
    replay({
      cards: {
        hilo: { streak: 2 },
        cards: [
          { rank: 5, suit: 'SUIT_DIAMONDS' },
          { rank: 11, suit: 'SUIT_HEARTS' },
        ],
      },
    }),
  );

  expect(screen.getByText('HiLo · 2 correct picks')).toBeTruthy();
  expect(screen.getByText('5♦ · J♥')).toBeTruthy();
});

test('shows the unavailable state when a round has no saved playback', () => {
  render(replay({}));
  expect(screen.getByText('Playback is unavailable for this round.')).toBeTruthy();
});
