import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const profile = JSON.parse(
  readFileSync(resolve(root, 'libs/games/tumble/math/profiles/tumble_96.json'), 'utf8'),
);
const destination = resolve(root, 'libs/games/tumble/frontend/generated');
mkdirSync(destination, { recursive: true });
// Only public rules are shipped to browsers, never symbol weights.
writeFileSync(
  resolve(destination, 'rules.json'),
  JSON.stringify(
    {
      version: profile._meta.version,
      rtpTarget: profile.rtp_target,
      paytable: profile.paytable,
      scatterId: profile.symbols.scatter.id,
      freeSpins: {
        start_count: profile.free_spins.start_count,
        retrigger_adds: profile.free_spins.retrigger_adds,
        scatters_for_entry: profile.free_spins.scatters_for_entry,
        scatters_for_retrigger: profile.free_spins.scatters_for_retrigger,
      },
      multiplierValues: profile.symbols.multipliers.map(({ value }) => value),
    },
    null,
    2,
  ) + '\n',
);
