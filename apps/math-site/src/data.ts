import {
  CircleDot,
  Diamond,
  Dices,
  Grid3X3,
  Layers3,
  MoveVertical,
  Shell,
  Spade,
} from 'lucide-react';
import profiles from './generated/profiles.json';

export const games = {
  plinko: {
    name: 'Plinko',
    description:
      'A ball takes an independent, equally likely left or right step at each peg. The number of right steps determines its payout pocket.',
    version: profiles.plinko.version,
    icon: Dices,
  },
  mines: {
    name: 'Casino Mines',
    description:
      'A fixed number of mines is placed uniformly on a 25-tile board. Each safe reveal increases the gross payout available at cashout.',
    version: profiles.mines.version,
    icon: Diamond,
  },
  spire: {
    name: 'Moon Spire',
    description:
      'Each floor hides one mine in a uniformly selected tile. The number of safe tiles per floor depends on the selected risk.',
    version: profiles.spire.version,
    icon: Layers3,
  },
  tumble: {
    name: 'Tumble',
    description:
      'Matching symbols pay anywhere on the grid. Winning symbols clear and the grid refills until the final board settles scatters and free-spin multipliers.',
    version: profiles.tumble.version,
    icon: Grid3X3,
  },
  blackjack: {
    name: 'Blackjack',
    description:
      'Up to five player hands share a freshly shuffled six-deck shoe and one dealer hand. The dealer stands on all totals of 17 or more.',
    version: profiles.blackjack,
    icon: Spade,
  },
  hilo: {
    name: 'HiLo',
    description:
      'Each draw uses a fresh 52-card distribution. A correct guess increases the cashout value and a matching rank ends the round at zero.',
    version: profiles.hilo,
    icon: MoveVertical,
  },
  wheel: {
    name: 'Star Wheel',
    description:
      'The pointer lands on one of 25 equally likely sectors. The multiplier on that sector determines the gross payout.',
    version: profiles.wheel.version,
    icon: CircleDot,
  },
  shell: {
    name: 'Shell',
    description:
      'Choose one of three cups. The selected mode sets how many cups contain a ball and how much a hit pays.',
    version: 'Demo',
    icon: Shell,
  },
} as const;

export type GameId = keyof typeof games;

export function gameFromSearch(search: string): GameId {
  const selection = new URLSearchParams(search).get('game');
  return selection && Object.hasOwn(games, selection) ? (selection as GameId) : 'plinko';
}

export const riskLevels = ['Low', 'Medium', 'High'];
export const cardRanks = [
  'Ace',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'Jack',
  'Queen',
  'King',
];
