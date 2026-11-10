import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { validateSkin } from '@wagerweave/frontend-runtime/skin/loader';

const root = join(dirname(fileURLToPath(import.meta.url)), '../skins');

it.each(['tropical-treats', 'frosted-feast', 'harvest-haven', 'blossom-bounty'])(
  '%s has complete assets and no unused PNGs',
  (name) => {
    const directory = join(root, name);
    const skin: unknown = JSON.parse(readFileSync(join(directory, 'skin.json'), 'utf8'));
    validateSkin(skin);
    expect(skin.meta.name).toBe(name);
    const references = new Set<string>();
    const visit = (value: unknown) => {
      if (typeof value === 'string' && /^(assets|atlases)\//.test(value)) references.add(value);
      else if (Array.isArray(value)) value.forEach(visit);
      else if (value && typeof value === 'object') Object.values(value).forEach(visit);
    };
    visit(skin);
    for (const file of references) {
      expect(existsSync(join(directory, file)), file).toBe(true);
      if (!file.endsWith('.json')) continue;
      const atlas = JSON.parse(readFileSync(join(directory, file), 'utf8'));
      if (atlas.meta?.image) references.add(join(dirname(file), atlas.meta.image));
      for (const related of atlas.meta?.related_multi_packs ?? [])
        references.add(join(dirname(file), related));
    }
    const pngs = readdirSync(directory, { recursive: true, encoding: 'utf8' }).filter((file) =>
      file.endsWith('.png'),
    );
    expect(pngs.sort()).toEqual([...references].filter((file) => file.endsWith('.png')).sort());
    const atlas = JSON.parse(readFileSync(join(directory, skin.symbols.atlasUrl!), 'utf8'));
    for (const symbol of Object.values(skin.symbols.map)) {
      if (symbol.frame) expect(atlas.frames[symbol.frame], symbol.name).toBeDefined();
    }
  },
);
