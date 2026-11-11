import { Assets, Spritesheet, Texture } from 'pixi.js';
import type { SkinManifest, SpriteLayout } from './skin/types';

export function assetUrl(skinName: string, path: string): string {
  const root = `/skins/${encodeURIComponent(skinName)}/`;
  if (path.startsWith('/') || path.includes('..') || /^[a-z]+:/i.test(path))
    throw new Error(`Skin asset must be a relative path: ${path}`);
  return root + path;
}

export async function loadTextures(
  manifest: SkinManifest,
  name: string,
): Promise<Map<string, Texture>> {
  const textures = new Map<string, Texture>();
  const sheets = new Set(Object.values(manifest.assets?.atlases ?? {}).filter(Boolean));
  for (const path of [
    manifest.symbols.atlasUrl,
    manifest.symbols.multiplierAtlasUrl,
    manifest.symbols.winScreenAtlasUrl,
    manifest.layout.character?.spritesheet,
  ])
    if (path) sheets.add(path);
  for (const path of sheets) {
    const response = await fetch(assetUrl(name, path));
    if (!response.ok) throw new Error(`Atlas not found: ${path}`);
    const data = await response.json();
    if (!data.meta?.image) throw new Error(`Atlas has no image: ${path}`);
    const directory = path.slice(0, path.lastIndexOf('/') + 1);
    const texture = await Assets.load<Texture>(assetUrl(name, directory + data.meta.image));
    const sheet = new Spritesheet(texture, data);
    await sheet.parse();
    for (const [frame, tex] of Object.entries(sheet.textures))
      textures.set(`${path}#${frame}`, tex);
  }
  const images = new Set(Object.values(manifest.assets?.images ?? {}).filter(Boolean));
  for (const symbol of Object.values(manifest.symbols.map))
    if (symbol.image) images.add(symbol.image);
  for (const path of [
    manifest.symbols.multiplierImage,
    manifest.layout.board?.image,
    manifest.layout.logo?.image,
    manifest.layout.character?.image,
    manifest.theme.backgroundImage,
  ])
    if (path) images.add(path);
  for (const tier of manifest.winScreens?.tiers ?? []) if (tier.image) images.add(tier.image);
  await Promise.all(
    [...images].map(async (path) => {
      textures.set(path, await Assets.load<Texture>(assetUrl(name, path)));
    }),
  );
  return textures;
}

export function spriteTexture(
  cfg: SpriteLayout | undefined,
  skin: SkinManifest,
  textures: Map<string, Texture>,
): Texture | undefined {
  if (!cfg) return undefined;
  if (cfg.atlas && cfg.frame) {
    const atlas = skin.assets?.atlases?.[cfg.atlas] ?? cfg.atlas;
    return textures.get(`${atlas}#${cfg.frame}`);
  }
  if (cfg.asset) return textures.get(skin.assets?.images?.[cfg.asset] ?? cfg.asset);
  return undefined;
}
