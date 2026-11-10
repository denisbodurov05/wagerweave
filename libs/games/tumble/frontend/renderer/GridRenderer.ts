//----------------------------------------------------------------------------
// GridRenderer — renders the 6×5 tile grid.
// Supports: Sprites (primary), text placeholder (fallback)
//           Optional match-animation per symbol (tween or spritesheet)
//           Explosion images per-group or per-symbol
//----------------------------------------------------------------------------

import {
  Container,
  FillGradient,
  Graphics,
  Text,
  TextStyle,
  Sprite,
  Texture,
  type Application,
} from 'pixi.js';
import type { SkinManifest, SymbolDef } from '@wagerweave/frontend-runtime/skin';
import { fallPose, gravitySources, LANDING_MS, matchPose, tween } from '../animation/motion';
import { playMultiplierEffect, type MultiplierPayout } from './MultiplierEffect';

let uid = 0;

// ── Cell internal ───────────────────────────────────────────────────────────

interface Cell {
  gfx: Graphics;
  sprite: Sprite | null;
  label: Text;
  id: number;
  baseSX: number;
  baseSY: number;
}

interface MovingCell {
  cell: Cell;
  visual: Sprite | Text;
  id: number;
  sx: number;
  sy: number;
  x: number;
  y: number;
}

const defaultTexture = Texture.WHITE;

export class GridRenderer {
  public container: Container;

  private cells: Container;
  private grid: Cell[][] = [];
  private cols: number;
  private rows: number;
  private cellSize: number;
  private halfCell: number;
  private gapX: number;
  private gapY: number;
  private offsetX: number;
  private offsetY: number;
  private stepX: number;
  private stepY: number;
  private skin: SkinManifest;
  private textures: Map<string, Texture>;
  private disposed = false;
  private multiplierTextures = new Map<string, Texture>();

  destroy() {
    this.disposed = true;
    for (const texture of this.multiplierTextures.values()) texture.destroy(true);
    this.multiplierTextures.clear();
  }

  // resolved positions (set by external layout engine)
  public gridX = 0;
  public gridY = 0;

  currentSymbols: number[][] = [];

  private bgGraphics: Graphics;
  private boardSprite: Sprite | null = null;
  private maskGraphics: Graphics;

  constructor(
    skin: SkinManifest,
    textures: Map<string, Texture>,
    private renderer: Application['renderer'],
  ) {
    this.skin = skin;
    this.textures = textures;
    this.cols = skin.grid.cols;
    this.rows = skin.grid.rows;
    const cellCfg = skin.layout?.board?.cells ?? {};
    this.gapX = cellCfg.gapX ?? cellCfg.gap ?? 4;
    this.gapY = cellCfg.gapY ?? cellCfg.gap ?? 4;
    this.offsetX = cellCfg.offsetX ?? 0;
    this.offsetY = cellCfg.offsetY ?? 0;
    const bw = skin.layout?.board?.width;
    const cs = cellCfg.size;
    this.cellSize =
      cs && cs > 0
        ? cs
        : bw && bw > 0
          ? Math.round((bw - (this.cols - 1) * this.gapX) / this.cols)
          : 80;
    this.halfCell = this.cellSize / 2;
    this.stepX = this.cellSize + this.gapX;
    this.stepY = this.cellSize + this.gapY;

    this.container = new Container();

    // board background — will be repositioned by setPosition()
    this.bgGraphics = new Graphics();
    this.container.addChild(this.bgGraphics);

    this.cells = new Container();
    this.container.addChild(this.cells);

    this.maskGraphics = new Graphics();
    this.cells.mask = this.maskGraphics;
    this.container.addChild(this.maskGraphics);

    this.rebuildBackground();

    for (let c = 0; c < this.cols; c++) {
      this.grid[c] = [];
      for (let r = 0; r < this.rows; r++) {
        const gfx = new Graphics();
        gfx.visible = false;
        this.cells.addChild(gfx);
        const sprite = null as Sprite | null;
        const label = new Text({
          text: '',
          style: new TextStyle({
            fontSize: 36,
            fill: 0xffffff,
            fontFamily: 'sans-serif',
          }),
        });
        label.anchor.set(0.5);
        label.visible = false;
        this.cells.addChild(label);
        this.grid[c][r] = { gfx, label, sprite, id: 0, baseSX: 1, baseSY: 1 };
      }
    }

    // initial placeholder
    this.drawInstant([
      [5, 2, 8, 4, 1],
      [2, 4, 7, 5, 9],
      [3, 5, 6, 1, 2],
      [4, 8, 5, 9, 3],
      [5, 9, 4, 2, 6],
      [6, 7, 3, 1, 1],
    ]);
  }

