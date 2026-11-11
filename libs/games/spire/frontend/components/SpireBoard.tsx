import { Status } from '@wagerweave/contracts/mines';
import { ArrowUp } from 'lucide-react';
import { RevealTileArt } from '@wagerweave/client-common/reveal/components/RevealTileArt';
import { GoldCoin } from '@wagerweave/client-common/reveal/components/CashoutWin';
import type { useSpireGame } from '../hooks/useSpireGame';
import { SpireCrown, SpireMoon } from './SpireScenery';
const floors = Array.from({ length: 8 }, (_, row) => 7 - row);
export function SpireBoard({
  controller,
  unlock,
}: {
  controller: ReturnType<typeof useSpireGame>;
  unlock: () => void;
}) {
  const { game, auto, layout, confirmedCashout } = controller;
  const { round, animatedTiles, busy, needsCheck } = game;
  const active = round?.status === Status.ACTIVE;
  const picks = round?.picks ?? [];
  const columns = Array.from({ length: layout.columns }, (_, column) => column);
  return (
    <section className="spire-stage" aria-label="Tower board" data-columns={layout.columns}>
      <SpireMoon />
      <div className="spire-tower-wrap">
        <SpireCrown />
        <div className="spire-tower">
          <div className="mines-board spire-board">
            {floors.map((row) => {
              const current = active && row === picks.length;
              const cleared = picks.some(
                (tile) =>
                  Math.floor(tile / layout.columns) === row && !round?.mineTiles.includes(tile),
              );
              return (
                <div
                  className="spire-floor"
                  data-floor={row + 1}
                  data-current={current ? '' : undefined}
                  data-cleared={cleared ? '' : undefined}
                  key={row}
                >
                  {columns.map((column) => {
                    const tile = row * layout.columns + column;
                    const picked = picks.includes(tile);
                    const mined = round?.mineTiles.includes(tile) ?? false;
                    const animate = picked && animatedTiles.includes(tile);
                    const won = confirmedCashout && picked && !mined && tile === picks.at(-1);
                    return (
                      <button
                        key={column}
                        type="button"
                        className="mines-tile spire-tile"
                        data-state={mined ? 'mine' : picked ? 'gem' : 'hidden'}
                        data-hit={mined && picked ? 'true' : undefined}
                        data-reveal={animate ? '' : undefined}
                        data-win={won ? '' : undefined}
                        disabled={!current || busy || needsCheck || auto.active || picked}
                        aria-label={`Floor ${row + 1}, path ${column + 1}${mined ? ', mine' : won ? ', winning coin' : picked ? ', cleared' : ''}`}
                        onClick={() => {
                          unlock();
                          game.move({ case: 'tile', value: tile });
                        }}
                      >
                        {mined ? (
                          <RevealTileArt mine hit={picked} animate={animate} />
                        ) : won ? (
                          <GoldCoin summit={row === 7} />
                        ) : picked ? (
                          <ArrowUp className="mines-tile-art spire-arrow" aria-hidden="true" />
                        ) : (
                          <span className="spire-rune" />
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
