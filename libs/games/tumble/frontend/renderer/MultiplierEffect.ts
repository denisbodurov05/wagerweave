import { Container, Graphics, Sprite, Text } from 'pixi.js';
import { tween } from '../animation/motion';

export type MultiplierPayout = {
  multiplier: number;
  spinWin: number;
  payout: number;
};

const clamp = (value: number) => Math.max(0, Math.min(value, 1));
const gold = 0xffd761;
const cream = '#fff3c0';

export async function playMultiplierEffect(
  board: Container,
  symbols: Array<Sprite | Text>,
  center: { x: number; y: number },
  { multiplier, spinWin, payout }: MultiplierPayout,
  applyPayout: () => void,
  alive: () => boolean,
) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const layer = board.addChild(new Container());
  const badge = layer.addChild(new Container());
  badge.position.set(center.x, center.y);
  badge.visible = false;
  badge.addChild(
    new Graphics()
      .roundRect(-138, -55, 276, 110, 24)
      .fill({ color: 0x231829, alpha: 0.96 })
      .stroke({ color: gold, width: 2.5 }),
  );

  const formula = badge.addChild(
    new Text({
      text: `$${spinWin.toFixed(2)} × ${multiplier}`,
      style: { fontFamily: 'Arial, sans-serif', fontSize: 22, fontWeight: 'bold', fill: cream },
    }),
  );
  const value = badge.addChild(
    new Text({
      text: `$${payout.toFixed(2)}`,
      style: {
        fontFamily: ['Impact', 'Arial Narrow', 'sans-serif'],
        fontSize: 45,
        fontStyle: 'italic',
        fontWeight: 'bold',
        fill: gold,
      },
    }),
  );
  for (const [text, y] of [
    [formula, -24],
    [value, 17],
  ] as const) {
    text.anchor.set(0.5);
    text.y = y;
    text.scale.set(Math.min(1, 244 / text.width));
  }

  const initialAlphas = symbols.map((symbol) => symbol.alpha);
  try {
    if (symbols.length && !reducedMotion) {
      const echoes = symbols.map((symbol, index) => {
        const echo =
          symbol instanceof Sprite
            ? new Sprite(symbol.texture)
            : new Text({ text: symbol.text, style: symbol.style.clone() });
        echo.anchor.set(0.5);
        echo.scale.copyFrom(symbol.scale);
        const halo = new Graphics()
          .circle(0, 0, Math.max(symbol.width, symbol.height) * 0.48)
          .fill({ color: gold, alpha: 0.19 })
          .stroke({ color: gold, width: 2 });
        halo.position.copyFrom(symbol.position);
        layer.addChild(halo, echo);
        return {
          echo,
          halo,
          symbol,
          delay: Math.min(index, 6) * 0.028,
          alpha: initialAlphas[index],
        };
      });
      await tween(
        720,
        (progress) => {
          for (const { echo, halo, symbol, delay, alpha } of echoes) {
            const charge = clamp((progress - delay) / 0.31);
            const travel = clamp((progress - delay - 0.31) / 0.51);
            const drift = travel ** 2;
            const scale = (1 + 0.2 * Math.sin(Math.PI * charge)) * (1 - 0.64 * travel);
            echo.position.set(
              symbol.x + (center.x - symbol.x) * drift,
              symbol.y + (center.y - symbol.y) * drift - 36 * Math.sin(Math.PI * travel),
            );
            echo.scale.set(symbol.scale.x * scale, symbol.scale.y * scale);
            echo.alpha = 1 - travel ** 3;
            symbol.alpha = alpha * (1 - travel * 0.72);
            halo.scale.set(0.78 + 0.43 * charge);
            halo.alpha = Math.sin(Math.PI * charge);
          }
        },
        alive,
      );
    }

    if (!alive()) return;
    badge.visible = true;
    const ring = layer.addChildAt(
      new Graphics().ellipse(0, 0, 140, 52).stroke({ color: gold, width: 3 }),
      0,
    );
    ring.position.copyFrom(badge.position);
    applyPayout();
    await tween(
      820,
      (progress) => {
        const enter = clamp(progress / 0.24);
        const fade = clamp((progress - 0.8) / 0.2);
        badge.scale.set(
          reducedMotion ? 1 : 1 - 0.15 * (1 - enter) ** 2 + 0.09 * Math.sin(Math.PI * enter),
        );
        badge.alpha = reducedMotion ? 1 : 1 - fade;
        ring.alpha = reducedMotion ? 0 : (1 - clamp(progress / 0.56)) * 0.75;
        ring.scale.set(0.8 + progress * 0.9);
      },
      alive,
    );
  } finally {
    if (alive()) {
      symbols.forEach((symbol, index) => {
        symbol.alpha = initialAlphas[index];
      });
      board.removeChild(layer);
      layer.destroy({ children: true });
    }
  }
}
