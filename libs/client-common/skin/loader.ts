import type { SkinManifest } from './types';

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function mergeOverrides<T>(base: T, override: unknown): T {
  if (!isObject(base) || !isObject(override))
    return (override === undefined ? base : override) as T;
  const merged: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(override)) {
    if (['__proto__', 'constructor', 'prototype', 'responsive'].includes(key)) continue;
    merged[key] = mergeOverrides(merged[key], value);
  }
  return merged as T;
}

export function resolveSkin(base: SkinManifest, width: number, height: number): SkinManifest {
  const matches = Object.values(base.responsive ?? {})
    .filter(
      (bp) =>
        width >= (bp.minWidth ?? 0) &&
        width <= (bp.maxWidth ?? Infinity) &&
        height >= (bp.minHeight ?? 0) &&
        height <= (bp.maxHeight ?? Infinity),
    )
    .sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0));
  return matches.reduce(
    (
      skin,
      {
        minWidth: _min,
        maxWidth: _max,
        minHeight: _minH,
        maxHeight: _maxH,
        priority: _priority,
        ...patch
      },
    ) => mergeOverrides(skin, patch),
    base,
  );
}

export function validateSkin(raw: unknown): asserts raw is SkinManifest {
  if (
    !isObject(raw) ||
    !isObject(raw.meta) ||
    typeof raw.meta.name !== 'string' ||
    !isObject(raw.grid) ||
    raw.grid.cols !== 6 ||
    raw.grid.rows !== 5 ||
    !isObject(raw.layout) ||
    !isObject(raw.symbols) ||
    !isObject(raw.symbols.map) ||
    !isObject(raw.theme) ||
    !isObject(raw.timing)
  ) {
    throw new Error('Invalid tumble skin manifest');
  }
  for (const key of ['explosion', 'fall', 'drop', 'tickPause']) {
    const value = raw.timing[key];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 60_000)
      throw new Error(`Invalid skin timing: ${key}`);
  }
  for (let id = 1; id <= 23; id++) {
    const symbol = raw.symbols.map[String(id)];
    if (
      !isObject(symbol) ||
      typeof symbol.name !== 'string' ||
      !['standard', 'scatter', 'multiplier'].includes(String(symbol.category))
    )
      throw new Error(`Missing or invalid symbol ${id}`);
  }
}

export async function loadSkin(name: string, signal?: AbortSignal): Promise<SkinManifest> {
  if (!/^[a-z0-9_-]+$/i.test(name)) throw new Error('Invalid skin name');
  const response = await fetch(`/skins/${name}/skin.json`, { signal });
  if (!response.ok) throw new Error(`Could not load skin (${response.status})`);
  const raw: unknown = await response.json();
  validateSkin(raw);
  return raw;
}
