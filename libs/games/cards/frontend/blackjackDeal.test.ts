import { create } from '@bufbuild/protobuf';
import { Result, SnapshotSchema, Suit } from '@wagerweave/contracts/cards';
import { describe, expect, it } from 'vitest';
import {
  blackjackDealPlan,
  blackjackHands,
  putCard,
  shoeFlightMs,
  shoeLaunchIntervalMs,
} from './blackjackDeal';
import { chipStack, chipWagers } from './chipWagers';

const ace = { rank: 1, suit: Suit.SPADES };
const seven = { rank: 7, suit: Suit.CLUBS };
const ten = { rank: 10, suit: Suit.HEARTS };
const open = create(SnapshotSchema, {
  roundId: 'hand-1',
  result: Result.ACTIVE,
  cards: [ace, seven],
  blackjack: { dealerCards: [ten] },
});

describe('Blackjack deal presentation', () => {
  it('alternates seats and flies the hole card face down', () => {
    expect(blackjackDealPlan(undefined, open)).toEqual([
      { kind: 'deal', seat: 3, index: 0, card: open.cards[0] },
      { kind: 'deal', seat: 0, index: 0, card: open.blackjack?.dealerCards[0] },
      { kind: 'deal', seat: 3, index: 1, card: open.cards[1] },
      { kind: 'deal', seat: 0, index: 1 },
    ]);
    expect(blackjackHands(open)[0]).toEqual([open.blackjack?.dealerCards[0], undefined]);
  });

  it('flips a natural dealer hole card only after it lands', () => {
    const natural = create(SnapshotSchema, {
      roundId: 'hand-2',
      result: Result.LOSS,
      cards: [ace, seven],
      blackjack: { dealerCards: [ten, ace] },
    });
    const steps = blackjackDealPlan(undefined, natural);
    expect(steps.slice(-2)).toEqual([
      { kind: 'deal', seat: 0, index: 1 },
      { kind: 'flip', seat: 0, index: 1, card: natural.blackjack?.dealerCards[1] },
    ]);
  });

  it('deals a hit before turning the hole card and drawing for the dealer', () => {
    const terminal = create(SnapshotSchema, {
      roundId: 'hand-1',
      result: Result.WIN,
      cards: [ace, seven, ten],
      blackjack: { dealerCards: [ten, ace, seven] },
    });
    const steps = blackjackDealPlan(open, terminal);
    expect(steps.map(({ kind, seat, index }) => [kind, seat, index])).toEqual([
      ['deal', 3, 2],
      ['flip', 0, 1],
      ['deal', 0, 2],
    ]);
    const hands = blackjackHands(open);
    const landing = putCard(hands, steps[0]!);
    expect(landing[3]).toEqual([...open.cards, undefined]);
    expect(hands[3]).toEqual(open.cards);
    expect(blackjackDealPlan(terminal, terminal)).toEqual([]);
  });

  it('launches two passes across the occupied seats with overlapping flights', () => {
    const target = create(SnapshotSchema, {
      roundId: 'table',
      blackjack: {
        hands: [1, 3, 5].map((seat) => ({ seat, cards: [ace, seven] })),
        dealerCards: [ten, ace],
      },
    });
    const plan = blackjackDealPlan(undefined, target);
    const launches = plan.filter(({ kind }) => kind === 'deal');
    expect(launches.map(({ seat, index }) => [seat, index])).toEqual([
      [1, 0],
      [3, 0],
      [5, 0],
      [0, 0],
      [1, 1],
      [3, 1],
      [5, 1],
      [0, 1],
    ]);
    expect(3 * shoeLaunchIntervalMs).toBeLessThan(shoeFlightMs);
    const hole = plan.filter(({ seat, index }) => seat === 0 && index === 1);
    expect(hole.map(({ kind }) => kind)).toEqual(['deal', 'flip']);
    expect(hole[0]!.card).toBeUndefined();
  });
});

describe('Card game chip placement', () => {
  const stakes = [20, 50, 100, 200, 500, 1000];

  it('trades up to the single chip for each complete denomination', () => {
    for (const stake of stakes) {
      expect(chipStack(stake, stakes)).toEqual([stake]);
    }
  });

  it('keeps the full value of mixed or uneven stacks', () => {
    expect(chipStack(60, stakes)).toEqual([20, 20, 20]);
    expect(chipStack(90, stakes)).toEqual([20, 20, 50]);
    expect(chipStack(150, stakes)).toEqual([50, 100]);
    expect(chipStack(600, stakes)).toEqual([100, 500]);
  });

  it('consolidates with the denominations from the current offer', () => {
    expect(chipStack(120, [20, 200, 50])).toEqual([20, 50, 50]);
    expect(chipStack(400, [20, 200, 50])).toEqual([200, 200]);
    expect(chipStack(0, stakes)).toEqual([]);
  });

  it('finds the smallest approved wager reachable from the stacked chips', () => {
    const targets = chipWagers([20, 50, 100, 200], 200n);
    expect(targets.get(40)).toBe(100);
    expect(targets.get(70)).toBe(200);
    expect(targets.get(100)).toBe(100);
    expect(targets.has(180)).toBe(true);
    expect(targets.has(210)).toBe(false);
  });

  it('respects sandbox offer denominations and the available balance', () => {
    const targets = chipWagers([50, 200], 199n);
    expect(targets.get(0)).toBe(50);
    expect(targets.has(100)).toBe(false);
    expect(chipWagers([50, 200], 20n).size).toBe(0);
  });

  it('lets each allowed stake deal and guides larger partial totals to the next allowed bet', () => {
    const targets = chipWagers(stakes, 1000n);
    for (const stake of stakes) {
      expect(targets.get(stake)).toBe(stake);
    }
    expect(targets.get(550)).toBe(1000);
  });
});
