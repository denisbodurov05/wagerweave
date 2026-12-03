export type GameType = 'Slots' | 'Arcade' | 'Table';

interface Game {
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
    id: 'spire',
    name: 'Moon Spire',
    type: 'Arcade',
    artwork: 'moon-spire',
    facts: [
      ['Floors', '8'],
      ['Risk', 'Low, Medium, High'],
    ],
  },
];

export const plannedGames: readonly Game[] = [
  { id: 'reels', name: 'Classic Reels', type: 'Slots' },
  { id: 'crash', name: 'Crash', type: 'Arcade' },
  { id: 'wheel', name: 'Wheel', type: 'Arcade' },
  { id: 'blackjack', name: 'Blackjack', type: 'Table' },
];

export const allGames = [...playableGames, ...plannedGames];

export const gameSections = {
  slots: 'Slots',
  arcade: 'Arcade',
  planned: 'Planned games',
} as const;

export type GameSection = keyof typeof gameSections;

export function playableGame(id?: string) {
  return playableGames.find((game) => game.id === id);
}
