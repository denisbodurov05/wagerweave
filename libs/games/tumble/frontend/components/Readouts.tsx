import type { CSSProperties } from 'react';
import type { SkinManifest, PositionedText, TextStyleDef } from '@wagerweave/frontend-runtime/skin';
import { t } from '@wagerweave/frontend-runtime/i18n';
import { useGame, wagerCost } from '../store/game';

function textStyle(
  layout: PositionedText | undefined,
  style: TextStyleDef | undefined,
  x: number,
  bottom: number,
): CSSProperties {
  return {
    position: 'absolute',
    left: (layout?.x ?? x) + (layout?.offsetX ?? 0),
    bottom:
      layout?.y === undefined ? (layout?.bottom ?? bottom) - (layout?.offsetY ?? 0) : undefined,
    top: layout?.y === undefined ? undefined : layout.y + (layout.offsetY ?? 0),
    fontFamily: style?.fontFamily,
    fontSize: style?.fontSize,
    fontWeight: style?.fontWeight as CSSProperties['fontWeight'],
    color: style?.fill,
    WebkitTextStroke: style?.stroke
      ? `${Math.min(1, (style.strokeWidth ?? 0) / 3)}px ${style.stroke}`
      : undefined,
  };
}

export function Readouts({ skin }: { skin: SkinManifest }) {
  const credits = useGame((s) => s.credits),
    bet = useGame((s) => s.betAmount),
    mode = useGame((s) => s.playMode);
  const win = useGame((s) => s.displayWin);
  const sandbox = useGame((s) => s.sandbox);
  const config = skin.layout.ui?.readouts;
  const style = skin.textStyles?.readout;
  return (
    <div
      className="ww-readouts"
      aria-label={sandbox ? 'Sandbox balance and wager' : 'Demo balance and wager'}
    >
      {(['credit', 'bet', ...(config?.win ? ['win' as const] : [])] as const).map((key, i) => (
        <div key={key}>
          <span
            className="ww-readout-label"
            style={textStyle(config?.[key]?.label, style?.label, 120, 64 - i * 28)}
          >
            {t(config?.[key]?.label?.textKey ?? `hud.${key}`)}
          </span>
          <output
            className="ww-readout-value"
            aria-label={
              key === 'credit'
                ? sandbox
                  ? 'Sandbox credits'
                  : 'Demo credits'
                : key === 'bet'
                  ? 'Current wager'
                  : 'Current win'
            }
            style={textStyle(config?.[key]?.value, style?.value, 210, 64 - i * 28)}
          >
            $
            {(key === 'credit'
              ? credits
              : key === 'bet'
                ? wagerCost(bet, mode, sandbox)
                : win
            ).toFixed(2)}
          </output>
        </div>
      ))}
    </div>
  );
}
