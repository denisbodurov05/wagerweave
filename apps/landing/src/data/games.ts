export const themes = [
  {
    key: 'blossom-bounty',
    name: 'Blossom Bounty',
    season: 'Spring',
    description: 'Match cascading fruit in a spring orchard framed by cherry blossoms.',
  },
  {
    key: 'tropical-treats',
    name: 'Tropical Treats',
    season: 'Summer',
    description:
      'Match cascading fruit along a tropical coast with turquoise water and palm trees.',
  },
  {
    key: 'harvest-haven',
    name: 'Harvest Haven',
    season: 'Autumn',
    description: 'Match cascading fruit among the warm colours of an autumn harvest.',
  },
  {
    key: 'frosted-feast',
    name: 'Frosted Feast',
    season: 'Winter',
    description: 'Match cascading fruit in a winter landscape covered in snow.',
  },
] as const;

const slotFeatures = ['Cascading wins', 'Feature rounds'] as const;
const slotInstructions =
  'Set your bet and spin. Matching symbols clear the board to make room for another cascade. Open the in-game rules for the full paytable and feature details.';

export const games = [
  {
    id: 'tumble',
    name: 'Tumble',
    family: 'slots',
    category: 'Cascading slots',
    description:
      'A fresh spin on a fruit-filled favourite. Watch matching symbols tumble away, follow the cascades, and explore four worlds with a flavour of their own.',
    features: [...slotFeatures, 'Four seasonal themes'],
    instructions: `Choose your theme. ${slotInstructions}`,
  },
  {
    id: 'plinko',
    name: 'Plinko',
    family: 'arcade',
    category: 'Ball drop',
    description:
      'One drop. A world of possibilities. Send a ball through a field of pegs, watch every bounce, and find your rhythm in a sea of purple and coral.',
    features: ['Three risk levels', 'Configurable rows', 'Multi-ball drops'],
    instructions:
      'Set your bet per ball, risk level, and number of rows. Drop one ball or a batch of 2, 5, or 10. The pocket each ball lands in determines its multiplier. Auto Bet and animation speed are available in the game.',
  },
  {
    id: 'mines',
    name: 'Casino Mines',
    family: 'arcade',
    category: 'Pick & cash out',
    description:
      'There is something bright beneath the surface. Uncover gems, avoid the hidden mines, and decide when your next discovery is worth the risk.',
    features: ['25-tile board', 'Adjustable mine count', 'Manual & Auto Bet'],
    instructions:
      'Choose how many mines to hide on the board, place your bet, and reveal a tile. Every safe pick increases your cashout value. Cash out before you uncover a mine. The in-game rules explain the payouts and Auto Bet settings.',
  },
  {
    id: 'spire',
    name: 'Moon Spire',
    family: 'arcade',
    category: 'Tower mines',
    description:
      'A quiet moon. An uncertain path. Climb eight floors of a mysterious tower, choose a safe tile on each level, and cash out when the moment feels right.',
    features: ['Eight floors', 'Three risk levels', 'Custom Auto Bet paths'],
    instructions:
      'Pick your risk level and place a bet. Start at the bottom and choose one tile on each floor. A safe tile takes you higher; a mine ends the climb. Cash out early or reach the top. Auto Bet lets you configure a path and target floor.',
  },
  {
    id: 'blackjack',
    name: 'Blackjack',
    family: 'table',
    category: 'Play to 21',
    description:
      'Take a seat at the green felt. Read your hand, watch the dealer turn their card, and decide when to stand.',
    features: ['Six-deck shuffle', 'Blackjack pays 3:2', 'Dealer stands on 17'],
    instructions:
      'Place your bet, then hit or stand. Beat the dealer without going over 21. An ace can count as 1 or 11. Equal totals return your stake.',
  },
  {
    id: 'hilo',
    name: 'HiLo',
    family: 'table',
    category: 'Higher or lower',
    description:
      'One card sets the line. Call the next card, grow your payout with every correct guess, and decide when to collect.',
    features: ['Odds before each guess', 'Cash out after a correct pick', 'Five-pick ladder'],
    instructions:
      'Deal a card and guess higher or lower. Ace is low and King is high. A matching rank loses the stake. Cash out after a correct guess or collect automatically at five.',
  },
  {
    id: 'wheel',
    name: 'Star Wheel',
    family: 'arcade',
    category: 'Spin the wheel',
    description:
      'Spin through a night sky of constellations and follow the pointer from the stars of Lyra to the golden dragon Draco.',
    features: ['25 equally likely sectors', 'Payouts up to 10×', '96% theoretical RTP'],
    instructions:
      'Choose a bet and spin. The constellation under the pointer determines your payout. Payouts between 0× and 1× return part of your stake. Cassiopeia returns it in full, and Dark Sky pays nothing.',
  },
  {
    id: 'shell',
    name: 'Cup Shuffle',
    family: 'arcade',
    category: 'Shell game',
    description: 'Three cups on a velvet table. Set your bet, shuffle, and choose a cup to reveal.',
    features: ['One- and two-ball modes', '3D shuffle', 'Round history'],
    instructions:
      'Choose one or two balls, set your demo bet, then shuffle and pick a cup. Ball positions are drawn independently of the animation. Check the in-game rules for the payout of each mode.',
  },
] as const;

export const slots = themes.map(({ key, name, description }) => ({
  ...games[0],
  name,
  description,
  theme: key,
  features: slotFeatures,
  instructions: slotInstructions,
}));

export type Game = (typeof games)[number] | (typeof slots)[number];
export type GameId = Game['id'];
export type ThemeKey = (typeof themes)[number]['key'];
export const contactEmail = process.env.NEXT_PUBLIC_CONTACT_EMAIL || 'contact@wagerweave.com';

export function gameHref(game: Game) {
  return `/games/${'theme' in game ? game.theme : game.id}`;
}

export function demoHref(game: Game) {
  return `${gameHref(game)}?play=1#demo`;
}
