import type { BlackjackHand, Card, Snapshot } from '@wagerweave/contracts/cards';

export const shoeFlightMs = 340;
export const shoeFlipMs = 180;
export const shoeLaunchIntervalMs = 88;
export const blackjackSeats = [1, 2, 3, 4, 5] as const;
export const dealerSeat = 0;
export const centerSeat = 3;

export type BlackjackHands = Partial<Record<number, ReadonlyArray<Card | undefined>>>;
export type BlackjackSlot = { seat: number; index: number };

type Step = BlackjackSlot & { kind: 'deal' | 'flip'; card?: Card };

type PlayerHand = Pick<
  BlackjackHand,
  'seat' | 'betMinor' | 'cards' | 'total' | 'soft' | 'result' | 'payoutMinor'
>;

export function blackjackPlayerHands(round?: Snapshot): readonly PlayerHand[] {
  const table = round?.blackjack;
  if (!round || !table) return [];
  if (table.hands.length) return table.hands;
  return [
    {
      seat: centerSeat,
      betMinor: round.betMinor,
      cards: round.cards,
      total: table.playerTotal,
      soft: table.playerSoft,
      result: round.result,
      payoutMinor: round.payoutMinor,
    },
  ];
}

export function blackjackHands(round?: Snapshot): BlackjackHands {
  const dealer = round?.blackjack?.dealerCards ?? [];
  return {
    ...Object.fromEntries(blackjackPlayerHands(round).map(({ seat, cards }) => [seat, cards])),
    [dealerSeat]: dealer.length === 1 ? [dealer[0], undefined] : dealer,
  };
}

export function putCard(hands: BlackjackHands, slot: BlackjackSlot, card?: Card): BlackjackHands {
  const cards = [...(hands[slot.seat] ?? [])];
  cards[slot.index] = card;
  return { ...hands, [slot.seat]: cards };
}

export function blackjackDealPlan(previous: Snapshot | undefined, target: Snapshot): Step[] {
  const next = blackjackHands(target);
  const opening = previous?.roundId !== target.roundId;
  const before = blackjackHands(opening ? undefined : previous);
  const players = blackjackPlayerHands(target);
  const dealer = next[dealerSeat] ?? [];
  const priorDealer = before[dealerSeat] ?? [];
  const steps: Step[] = [];

  if (opening) {
    for (let index = 0; index < 2; index++) {
      for (const { seat, cards } of players) {
        steps.push({ kind: 'deal', seat, index, card: cards[index] });
      }
      steps.push({
        kind: 'deal',
        seat: dealerSeat,
        index,
        card: index === 0 ? dealer[0] : undefined,
      });
    }
  }

  for (const { seat, cards } of players) {
    for (let index = opening ? 2 : (before[seat]?.length ?? 0); index < cards.length; index++) {
      steps.push({ kind: 'deal', seat, index, card: cards[index] });
    }
  }
  if (!priorDealer[1] && dealer[1]) {
    steps.push({ kind: 'flip', seat: dealerSeat, index: 1, card: dealer[1] });
  }
  for (let index = Math.max(2, priorDealer.length); index < dealer.length; index++) {
    steps.push({ kind: 'deal', seat: dealerSeat, index, card: dealer[index] });
  }

  return steps;
}
