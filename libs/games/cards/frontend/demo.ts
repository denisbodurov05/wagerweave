import { Code, ConnectError, createClient } from '@connectrpc/connect';
import { gameTransport } from '@wagerweave/client-common/rpc';
import type { BlackjackSeatWager } from '@wagerweave/client-common/sandbox';
import {
  CardsService,
  Game,
  Result,
  type Action,
  type Snapshot,
} from '@wagerweave/contracts/cards';

type OpenHand = {
  id: string;
  stake: number;
  opened: boolean;
  wagers?: BlackjackSeatWager[];
};

type DemoWallet = { balance: number; hand?: OpenHand };

export const demoStakes = [20, 50, 100, 200, 500, 1000];

function readWallet(key: string): DemoWallet {
  const raw = sessionStorage.getItem(key);
  try {
    if (raw) {
      const saved = JSON.parse(raw) as DemoWallet;
      if (Number.isSafeInteger(saved.balance) && saved.balance >= 0) return saved;
    }
  } catch {
    // Older or damaged demo state starts with fresh virtual credits.
  }
  return { balance: 100_000 };
}

export function demoCards(game: 'blackjack' | 'hilo') {
  const variant = game === 'blackjack' ? Game.BLACKJACK : Game.HILO;
  const key = `wagerweave.cards.${game}`;
  const api = createClient(CardsService, gameTransport(`/${game}`));
  const options = { timeoutMs: 8_000 };
  let wallet = readWallet(key);

  function save(next: DemoWallet) {
    sessionStorage.setItem(key, JSON.stringify(next));
    wallet = next;
  }

  function accept(round?: Snapshot) {
    if (!round || wallet.hand?.id !== round.roundId || round.game !== variant) {
      throw new Error('The saved hand could not be verified.');
    }
    if (round.result === Result.ACTIVE) {
      save({ ...wallet, hand: { ...wallet.hand, opened: true } });
    } else {
      save({ balance: wallet.balance + Number(round.payoutMinor) });
    }
    return { round, balance: BigInt(wallet.balance), check: false };
  }

  async function open(hand: OpenHand) {
    const response = await api.start(
      {
        game: variant,
        requestId: hand.id,
        betMinor: BigInt(hand.stake),
        blackjackWagers: hand.wagers && {
          bets: hand.wagers.map(({ seat, betMinor }) => ({ seat, betMinor: BigInt(betMinor) })),
        },
      },
      options,
    );
    return accept(response.round);
  }

  return {
    balance: () => BigInt(wallet.balance),
    hasPending: () => wallet.hand !== undefined,
    async deal(stake: number, wagers?: BlackjackSeatWager[]) {
      if (wallet.hand) throw new Error('Resume your open hand before dealing again.');
      const valid = wagers
        ? variant === Game.BLACKJACK &&
          wagers.length >= 1 &&
          wagers.length <= 5 &&
          wagers.every(
            (bet, index) =>
              bet.seat > (wagers[index - 1]?.seat ?? 0) &&
              bet.seat <= 5 &&
              demoStakes.includes(bet.betMinor),
          ) &&
          wagers.reduce((total, bet) => total + bet.betMinor, 0) === stake
        : demoStakes.includes(stake);
      if (!valid || stake > wallet.balance) {
        throw new Error('Choose a stake within your balance.');
      }
      const hand = { id: crypto.randomUUID(), stake, opened: false, wagers };
      save({ balance: wallet.balance - stake, hand });
      return open(hand);
    },
    async move(round: Snapshot, action: Action) {
      const response = await api.move(
        { roundId: round.roundId, version: round.version, action },
        options,
      );
      return accept(response.round);
    },
    async resume() {
      const hand = wallet.hand;
      if (!hand) return { balance: BigInt(wallet.balance), check: false };
      if (!hand.opened) return open(hand);
      try {
        return accept((await api.getRound({ roundId: hand.id }, options)).round);
      } catch (error) {
        if (!(error instanceof ConnectError) || error.code !== Code.NotFound) throw error;
        save({ balance: wallet.balance + hand.stake });
        return {
          balance: BigInt(wallet.balance),
          check: false,
          note: 'This hand expired. Deal a new hand to continue.',
        };
      }
    },
  };
}
