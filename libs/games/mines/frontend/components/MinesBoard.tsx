import { Status } from '@wagerweave/contracts/mines';
import { RevealTileArt } from '@wagerweave/client-common/reveal/components/RevealTileArt';
import { GoldCoin } from '@wagerweave/client-common/reveal/components/CashoutWin';
import type { useMinesGame } from '../hooks/useMinesGame';
const tiles = Array.from({ length: 25 }, (_, index) => index);
export function MinesBoard({
  controller,
  unlock,
}: {
  controller: ReturnType<typeof useMinesGame>;
  unlock: () => void;
}) {
  const { game, confirmedCashout, fields } = controller;
  const { round, animatedTiles, busy, needsCheck } = game;
  const active = round?.status === Status.ACTIVE;
  const picks = round?.picks ?? [];
  const shownMines = round?.mineTiles ?? [];
  const mineCount = round?.mineCount ?? fields.mines;
  return (
    <section className="mines-board-stage" aria-label="Mines board">
      <div className="mines-board-panel">
        <div className="mines-board">
          {tiles.map((tile) => {
            const picked = picks.includes(tile);
            const mined = shownMines.includes(tile);
            const hit = mined && picked;
            const animate = picked && animatedTiles.includes(tile);
            const won = confirmedCashout && picked && !mined && tile === picks.at(-1);
            return (
              <button
                key={tile}
                type="button"
                className="mines-tile"
                data-state={mined ? 'mine' : picked ? 'gem' : 'hidden'}
                data-hit={hit ? 'true' : undefined}
                data-reveal={animate ? '' : undefined}
                data-win={won ? '' : undefined}
                disabled={!active || busy || needsCheck || controller.auto.active || picked}
                aria-label={`Tile ${tile + 1}${mined ? ', mine' : won ? ', winning coin' : picked ? ', gem' : ''}`}
                onClick={() => {
                  unlock();
                  game.move({ case: 'tile', value: tile });
                }}
              >
                {won ? (
                  <GoldCoin />
                ) : mined || picked ? (
                  <RevealTileArt mine={mined} hit={hit} animate={animate} />
                ) : (
                  <span className="mines-tile-mark" />
                )}
              </button>
            );
          })}
        </div>
        {active && (
          <div className="mines-board-footer" aria-live="polite">
            <span>
              {picks.length} of {25 - mineCount} safe tiles found
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
