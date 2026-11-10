import type { SkinManifest, SpriteLayout } from '@wagerweave/frontend-runtime/skin';
import type { CSSProperties } from 'react';

export interface BoardPlacement {
  x: number;
  y: number;
  width: number;
  height: number;
  scale: number;
  compact: boolean;
}

export function placeStage(skin: SkinManifest, width: number, height: number) {
  // Keep the scaled game clear of the fixed mobile utility row.
  const footer = skin.canvas.width < 760 ? 76 : 0;
  const availableHeight = Math.max(1, height - footer);
  const scale = Math.min(width / skin.canvas.width, availableHeight / skin.canvas.height);
  return {
    x: (width - skin.canvas.width * scale) / 2,
    y: Math.max(
      0,
      Math.min(
        (height - skin.canvas.height * scale) / 2,
        availableHeight - skin.canvas.height * scale,
      ),
    ),
    scale,
  };
}

export function placeBoard(
  skin: SkinManifest,
  width: number,
  height: number,
  stage = placeStage(skin, width, height),
): BoardPlacement {
  const board = skin.layout.board;
  const bw = board?.width ?? 550,
    bh = board?.height ?? 440;
  const { scale } = stage;
  return {
    x: stage.x + ((skin.canvas.width - bw) / 2 + (board?.offsetX ?? 0)) * scale,
    y: stage.y + ((skin.canvas.height - bh) / 2 + (board?.offsetY ?? 0)) * scale,
    width: bw * scale,
    height: bh * scale,
    scale,
    compact: skin.canvas.width < 760,
  };
}

// All controls use their center as the anchor, including DOM-rendered controls.
export function controlStyle(
  cfg: SpriteLayout | undefined,
  fallback: SpriteLayout,
  group = { x: 0, y: 0 },
): CSSProperties {
  const c = { ...fallback, ...cfg };
  return {
    position: 'absolute',
    width: c.width,
    height: c.height,
    left: c.anchor === 'bottomLeft' ? (c.left ?? 0) : undefined,
    right: c.anchor === 'bottomRight' ? (c.right ?? 0) : undefined,
    bottom: c.bottom ?? 0,
    transform: `translate(${c.anchor === 'bottomRight' ? '50%' : '-50%'}, 50%) translate(${group.x + (c.offsetX ?? 0)}px, ${group.y + (c.offsetY ?? 0)}px)`,
  };
}
