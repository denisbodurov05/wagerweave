export const gameTypes = ['Slots', 'Arcade', 'Table'] as const;
export type GameType = (typeof gameTypes)[number];

export interface Game {
  id: string;
  name: string;
  type: GameType;
  artwork?: string;
  facts?: ReadonlyArray<readonly [string, string]>;
}

export const playableGames: readonly Game[] = [
  {
    id: 'tumble',
    name: 'Tumble',
    type: 'Slots',
    artwork: 'blossom-bounty',
    facts: [
      ['Mechanic', 'Cascading slots'],
      ['Modes', 'Normal, Double Chance, Feature Buy'],
    ],
  },
  {
    id: 'plinko',
    name: 'Plinko',
    type: 'Arcade',
    artwork: 'plinko',
    facts: [
      ['Lines', '8–16'],
      ['Risk', 'Low, Medium, High'],
      ['Balls per drop', '1, 2, 5, 10'],
    ],
  },
  {
    id: 'mines',
    name: 'Casino Mines',
    type: 'Arcade',
    artwork: 'casino-mines',
    facts: [
      ['Grid', '5 × 5'],
      ['Mines', '1–24'],
    ],
  },
  {
    id: 'wheel',
    name: 'Star Wheel',
    type: 'Arcade',
    artwork: 'wheel',
    facts: [
      ['Sectors', '25 equally likely'],
      ['Payouts', '0× to 10× across ten tiers'],
      ['Theoretical RTP', '96%'],
    ],
  },
  {
    id: 'spire',
    name: 'Moon Spire',
    type: 'Arcade',
    artwork: 'moon-spire',
    facts: [
      ['Floors', '8'],
      ['Risk', 'Low, Medium, High'],
    ],
  },
  {
    id: 'blackjack',
    name: 'Blackjack',
    type: 'Table',
    artwork: 'card-table',
    facts: [
      ['Shoe', 'Six fresh decks per hand'],
      ['Rules', 'Hit or stand, dealer stands on 17'],
      ['Blackjack payout', '3:2'],
    ],
  },
  {
    id: 'shell',
    name: 'Shell',
    type: 'Table',
    facts: [
      ['Cups', '3'],
      ['Modes', 'One or two balls'],
      ['Theoretical RTP', '96%'],
    ],
  },
  {
    id: 'hilo',
    name: 'HiLo',
    type: 'Table',
    artwork: 'card-table',
    facts: [
      ['Rank order', 'Ace low, King high'],
      ['Cashout', 'After any correct pick, automatic at five'],
    ],
  },
];

export const gameSections = {
  slots: 'Slots',
  arcade: 'Arcade',
  table: 'Table games',
  planned: 'Planned games',
} as const;

export type GameSection = keyof typeof gameSections;

export function playableGame(id?: string) {
  return playableGames.find((game) => game.id === id);
}