  /** Set grid position from layout engine. */
  setPosition(gx: number, gy: number) {
    this.gridX = gx;
    this.gridY = gy;
    this.rebuildBackground();
    for (let c = 0; c < this.cols; c++)
      for (let r = 0; r < this.rows; r++) this.place(c, r, this.currentSymbols[c]?.[r] ?? 0);
  }

  private rebuildBackground() {
    const bcfg = this.skin.layout?.board;
    const bw = bcfg?.width ?? this.cols * this.stepX - this.gapX;
    const bh = bcfg?.height ?? this.rows * this.stepY - this.gapY;
    this.bgGraphics.clear();

    const boardImg = bcfg?.image;
    const boardTex = boardImg ? this.textures.get(boardImg) : null;
    if (boardTex && boardTex !== defaultTexture) {
      if (!this.boardSprite) {
        this.boardSprite = new Sprite(boardTex);
        this.boardSprite.anchor?.set(0);
        this.container.addChildAt(this.boardSprite, 0);
      } else {
        this.boardSprite.texture = boardTex;
      }
      this.boardSprite.x = this.gridX;
      this.boardSprite.y = this.gridY;
      this.boardSprite.width = bw;
      this.boardSprite.height = bh;
      this.boardSprite.visible = true;
    } else if (this.boardSprite) {
      this.boardSprite.visible = false;
    }

    this.maskGraphics.clear();
    this.maskGraphics.rect(
      this.gridX + this.offsetX - this.gapX / 2,
      this.gridY + this.offsetY - this.gapY / 2,
      this.cols * this.stepX,
      this.rows * this.stepY,
    );
    this.maskGraphics.fill({ color: 0xffffff });
  }

  x(c: number) {
    return this.gridX + this.offsetX + c * this.stepX;
  }
  y(r: number) {
    return this.gridY + this.offsetY + r * this.stepY;
  }

  // ── Drawing ───────────────────────────────────────────────────────────────

  drawInstant(symbols: number[][]) {
    for (let c = 0; c < this.cols; c++)
      for (let r = 0; r < this.rows; r++) this.place(c, r, symbols[c]?.[r] ?? 0);
    this.currentSymbols = symbols;
  }

  private place(c: number, r: number, symId: number) {
    const cell = this.grid[c][r];
    cell.id = ++uid;
    this.paint(c, r, symId);
    cell.gfx.x = this.x(c);
    cell.gfx.y = this.y(r);
    cell.label.x = this.x(c) + this.halfCell;
    cell.label.y = this.y(r) + this.halfCell;
    if (cell.sprite) {
      cell.sprite.x = this.x(c) + this.halfCell;
      cell.sprite.y = this.y(r) + this.halfCell;
    }
    cell.gfx.scale.set(1);
    cell.gfx.alpha = 1;
    cell.label.alpha = 1;
    cell.label.scale.set(1);
    if (cell.sprite) cell.sprite.alpha = 1;
    cell.gfx.visible = false;
  }

