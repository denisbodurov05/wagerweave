import type { SpinResponse, TumbleTick } from '../api/types';
import type { SkinManifest } from '@wagerweave/frontend-runtime/skin';
import type { AudioEngine } from '@wagerweave/frontend-runtime/audio';
import type { GridRenderer } from '../renderer/GridRenderer';

interface PlaybackHooks {
  character?: (event: 'onWin' | 'onBonusStart' | 'onBonusEnd') => void;
  win: (amount: number) => void;
  freeSpinsRemaining: (remaining: number | null) => void;
  popup: (text: string) => void;
  prompt: (
    kind: 'freeSpinsIntro' | 'freeSpinsOutro',
    values: Record<string, string | number>,
  ) => Promise<void>;
  winScreen: (amount: number, bet: number) => Promise<void>;
}

export class Animator {
  private total = 0;
  private disposed = false;
  constructor(
    private grid: GridRenderer,
    private skin: SkinManifest,
    private audio: AudioEngine,
    private hooks: PlaybackHooks,
  ) {}

  destroy() {
    this.disposed = true;
  }
  private async wait(ms: number) {
    await new Promise((resolve) => setTimeout(resolve, ms));
    this.check();
  }
  private check() {
    if (this.disposed) throw new DOMException('Playback disposed', 'AbortError');
  }
  private add(amount: number) {
    this.total += amount;
    this.hooks.win(this.total);
  }

  async play(result: SpinResponse) {
    this.total = 0;
    this.hooks.win(0);
    this.audio.play('spin');
    await this.runTicks(result.baseTimeline, result.breakdown.baseWin, result.scatterWin);
    await this.hooks.winScreen(result.breakdown.baseWin, result.baseBet);
    this.check();
    if (result.bonus.triggered) {
      this.hooks.character?.('onBonusStart');
      this.audio.play('freeSpinsIntro');
      await this.hooks.prompt('freeSpinsIntro', { spins: result.bonus.awardedSpins });
      this.check();
      let remaining = result.bonus.awardedSpins;
      this.hooks.freeSpinsRemaining(remaining);
      this.audio.setFeatureMusic(true);
      try {
        for (const round of result.bonus.rounds) {
          await this.runTicks(
            round.timeline,
            round.totalWin,
            round.scatterWin,
            round.terminalMultSum,
          );
          remaining += round.awardedSpins - 1;
          this.hooks.freeSpinsRemaining(remaining);
        }
      } finally {
        this.audio.setFeatureMusic(false);
        this.hooks.freeSpinsRemaining(null);
      }
      this.audio.play('freeSpinsOutro');
      await this.hooks.prompt('freeSpinsOutro', {
        amount: `$${result.breakdown.bonusWin.toFixed(2)}`,
        spins: result.bonus.rounds.length,
      });
      this.check();
      this.hooks.character?.('onBonusEnd');
    }
    this.hooks.win(result.totalWin);
  }

  private async runTicks(
    ticks: TumbleTick[],
    settledWin: number,
    scatterWin: number,
    multiplier = 0,
  ) {
    this.check();
    if (!ticks.length) throw new Error('Empty round timeline');
    const start = this.total;
    let matchCount = 0;
    this.grid.drawInstant(ticks[0].grid.columns.map((c) => c.symbols));
    await this.wait(this.skin.timing.tickPause);
    for (let i = 0; i < ticks.length - 1; i++) {
      const tick = ticks[i];
      const coords: [number, number][] = tick.explosions.map((c) => [c.col, c.row]);
      if (tick.frameWin > 0) {
        this.hooks.character?.('onWin');
        // Each match raises the pitch, approaching one octave across a long cascade.
        const pitchRate = 2 ** (matchCount / (matchCount + 7));
        this.audio.play('match', pitchRate);
        matchCount++;
        this.hooks.popup(`$${tick.frameWin.toFixed(2)}`);
        await this.grid.explode(coords, false);
        this.check();
        this.add(tick.frameWin);
        this.audio.play('explosion', pitchRate);
      }
      await this.grid.animateGravity(
        ticks[i + 1].grid.columns.map((c) => c.symbols),
        coords,
      );
      this.check();
      await this.wait(this.skin.timing.tickPause);
    }
    if (scatterWin > 0) {
      this.hooks.popup(`SCATTER $${scatterWin.toFixed(2)}`);
      this.add(scatterWin);
      await this.wait(500);
    }
    const settle = () => {
      this.total = start + settledWin;
      this.hooks.win(this.total);
    };
    if (multiplier > 0 && settledWin > 0) {
      this.audio.play('multiplierMatch');
      await this.grid.activateMultipliers(
        { multiplier, spinWin: this.total - start, payout: settledWin },
        () => {
          this.audio.play('multiplierExplosion');
          settle();
        },
      );
      this.check();
    } else {
      settle();
    }
  }
}
