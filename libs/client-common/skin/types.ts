//----------------------------------------------------------------------------
// Skin types for tumble-slot client
//----------------------------------------------------------------------------

// ── Top-level manifest ──────────────────────────────────────────────────────

export interface SkinManifest {
  meta: SkinMeta;
  assets?: AssetsConfig;
  grid: GridConfig;
  canvas: CanvasConfig;
  theme: ThemeConfig;
  layout: LayoutConfig;
  symbols: SymbolsConfig;
  timing: TimingConfig;
  responsive?: Record<string, ResponsiveOverride>;
  textStyles?: TextStyleConfig;
  animations?: AnimationConfig;
  sounds?: SoundConfig;
  winScreens?: WinScreenConfig;
  modals?: ModalConfig;
  paytable?: PaytableConfig;
  announcements?: AnnounceConfig;
}

// ── Simple props ────────────────────────────────────────────────────────────

export interface SkinMeta {
  name: string;
  title?: string;
  version: string;
  schemaVersion?: string;
}

// ── Assets ─────────────────────────────────────────────────────────────────

export interface AssetsConfig {
  basePath?: string;
  atlases?: Record<string, string>;
  images?: Record<string, string>;
}

export interface GridConfig {
  cols: number;
  rows: number;
}

export interface CanvasConfig {
  width: number;
  height: number;
}

export interface ThemeConfig {
  background: string;
  backgroundImage?: string;
  backgroundBlur?: number; // 0 = no blur, 3 = mild, 6 = heavy
  font?: { family?: string; color?: string };
  ui?: { surface?: string; border?: string; accent?: string; onAccent?: string };
}

export interface TimingConfig {
  explosion: number;
  fall: number;
  drop: number;
  tickPause: number;
  matchFlash?: number;
}

// ── Layout ──────────────────────────────────────────────────────────────────

export interface LayoutConfig {
  board?: BoardLayout;
  logo?: LogoConfig;
  character?: CharacterConfig;
  ui?: UiLayoutConfig;
}

export interface BoardLayout {
  anchor: AnchorPoint;
  offsetX?: number;
  offsetY?: number;
  image?: string; // board background image
  width?: number; // board pixel width (if set, cells auto-size)
  height?: number; // board pixel height
  cells?: CellLayout; // cell sizing & positioning on the board
}

export interface CellLayout {
  size?: number; // cell pixel size (auto-computed if board.width set)
  gapX?: number;
  gapY?: number;
  gap?: number; // fallback for both gaps
  offsetX?: number; // nudge cells within board
  offsetY?: number;
}

export interface LogoConfig {
  image: string;
  anchor: AnchorPoint;
  offsetX?: number;
  offsetY?: number;
  scale?: number;
  animation?: { frames: number; fps: number };
}

export type AnchorPoint =
  | 'center'
  | 'top'
  | 'topLeft'
  | 'topRight'
  | 'bottom'
  | 'bottomLeft'
  | 'bottomRight'
  | 'left'
  | 'right';

// ── Character ───────────────────────────────────────────────────────────────

export interface CharacterConfig {
  image?: string;
  spritesheet?: string;
  anchor: AnchorPoint;
  offsetX?: number;
  offsetY?: number;
  animations?: Record<string, CharacterAnim>;
}

// ── UI layout ───────────────────────────────────────────────────────────────

export interface UiLayoutConfig {
  dock?: SpriteLayout & { dividers?: number[] }; // divider positions as percentages of dock width
  sidePanels?: SidePanelsLayout;
  controls?: ControlsLayout;
  readouts?: ReadoutsLayout;
  winMessage?: WinMessageLayout;
}

export interface OffsetLayout {
  anchor?: AnchorPoint;
  left?: number;
  right?: number;
  top?: number;
  offsetX?: number;
  offsetY?: number;
  bottom?: number;
}

export interface SpriteLayout extends OffsetLayout {
  asset?: string;
  atlas?: string;
  frame?: string;
  width?: number;
  height?: number;
  scale?: number;
}

export interface SidePanelsLayout extends OffsetLayout {
  x?: number;
  y?: number;
  featureBuy?: SpriteLayout & {
    priceText?: OffsetLayout;
    priceButton?: SpriteLayout;
  };
  doubleChance?: SpriteLayout & {
    betText?: OffsetLayout;
    toggle?: OffsetLayout;
    toggleOff?: SpriteLayout;
    toggleOn?: SpriteLayout;
  };
}

export interface ControlsLayout {
  x?: number;
  y?: number;
  spin?: SpriteLayout;
  betIncrease?: SpriteLayout;
  betDecrease?: SpriteLayout;
  autoplay?: SpriteLayout;
  rules?: SpriteLayout;
  sound?: SpriteLayout;
  settings?: SpriteLayout;
}

export interface ReadoutsLayout {
  credit?: {
    label?: PositionedText;
    value?: PositionedText;
  };
  bet?: {
    label?: PositionedText;
    value?: PositionedText;
  };
  win?: {
    label?: PositionedText;
    value?: PositionedText;
  };
}

export interface WinMessageLayout extends OffsetLayout {
  x?: number;
  y?: number;
  label?: PositionedText & { text?: string };
  value?: PositionedText & { format?: string };
}

export interface PositionedText {
  x?: number;
  y?: number;
  bottom?: number;
  offsetX?: number;
  offsetY?: number;
  style?: string;
  textKey?: string;
}

