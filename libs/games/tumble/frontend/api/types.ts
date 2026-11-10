export interface SpinRequest {
  mode: number; // 0=normal, 1=ante, 2=feature_buy
  bet: number;
}

export interface SpinResponse {
  baseBet: number;
  spinId: string;
  totalWin: number;
  betCharged: number;
  breakdown: WinBreakdown;
  baseTimeline: TumbleTick[];
  bonus: BonusResult;
  scatterWin: number;
  terminalMultSum: number;
  terminalScatters: number;
}

export interface WinBreakdown {
  baseWin: number;
  bonusWin: number;
}

export interface TumbleTick {
  grid: Grid;
  frameWin: number;
  bombValues: number[];
  explosions: CellCoord[];
}

export interface Grid {
  columns: Column[];
}

export interface Column {
  symbols: number[];
}

export interface CellCoord {
  col: number;
  row: number;
}

export interface BonusResult {
  awardedSpins: number;
  triggered: boolean;
  naturalTrigger: boolean;
  scattersHit: number;
  rounds: FreeSpinRound[];
}

export interface FreeSpinRound {
  timeline: TumbleTick[];
  totalWin: number;
  scatterWin: number;
  terminalMultSum: number;
  awardedSpins: number;
}
