import { t } from '@wagerweave/frontend-runtime/i18n';
import type { SkinManifest } from '@wagerweave/frontend-runtime/skin';
import { placeBoard } from '../renderer/layout';
import { useGame } from '../store/game';
import type { Artwork } from './ControlButton';

export function FreeSpinsCounter({
  skin,
  viewport,
  artwork,
}: {
  skin: SkinManifest;
  viewport: { width: number; height: number };
  artwork: Artwork;
}) {
  const remaining = useGame((state) => state.freeSpinsRemaining);
  if (remaining === null) return null;

  const board = placeBoard(skin, viewport.width, viewport.height);
  const height = Math.max(30, Math.min(46, board.y - 12));
  const dock = skin.layout.ui?.dock;
  const frame = artwork(dock);
  // Keep both rounded ends proportional while resizing the middle of the dock.
  const borderImage =
    frame && dock?.width && dock.height
      ? `url("${frame}") 0 ${(dock.height / dock.width) * 50}% fill / 0 ${height / 2}px`
      : undefined;
  return (
    <div
      className="ww-free-spins-counter"
      role="status"
      data-dock-frame={borderImage ? 'true' : undefined}
      style={{
        left: board.x + board.width / 2,
        top: Math.max(4, board.y - height - 6),
        height,
        borderImage,
      }}
    >
      <span>{t('hud.freeSpinsLeft')}</span> <strong>{remaining}</strong>
    </div>
  );
}