  private paint(c: number, r: number, symId: number) {
    const cell = this.grid[c]?.[r];
    if (!cell) return;

    const def: SymbolDef | undefined = this.skin.symbols?.map?.[String(symId)];
    const isMult = def?.category === 'multiplier';
    const isScatter = def?.category === 'scatter';

    // tile — transparent, no fill/border
    cell.gfx.clear();
    cell.gfx.scale.set(1);
    cell.gfx.rotation = 0;
    cell.gfx.alpha = 1;
    cell.label.scale.set(1);
    cell.label.rotation = 0;
    cell.label.alpha = 1;

    // sprite or text placeholder
    let tex: Texture | null = null;
    if (def?.image) tex = this.textures.get(def.image) ?? null;
    if (!tex && this.skin.symbols.format === 'spritesheet' && def?.frame) {
      const a = isMult
        ? (this.skin.symbols.multiplierAtlasUrl ?? this.skin.symbols.atlasUrl)
        : this.skin.symbols.atlasUrl;
      if (a) tex = this.textures.get(`${a}#${def.frame}`) ?? null;
    }
    if (!tex && isMult) tex = this.multiplierTexture(def.name);
    if (tex) {
      const displaySize = (this.cellSize - 6) * (def.scale ?? (isScatter ? 1.5 : 1));
      if (!cell.sprite) {
        cell.sprite = new Sprite(tex);
        cell.sprite.width = displaySize;
        cell.sprite.height = displaySize;
        cell.sprite.anchor?.set(0.5);
        this.cells.addChild(cell.sprite);
      } else {
        cell.sprite.texture = tex;
        cell.sprite.width = displaySize;
        cell.sprite.height = displaySize;
      }
      cell.sprite.x = this.x(c) + this.halfCell;
      cell.sprite.y = this.y(r) + this.halfCell;
      cell.sprite.rotation = 0;
      cell.sprite.alpha = 1;
      cell.sprite.visible = true;
      cell.baseSX = cell.sprite.scale.x;
      cell.baseSY = cell.sprite.scale.y;
      cell.label.visible = false;
      cell.gfx.visible = true;
      return;
    }

    // text fallback
    if (cell.sprite) cell.sprite.visible = false;
    cell.label.visible = true;
    cell.gfx.visible = true;
    cell.label.text = isMult ? (def?.name ?? '?') : (def?.name?.slice(0, 2).toUpperCase() ?? '?');
    cell.label.style.fontSize = isMult ? 22 : 38;
    cell.label.style.fill = isMult ? (this.skin.theme.ui?.accent ?? 0xe09020) : 0xffffff;
    cell.label.style.fontWeight = isMult ? 'bold' : 'normal';
  }

  private multiplierTexture(value: string): Texture | null {
    const cached = this.multiplierTextures.get(value);
    if (cached) return cached;
    const image = this.skin.symbols.multiplierImage;
    const base = image ? this.textures.get(image) : undefined;
    if (!base) return null;

    // Bake the value into a sprite so the art and label move together during cascades.
    const art = new Container();
    const gold = new FillGradient({
      end: { x: 0, y: 1 },
      colorStops: [
        { offset: 0, color: '#fff8b5' },
        { offset: 0.48, color: '#ffd84a' },
        { offset: 1, color: '#ff9c26' },
      ],
    });
    const label = new Text({
      text: value,
      style: {
        fontFamily: ['Impact', 'Arial Narrow', 'Arial', 'sans-serif'],
        fontStyle: 'italic',
        fontWeight: '900',
        fontSize: Math.round(base.width * 0.26),
        fill: gold,
        stroke: { color: '#2b142a', width: Math.round(base.width * 0.03), join: 'round' },
        dropShadow: { color: '#502412', angle: Math.PI / 2, distance: base.width * 0.012 },
      },
    });
    label.anchor.set(0.5);
    label.scale.x = Math.min(1, (base.width * 0.49) / label.width);
    label.position.set(base.width / 2, base.height * 0.52);
    art.addChild(new Sprite(base), label);
    const texture = this.renderer.generateTexture({ target: art, resolution: 1 });
    art.destroy({ children: true });
    gold.destroy();
    this.multiplierTextures.set(value, texture);
    return texture;
  }

  private movingCell(c: number, r: number): MovingCell {
    const cell = this.grid[c][r];
    // A cached sprite may be hidden when this cell currently contains multiplier text.
    const visual = cell.sprite?.visible ? cell.sprite : cell.label;
    cell.id = ++uid;
    return {
      cell,
      visual,
      id: cell.id,
      sx: visual === cell.sprite ? cell.baseSX : 1,
      sy: visual === cell.sprite ? cell.baseSY : 1,
      x: visual.x,
      y: visual.y,
    };
  }

  private active(target: MovingCell) {
    return !this.disposed && target.cell.id === target.id;
  }

  activateMultipliers(payout: MultiplierPayout, applyPayout: () => void) {
    const symbols = this.currentSymbols.flatMap((column, col) =>
      column.flatMap((id, row) => {
        if (this.skin.symbols.map[id]?.category !== 'multiplier') return [];
        const cell = this.grid[col][row];
        return [cell.sprite?.visible ? cell.sprite : cell.label];
      }),
    );
    const center = {
      x: (this.x(0) + this.x(this.cols - 1) + this.cellSize) / 2,
      y: (this.y(0) + this.y(this.rows - 1) + this.cellSize) / 2,
    };
    return playMultiplierEffect(
      this.container,
      symbols,
      center,
      payout,
      applyPayout,
      () => !this.disposed,
    );
  }

  // ── Gravity / Cascade ─────────────────────────────────────────────────────

