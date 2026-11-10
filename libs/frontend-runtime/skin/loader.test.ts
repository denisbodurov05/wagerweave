import { describe, it, expect } from 'vitest';
import { mergeOverrides, resolveSkin, validateSkin } from './loader';

// Runtime schema fixtures avoid importing any game-specific package.
const raw = {
  meta: { name: 'test' },
  grid: { cols: 6, rows: 5 },
  layout: {},
  theme: {},
  timing: { explosion: 280, fall: 300, drop: 340, tickPause: 400 },
  symbols: {
    map: Object.fromEntries(
      Array.from({ length: 23 }, (_, i) => [
        i + 1,
        { name: String(i + 1), category: i < 9 ? 'standard' : i === 9 ? 'scatter' : 'multiplier' },
      ]),
    ),
  },
};

describe('skin resolution', () => {
  it('validates required symbols and timing', () => {
    expect(() => validateSkin(raw)).not.toThrow();
    expect(() => validateSkin({ ...raw, timing: { ...raw.timing, fall: -1 } })).toThrow();
    expect(() => validateSkin({ ...raw, symbols: { map: {} } })).toThrow();
  });
  it('merges only matching patches in priority order without mutating the base', () => {
    const skin: unknown = {
      ...raw,
      layout: { ui: { controls: { spin: { right: 100, bottom: 80 } } } },
      responsive: {
        mobile: {
          maxWidth: 600,
          priority: 10,
          layout: { ui: { controls: { spin: { right: 80 } } } },
        },
        short: {
          maxHeight: 500,
          priority: 20,
          layout: { ui: { controls: { spin: { bottom: 60 } } } },
        },
      },
    };
    validateSkin(skin);
    expect(resolveSkin(skin, 390, 400).layout.ui?.controls?.spin).toEqual({
      right: 80,
      bottom: 60,
    });
    expect(resolveSkin(skin, 1440, 900).layout.ui?.controls?.spin).toEqual({
      right: 100,
      bottom: 80,
    });
    expect(skin.layout.ui?.controls?.spin?.right).toBe(100);
  });
  it('replaces arrays and ignores prototype-polluting keys', () => {
    expect(mergeOverrides({ tiers: [1, 2] }, { tiers: [3] })).toEqual({ tiers: [3] });
    mergeOverrides({}, JSON.parse('{"__proto__":{"polluted":true}}'));
    expect(Object.hasOwn({}, 'polluted')).toBe(false);
  });
});
