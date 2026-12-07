import { useState } from 'react';
import type { Snapshot } from '@wagerweave/contracts/cards';
import {
  blackjackDealPlan,
  blackjackHands,
  putCard,
  shoeFlipMs,
  shoeLaunchIntervalMs,
  type BlackjackHands as DealtHands,
  type BlackjackSlot,
} from './blackjackDeal';

export type BlackjackPresentation = {
  roundId: string;
  hands: DealtHands;
  flights: readonly (BlackjackSlot & { land: () => void })[];
  cardCounts: Partial<Record<number, number>>;
};

function wait(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

export function useBlackjackPresentation(round?: Snapshot) {
  const [display, setDisplay] = useState<BlackjackPresentation>();

  async function showDeal(next: Snapshot) {
    const previous = round?.roundId === next.roundId ? round : undefined;
    const steps = blackjackDealPlan(previous, next);
    if (!steps.length) return;

    const cardCounts = Object.fromEntries(
      Object.entries(blackjackHands(next)).map(([seat, cards]) => [seat, cards?.length]),
    );
    setDisplay({ roundId: next.roundId, hands: blackjackHands(previous), flights: [], cardCounts });

    function revealCard(step: (typeof steps)[number]) {
      setDisplay(
        (current) =>
          current && {
            ...current,
            hands: putCard(current.hands, step, step.card),
            flights: current.flights.filter(
              ({ seat, index }) => seat !== step.seat || index !== step.index,
            ),
          },
      );
    }

    async function dealWave(deals: typeof steps) {
      await Promise.all(
        deals.map(async (step, index) => {
          if (index > 0) await wait(index * shoeLaunchIntervalMs);
          await new Promise<void>((resolve) => {
            const land = () => {
              revealCard(step);
              resolve();
            };
            setDisplay(
              (current) =>
                current && {
                  ...current,
                  hands: putCard(current.hands, step),
                  flights: [...current.flights, { seat: step.seat, index: step.index, land }],
                },
            );
          });
        }),
      );
    }

    const holeFlip = steps.findIndex(({ kind }) => kind === 'flip');
    await dealWave(holeFlip < 0 ? steps : steps.slice(0, holeFlip));
    if (holeFlip >= 0) {
      revealCard(steps[holeFlip]!);
      const dealerDraws = steps.slice(holeFlip + 1);
      if (dealerDraws.length) {
        await wait(shoeFlipMs / 2);
        await dealWave(dealerDraws);
      }
    }
    await wait(shoeFlipMs + 16);
  }

  return { display, showDeal, clearDeal: () => setDisplay(undefined) };
}