  async animateGravity(to: number[][], explosions: Array<[number, number]>) {
    const moves: Array<
      MovingCell & { distance: number; flight: number; delay: number; duration: number }
    > = [];
    for (let c = 0; c < this.cols; c++) {
      const removed = new Set(explosions.filter(([col]) => col === c).map(([, r]) => r));
      const sources = gravitySources(this.rows, removed);
      for (let r = 0; r < this.rows; r++) {
        this.place(c, r, to[c]?.[r] ?? 0);
        const from = sources[r];
        if (from === r) continue;
        const timing = from < 0 ? this.skin.timing.drop : this.skin.timing.fall;
        const flight = timing > 0 ? timing * Math.sqrt((r - from) / 3) : 0;
        const delay = timing > 0 ? c * 10 + (this.rows - 1 - r) * 8 : 0;
        moves.push({
          ...this.movingCell(c, r),
          distance: (r - from) * this.stepY,
          flight,
          delay,
          duration: delay + flight + (flight > 0 ? LANDING_MS : 0),
        });
      }
    }
    const duration = Math.max(0, ...moves.map((move) => move.duration));
    await tween(
      duration,
      (t) => {
        for (const move of moves) {
          if (!this.active(move)) continue;
          const pose = fallPose(
            t * duration - move.delay,
            move.flight,
            move.distance,
            this.cellSize,
          );
          move.visual.y = move.y + pose.y;
          move.visual.scale.set(move.sx * pose.sx, move.sy * pose.sy);
        }
      },
      () => !this.disposed,
    );
    if (!this.disposed) this.currentSymbols = to;
  }

  // ── Match / Clear ─────────────────────────────────────────────────────────

  async explode(coords: [number, number][], hasBomb: boolean) {
    const targets = coords.map(([c, r]) => this.movingCell(c, r));
    for (const target of targets) {
      const { gfx } = target.cell;
      const radius = this.cellSize * (hasBomb ? 0.43 : 0.36);
      gfx.clear();
      gfx.position.set(target.x, target.y);
      gfx.scale.set(1);
      gfx.circle(0, 0, radius).fill({ color: this.skin.theme.ui?.border ?? 0xffd875, alpha: 0.12 });
      gfx
        .circle(0, 0, radius)
        .stroke({ color: this.skin.theme.ui?.border ?? 0xffdf8d, width: 1.5, alpha: 0.65 });
      for (let i = 0; i < 4; i++) {
        const angle = Math.PI / 4 + (i * Math.PI) / 2;
        gfx.moveTo(Math.cos(angle) * radius * 1.12, Math.sin(angle) * radius * 1.12);
        gfx.lineTo(Math.cos(angle) * radius * 1.3, Math.sin(angle) * radius * 1.3);
      }
      gfx.stroke({ color: this.skin.theme.ui?.border ?? 0xffe6ab, width: 2 });
      gfx.visible = true;
      gfx.alpha = 0;
    }
    await tween(
      this.skin.timing.explosion,
      (t) => {
        const pose = matchPose(t);
        for (const target of targets) {
          if (!this.active(target)) continue;
          const { visual, cell, sx, sy, y } = target;
          visual.scale.set(sx * pose.scale, sy * pose.scale);
          visual.y = y + pose.y * this.cellSize;
          visual.alpha = pose.alpha;
          cell.gfx.scale.set(0.92 + 0.24 * t);
          cell.gfx.alpha = pose.glow;
          if (t >= 1) {
            visual.visible = false;
            visual.scale.set(sx, sy);
            visual.y = y;
            visual.alpha = 1;
            cell.gfx.clear();
            cell.gfx.visible = false;
          }
        }
      },
      () => !this.disposed,
    );
  }

  // ── Optional standalone match flash ───────────────────────────────────────

  async matchFlash(coords: [number, number][], symId: number) {
    const animation = this.skin.symbols.map[String(symId)]?.matchAnim;
    const props = animation?.type === 'tween' ? animation.props : undefined;
    const targets = coords.map(([c, r]) => this.movingCell(c, r));
    await tween(
      props?.duration ?? this.skin.timing.matchFlash ?? 160,
      (t) => {
        const p = props?.yoyo === false ? 1 - (1 - t) ** 3 : Math.sin(Math.PI * t) ** 2;
        const scale = 1 + ((props?.scale ?? 1.15) - 1) * p;
        for (const target of targets) {
          if (!this.active(target)) continue;
          target.visual.scale.set(target.sx * scale, target.sy * scale);
          target.visual.rotation = (props?.rotation ?? 0) * p;
        }
      },
      () => !this.disposed,
    );
  }
}
