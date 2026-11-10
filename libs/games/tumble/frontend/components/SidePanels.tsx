import type { SkinManifest } from '@wagerweave/frontend-runtime/skin';
import { GameMode } from '@wagerweave/contracts';
import { placeBoard } from '../renderer/layout';
import profile from '../generated/rules.json';
import { useGame, wagerCost } from '../store/game';
import type { Artwork } from './ControlButton';

export function SidePanels({
  skin,
  viewport,
  artwork,
}: {
  skin: SkinManifest;
  viewport: { width: number; height: number };
  artwork: Artwork;
}) {
  const phase = useGame((s) => s.phase),
    mode = useGame((s) => s.playMode),
    bet = useGame((s) => s.betAmount);
  const sandbox = useGame((s) => s.sandbox);
  const pending = useGame((s) => s.pendingSandboxRound);
  const busy = phase !== 'idle' || pending || sandbox?.session.offer.enabled === false;
  const canBuy = !sandbox || sandbox.cost(bet, GameMode.FEATURE_BUY) !== undefined;
  const canToggle = !sandbox || sandbox.cost(bet, GameMode.DOUBLE_CHANCE) !== undefined;
  // The HUD already applies the viewport scale to these design-space coordinates.
  const board = placeBoard(skin, viewport.width, viewport.height, { x: 0, y: 0, scale: 1 });
  const cfg = skin.layout.ui?.sidePanels;
  const feature = cfg?.featureBuy,
    chance = cfg?.doubleChance;
  const scale = board.scale;
  const groupX = board.x + ((cfg?.x ?? 0) + (cfg?.offsetX ?? 0)) * scale;
  const groupY = board.y + ((cfg?.y ?? 0) + (cfg?.offsetY ?? 0)) * scale;
  const featureArt = artwork(feature);
  const chanceArt = artwork(chance);
  const priceArt = artwork(feature?.priceButton);
  const featureCost = canBuy
    ? `$${wagerCost(bet, 'FeatureSpin', sandbox).toFixed(2)}`
    : 'Unavailable';
  const toggleArt = artwork(mode === 'DoubleChance' ? chance?.toggleOn : chance?.toggleOff);
  const position = (isFeature: boolean) => {
    const c = isFeature ? feature : chance;
    return {
      left: groupX + (c?.offsetX ?? -202) * scale,
      top: groupY + (c?.offsetY ?? (isFeature ? 20 : 124)) * scale,
      width: c?.width ?? 178,
      height: c?.height ?? (isFeature ? 88 : 222),
      transform: `scale(${scale})`,
      transformOrigin: 'top left',
    };
  };
  return (
    <div className={`ww-side-panels${board.compact ? ' compact' : ''}`}>
      <button
        className="ww-feature-panel"
        data-art={featureArt ? 'true' : undefined}
        style={position(true)}
        type="button"
        disabled={busy || !canBuy}
        onClick={() =>
          useGame.getState().setPrompt({
            kind: 'featureBuyConfirm',
            values: { spins: profile.freeSpins.start_count, cost: featureCost },
          })
        }
      >
        {featureArt && <img className="ww-control-art" src={featureArt} alt="" draggable={false} />}
        <strong>BUY FEATURE</strong>
        <span
          className="ww-feature-price"
          style={{
            backgroundImage: priceArt ? `url(${priceArt})` : undefined,
            transform: `translate(${feature?.priceText?.offsetX ?? 0}px, ${feature?.priceText?.offsetY ?? 0}px)`,
          }}
        >
          {featureCost}
        </span>
      </button>
      <button
        className="ww-chance-panel"
        data-art={chanceArt ? 'true' : undefined}
        style={position(false)}
        type="button"
        role="switch"
        aria-label="Double chance"
        aria-checked={mode === 'DoubleChance'}
        disabled={busy || !canToggle}
        onClick={() => useGame.getState().toggleChance()}
      >
        {chanceArt && <img className="ww-control-art" src={chanceArt} alt="" draggable={false} />}
        <strong>DOUBLE CHANCE</strong>
        <span className="ww-chance-extra">TO WIN FEATURE</span>
        <span
          className="ww-chance-bet"
          style={{
            transform: `translate(${chance?.betText?.offsetX ?? 0}px, ${chance?.betText?.offsetY ?? 0}px)`,
          }}
        >
          BET ${wagerCost(bet, mode, sandbox).toFixed(2)}
        </span>
        <span
          className={toggleArt ? 'ww-switch-art' : 'ww-switch-track'}
          style={{
            transform: `translate(${chance?.toggle?.offsetX ?? 0}px, ${chance?.toggle?.offsetY ?? 0}px)`,
          }}
        >
          {toggleArt ? (
            <img src={toggleArt} alt={mode === 'DoubleChance' ? 'On' : 'Off'} draggable={false} />
          ) : (
            <>
              <span />
              {mode === 'DoubleChance' ? 'ON' : 'OFF'}
            </>
          )}
        </span>
      </button>
    </div>
  );
}