export interface CharacterAnim {
  frameNames?: string[];
  frames: number;
  fps: number;
  trigger: CharacterTrigger;
}

export type CharacterTrigger = 'always' | 'onWin' | 'onBigWin' | 'onBonusStart' | 'onBonusEnd';

// ── Symbols ─────────────────────────────────────────────────────────────────

export type SymbolFormat = 'individual' | 'atlas' | 'spritesheet';

export interface SymbolsConfig {
  format: SymbolFormat;
  map: Record<string, SymbolDef>;
  atlasUrl?: string;
  multiplierAtlasUrl?: string;
  multiplierImage?: string;
  winScreenAtlasUrl?: string;
}

export interface SymbolDef {
  name: string;
  category: SymbolCategory;
  image?: string;
  frame?: string;
  scale?: number;
  matchAnim?: MatchAnimation;
}

export type SymbolCategory = 'standard' | 'scatter' | 'multiplier';
export function isMultiplier(cat: SymbolCategory) {
  return cat === 'multiplier';
}
export function isScatter(cat: SymbolCategory) {
  return cat === 'scatter';
}

// ── Animations ──────────────────────────────────────────────────────────────

export type MatchAnimation =
  | { type: 'tween'; props: TweenAnimProps }
  | { type: 'spritesheet'; url: string; frames: number; fps: number }
  | { type: 'none' };

export interface TweenAnimProps {
  scale?: number;
  rotation?: number;
  duration?: number;
  yoyo?: boolean;
}

// ── Win screens ─────────────────────────────────────────────────────────────

export interface WinScreenConfig {
  duration?: number; // Duration of the animated announcement in milliseconds.
  backdropOpacity?: number;
  minMultiplier?: number;
  defaultAmountBox?: SpriteLayout;
  tiers: WinScreenTier[];
}

export interface WinScreenTier {
  id?: string;
  threshold: number;
  asset?: string;
  atlas?: string;
  frame?: string;
  amountBox?: SpriteLayout | null;
  image?: string;
  spritesheet?: string;
  animation?: { frames: number; fps: number };
  sound?: string;
  color?: string;
}

// ── Announcements ───────────────────────────────────────────────────────────

export interface AnnounceConfig {
  freeSpinsEntry?: AnnounceScreen;
  bonusTotal?: AnnounceScreen;
  frameWin?: AnnounceScreen;
}

export interface AnnounceScreen {
  image?: string;
  spritesheet?: string;
  animation?: { frames: number; fps: number };
  duration?: number;
  sound?: string;
}

// ── Text styles / animations / modals / sounds ─────────────────────────────

export interface TextStyleConfig {
  readout?: {
    label?: TextStyleDef;
    value?: TextStyleDef;
  };
  winMessage?: {
    label?: TextStyleDef;
    value?: TextStyleDef;
  };
  tumbleWinPopup?: TextStyleDef;
  [key: string]: TextStyleDef | { label?: TextStyleDef; value?: TextStyleDef } | undefined;
}

export interface TextStyleDef {
  fontFamily?: string;
  fontSize?: number;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  fontWeight?: string;
}

export interface AnimationConfig {
  match?: Record<string, unknown>;
  drop?: Record<string, unknown>;
  tumbleWinPopup?: Record<string, unknown>;
}

export interface ModalConfig {
  featureBuyConfirm?: ModalScreenConfig;
  freeSpinsIntro?: ModalScreenConfig;
  freeSpinsOutro?: ModalScreenConfig;
  [key: string]: ModalScreenConfig | undefined;
}

export interface ModalScreenConfig {
  type?: 'prompt' | 'confirmation' | 'info';
  asset?: string;
  atlas?: string;
  frame?: string;
  titleKey?: string;
  bodyKey?: string;
  bodyTemplate?: string;
  yesButton?: SpriteLayout;
  noButton?: SpriteLayout;
  continueMode?: 'clickAnywhere' | 'button';
  amountBox?: SpriteLayout;
}

export interface PaytableConfig {
  enabled?: boolean;
  pages?: unknown[];
}

// ── Responsive ──────────────────────────────────────────────────────────────

export type DeepPartial<T> = T extends readonly unknown[]
  ? T
  : T extends object
    ? { [K in keyof T]?: DeepPartial<T[K]> }
    : T;

export type ResponsiveOverride = DeepPartial<
  Pick<
    SkinManifest,
    | 'assets'
    | 'canvas'
    | 'theme'
    | 'layout'
    | 'textStyles'
    | 'animations'
    | 'modals'
    | 'timing'
    | 'winScreens'
  >
> & {
  minWidth?: number;
  maxWidth?: number;
  minHeight?: number;
  maxHeight?: number;
  priority?: number;
};

// ── Sound ─────────────────────────────────────────────────────

export interface SoundConfig {
  soundtrack?: string | Pick<SoundDef, 'src' | 'volume'>;
  featureSoundtrack?: string | Pick<SoundDef, 'src' | 'volume'>;
  controls?: {
    hover?: string | SoundDef;
    click?: string | SoundDef;
  };
  spin?: string | SoundDef;
  match?: string | SoundDef;
  explosion?: string | SoundDef;
  multiplierMatch?: string | SoundDef;
  multiplierExplosion?: string | SoundDef;
  freeSpinsIntro?: string | SoundDef;
  freeSpinsOutro?: string | SoundDef;
  win?: Record<string, string | SoundDef>;
  [key: string]: unknown;
}

export interface SoundDef {
  src: string;
  volume?: number;
  loop?: boolean;
}
