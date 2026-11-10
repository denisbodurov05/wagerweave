import {
  copyFileSync,
  createReadStream,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
} from 'node:fs';
import { resolve, sep, extname } from 'node:path';
import type { Plugin } from 'vite';

const root = resolve(import.meta.dirname, '../libs/games/tumble/frontend/skins');
const contentType: Record<string, string> = {
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
};

export function skinAssets(): Plugin {
  let build = false;
  return {
    name: 'wagerweave-skin-assets',
    configResolved(config) {
      build = config.command === 'build';
    },
    configureServer(server) {
      server.middlewares.use('/skins', (req, res, next) => {
        let path: string;
        try {
          path = resolve(
            root,
            `.${decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname)}`,
          );
        } catch {
          res.statusCode = 400;
          res.end();
          return;
        }
        if (!path.startsWith(root + sep) || !existsSync(path) || !statSync(path).isFile()) {
          next();
          return;
        }
        res.setHeader('Content-Type', contentType[extname(path)] ?? 'application/octet-stream');
        createReadStream(path)
          .on('error', () => {
            res.statusCode = 500;
            res.end();
          })
          .pipe(res);
      });
    },
    closeBundle() {
      if (!build) return;
      const output = resolve(import.meta.dirname, '../dist/apps/client/skins');
      for (const entry of readdirSync(root, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const skinRoot = resolve(root, entry.name);
        const manifest = resolve(skinRoot, 'skin.json');
        if (!existsSync(manifest)) continue;
        const paths = new Set<string>(['skin.json']);
        const visit = (value: unknown) => {
          if (typeof value === 'string') {
            const path = resolve(skinRoot, value);
            if (path.startsWith(skinRoot + sep) && existsSync(path) && statSync(path).isFile())
              paths.add(value);
          } else if (Array.isArray(value)) value.forEach(visit);
          else if (value && typeof value === 'object') Object.values(value).forEach(visit);
        };
        visit(JSON.parse(readFileSync(manifest, 'utf8')));
        // Atlas image references are relative to their JSON, including multipack pages.
        for (const path of paths) {
          if (!path.endsWith('.json') || path === 'skin.json') continue;
          const atlas = JSON.parse(readFileSync(resolve(skinRoot, path), 'utf8'));
          const directory = path.slice(0, path.lastIndexOf('/') + 1);
          if (atlas.meta?.image) visit(directory + atlas.meta.image);
          for (const related of atlas.meta?.related_multi_packs ?? []) visit(directory + related);
        }
        for (const path of paths) {
          const target = resolve(output, entry.name, path);
          mkdirSync(resolve(target, '..'), { recursive: true });
          copyFileSync(resolve(skinRoot, path), target);
        }
      }
    },
  };
}
