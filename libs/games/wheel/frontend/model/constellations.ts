type Point = readonly [x: number, y: number];
type Link = readonly [from: number, to: number];

type Constellation = {
  name: string;
  fill: string;
  ink: string;
  stars: readonly Point[];
  links: readonly Link[];
};

const atlas: Readonly<Record<number, Constellation>> = {
  0: {
    name: 'Dark Sky',
    fill: '#2b254f',
    ink: '#c7b9ef',
    stars: [],
    links: [],
  },
  20: {
    name: 'Lyra',
    fill: '#754dc4',
    ink: '#fff3ff',
    stars: [
      [6, 3],
      [10, 8],
      [19, 10],
      [16, 20],
      [7, 17],
    ],
    links: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 1],
    ],
  },
  30: {
    name: 'Aquila',
    fill: '#8ac6ef',
    ink: '#173555',
    stars: [
      [12, 3],
      [11, 10],
      [14, 21],
      [2, 12],
      [6, 8],
      [17, 7],
      [22, 12],
    ],
    links: [
      [0, 1],
      [1, 2],
      [3, 4],
      [4, 1],
      [1, 5],
      [5, 6],
    ],
  },
  50: {
    name: 'Delphinus',
    fill: '#366db7',
    ink: '#ecfaff',
    stars: [
      [12, 3],
      [20, 8],
      [16, 14],
      [8, 10],
      [5, 21],
    ],
    links: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
      [3, 4],
    ],
  },
  70: {
    name: 'Ursa Major',
    fill: '#ee9b70',
    ink: '#462139',
    stars: [
      [2, 5],
      [6, 6],
      [9, 9],
      [13, 12],
      [13, 18],
      [21, 19],
      [22, 11],
    ],
    links: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [6, 3],
    ],
  },
  100: {
    name: 'Cassiopeia',
    fill: '#b04d91',
    ink: '#ffeffa',
    stars: [
      [2, 8],
      [7, 16],
      [12, 7],
      [17, 15],
      [22, 4],
    ],
    links: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
    ],
  },
  150: {
    name: 'Cygnus',
    fill: '#55d6bf',
    ink: '#07353d',
    stars: [
      [12, 2],
      [12, 11],
      [12, 22],
      [3, 8],
      [21, 9],
    ],
    links: [
      [0, 1],
      [1, 2],
      [3, 1],
      [1, 4],
    ],
  },
  200: {
    name: 'Pegasus',
    fill: '#ac93ee',
    ink: '#2b1753',
    stars: [
      [6, 4],
      [18, 5],
      [17, 17],
      [5, 16],
      [2, 21],
      [22, 10],
    ],
    links: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
      [3, 4],
      [1, 5],
    ],
  },
  300: {
    name: 'Orion',
    fill: '#f48ea9',
    ink: '#4b193d',
    stars: [
      [5, 4],
      [18, 3],
      [8, 12],
      [12, 11],
      [16, 10],
      [5, 21],
      [19, 20],
    ],
    links: [
      [0, 1],
      [0, 2],
      [2, 3],
      [3, 4],
      [1, 4],
      [2, 5],
      [4, 6],
    ],
  },
  1000: {
    name: 'Draco',
    fill: '#ffd36e',
    ink: '#482a33',
    stars: [
      [4, 21],
      [8, 18],
      [9, 12],
      [14, 9],
      [18, 13],
      [22, 6],
      [18, 2],
      [14, 4],
    ],
    links: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [6, 7],
      [7, 3],
    ],
  },
};

const other: Constellation = {
  name: 'Star',
  fill: '#7964c8',
  ink: '#faf0fc',
  stars: [
    [12, 12],
    [12, 3],
    [21, 12],
    [12, 21],
    [3, 12],
  ],
  links: [
    [0, 1],
    [0, 2],
    [0, 3],
    [0, 4],
  ],
};

export function constellationFor(hundredths: number) {
  return atlas[hundredths] ?? other;
}
