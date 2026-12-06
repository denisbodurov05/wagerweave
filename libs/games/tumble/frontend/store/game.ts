import { create } from 'zustand';
import type { AudioMix } from '@wagerweave/client-common/audio';
import { GameMode } from '@wagerweave/contracts';
import { RoundStatus, type Round } from '@wagerweave/contracts/rgs';
import { decodeSpin, spin as requestSpin } from '../api/client';
import { dollars, type SandboxAccount } from '@wagerweave/client-common/sandbox';
import type { SpinResponse } from '../api/types';

export const BET_STEPS = [0.2, 0.5, 1, 2, 5, 10] as const;

export function adjacentBet(
  bet: number,
  direction: -1 | 1,
  steps: readonly number[] = BET_STEPS,
): number | undefined {
  const index = steps.indexOf(bet);
  return index === -1 ? undefined : steps[index + direction];
}

export type PlayMode = 'Standard' | 'DoubleChance' | 'FeatureSpin';
type Phase = 'idle' | 'requesting' | 'playing';
export type Prompt = {
  kind: 'featureBuyConfirm' | 'freeSpinsIntro' | 'freeSpinsOutro';
  values: Record<string, string | number>;
};

type DemoRound = {
  skin: string;
  mode: GameMode;
  createdAt: number;
  result: SpinResponse;
};

const demoHistoryKey = 'wagerweave.demo.history.v1';
const demoHistoryLimit = 20;

function loadDemoHistory(): DemoRound[] {
  try {
    const stored = JSON.parse(sessionStorage.getItem(demoHistoryKey) ?? '[]') as DemoRound[];
    return Array.isArray(stored)
      ? stored
          .filter((round) => round?.result?.spinId && Number.isFinite(round.createdAt))
          .slice(0, demoHistoryLimit)
      : [];
  } catch {
    return [];
  }
}

interface GameState {
  credits: number;
  betAmount: number;
  playMode: PlayMode;
  phase: Phase;
  lastResult: SpinResponse | null;
  displayWin: number;
  displayWinBeforeReplay: number | null;
  freeSpinsRemaining: number | null;
  error: string | null;
  ready: boolean;
  audioMix: AudioMix;
  autoplay: number;
  prompt: Prompt | null;
  sandbox: SandboxAccount | null;
  pendingSandboxRound: boolean;
  skinName: string;
  demoHistory: DemoRound[];
  playbackSkin: string | null;
  replaying: boolean;
  setReady: (ready: boolean) => void;
  setBet: (bet: number) => void;
  toggleChance: () => void;
  setDisplayWin: (win: number) => void;
  setFreeSpinsRemaining: (remaining: number | null) => void;
  setMuted: (muted: boolean) => void;
  setVolume: (channel: 'sfx' | 'soundtrack', volume: number) => void;
  setAutoplay: (rounds: number) => void;
  setPrompt: (prompt: Prompt | null) => void;
  clearError: () => void;
  spin: (mode?: PlayMode) => Promise<void>;
  resumeSandboxRound: () => Promise<void>;
  replayRound: (result: SpinResponse, skin: string) => boolean;
  finishPlayback: (error?: string) => void;
}

const modeNumber = {
  Standard: GameMode.NORMAL,
  DoubleChance: GameMode.DOUBLE_CHANCE,
  FeatureSpin: GameMode.FEATURE_BUY,
} as const;
export function wagerCost(bet: number, mode: PlayMode, sandbox: SandboxAccount | null = null) {
  return (
    sandbox?.cost(bet, modeNumber[mode]) ??
    bet * (mode === 'FeatureSpin' ? 100 : mode === 'DoubleChance' ? 1.25 : 1)
  );
}

function sandboxResult(
  round: Round,
  credits: number,
  balanceMinor = round.balanceAfterMinor,
): Partial<GameState> {
  const summary = round.summary;
  if (!summary) throw new Error('Sandbox round status is missing.');
  if (balanceMinor !== undefined) credits = dollars(balanceMinor);
  if (summary.status === RoundStatus.SETTLED && round.playback) {
    return {
      credits,
      phase: 'playing',
      lastResult: decodeSpin(round.playback, dollars(summary.baseBetMinor)),
      pendingSandboxRound: false,
      playbackSkin: summary.skin,
      error: null,
    };
  }
  if (summary.status === RoundStatus.SETTLED && summary.game === 'plinko' && round.plinkoPlayback) {
    return { credits, phase: 'idle', pendingSandboxRound: false, error: null };
  }
  if (summary.status === RoundStatus.PENDING) {
    return {
      credits,
      phase: 'idle',
      pendingSandboxRound: true,
      autoplay: 0,
      error: 'Your round is pending. Check its status shortly.',
    };
  }
  if (summary.status === RoundStatus.REJECTED || summary.status === RoundStatus.VOIDED) {
    return {
      credits,
      phase: 'idle',
      pendingSandboxRound: false,
      autoplay: 0,
      error:
        summary.status === RoundStatus.VOIDED
          ? 'The round was voided and the wager was returned.'
          : 'Not enough sandbox credits.',
    };
  }
  throw new Error('Sandbox round result is incomplete.');
}

export function createGameStore(api = requestSpin) {
  return create<GameState>((set, get) => ({
    credits: 10_000,
    betAmount: 1,
    playMode: 'Standard',
    phase: 'idle',
    lastResult: null,
    displayWin: 0,
    displayWinBeforeReplay: null,
    freeSpinsRemaining: null,
    error: null,
    ready: false,
    audioMix: { muted: false, sfx: 1, soundtrack: 0.5 },
    autoplay: 0,
    prompt: null,
    sandbox: null,
    pendingSandboxRound: false,
    skinName: 'tropical-treats',
    demoHistory: loadDemoHistory(),
    playbackSkin: null,
    replaying: false,
    setReady: (ready) => set({ ready }),
    setBet: (bet) => {
      const state = get();
      const steps: readonly number[] = state.sandbox?.bets ?? BET_STEPS;
      if (state.phase === 'idle' && !state.pendingSandboxRound && steps.includes(bet))
        set({ betAmount: bet });
    },
    toggleChance: () => {
      const state = get();
      if (
        state.phase === 'idle' &&
        !state.pendingSandboxRound &&
        (!state.sandbox ||
          state.sandbox.cost(state.betAmount, modeNumber.DoubleChance) !== undefined)
      )
        set({ playMode: state.playMode === 'DoubleChance' ? 'Standard' : 'DoubleChance' });
    },
    setDisplayWin: (displayWin) => set({ displayWin }),
    setFreeSpinsRemaining: (freeSpinsRemaining) => set({ freeSpinsRemaining }),
    setMuted: (muted) => set((state) => ({ audioMix: { ...state.audioMix, muted } })),
    setVolume: (channel, volume) => {
      if (Number.isFinite(volume))
        set((state) => ({
          audioMix: { ...state.audioMix, [channel]: Math.max(0, Math.min(1, volume)) },
        }));
    },
    setAutoplay: (autoplay) => set({ autoplay: Math.max(0, Math.min(100, Math.floor(autoplay))) }),
    setPrompt: (prompt) => set({ prompt }),
    clearError: () => set({ error: null }),
    spin: async (override) => {
      const state = get();
      if (!state.ready || state.phase !== 'idle' || state.prompt || state.pendingSandboxRound)
        return;
      const mode = override ?? state.playMode;
      const sandbox = state.sandbox;
      if (
        sandbox &&
        (!sandbox.session.offer.enabled ||
          sandbox.cost(state.betAmount, modeNumber[mode]) === undefined)
      )
        return;
      const cost = wagerCost(state.betAmount, mode, sandbox);
      if (!sandbox && cost > state.credits) {
        set({ error: 'Not enough demo credits', autoplay: 0 });
        return;
      }
      set({
        phase: 'requesting',
        error: null,
        displayWin: 0,
        lastResult: null,
        credits: sandbox ? state.credits : state.credits - cost,
      });
      const createdAt = Date.now();
      try {
        const request = { mode: modeNumber[mode], bet: state.betAmount };
        if (sandbox) {
          set(sandboxResult(await sandbox.spin(request), state.credits));
          return;
        }
        const result = await api(request);
        if (Math.abs(result.betCharged - cost) > 1e-8)
          throw new Error('Unexpected wager returned by the engine');
        const demoHistory = [
          { skin: state.skinName, mode: request.mode, createdAt, result },
          ...state.demoHistory.slice(0, demoHistoryLimit - 1),
        ];
        try {
          sessionStorage.setItem(demoHistoryKey, JSON.stringify(demoHistory));
        } catch {
          // The current page keeps its history if tab storage is unavailable or full.
        }
        set({ lastResult: result, phase: 'playing', demoHistory });
      } catch (error) {
        set({
          error: error instanceof Error ? error.message : 'Spin request failed',
          phase: 'idle',
          credits: state.credits,
          pendingSandboxRound: sandbox?.hasPending() ?? false,
          autoplay: 0,
        });
      }
    },
    resumeSandboxRound: async () => {
      const state = get();
      const sandbox = state.sandbox;
      if (
        !sandbox ||
        !state.ready ||
        state.phase !== 'idle' ||
        !state.pendingSandboxRound ||
        state.prompt
      )
        return;
      set({ phase: 'requesting', error: null, lastResult: null, displayWin: 0 });
      try {
        const { round, balanceMinor } = await sandbox.resume();
        set(sandboxResult(round, state.credits, balanceMinor));
      } catch (error) {
        set({
          phase: 'idle',
          error: error instanceof Error ? error.message : 'Could not check the round.',
          pendingSandboxRound: sandbox.hasPending(),
          autoplay: 0,
        });
      }
    },
    replayRound: (result, skin) => {
      const state = get();
      if (!state.ready || state.phase !== 'idle' || state.prompt) return false;
      set({
        phase: 'playing',
        lastResult: result,
        playbackSkin: skin,
        displayWin: 0,
        displayWinBeforeReplay: state.displayWin,
        replaying: true,
        error: null,
        autoplay: 0,
      });
      return true;
    },
    finishPlayback: (error) => {
      const state = get();
      if (state.phase !== 'playing' || !state.lastResult) return;
      set({
        credits:
          state.sandbox || state.replaying
            ? state.credits
            : state.credits + state.lastResult.totalWin,
        phase: 'idle',
        displayWin: state.displayWinBeforeReplay ?? state.lastResult.totalWin,
        displayWinBeforeReplay: null,
        error: error ?? null,
        autoplay: error ? 0 : Math.max(0, state.autoplay - 1),
        playbackSkin: null,
        replaying: false,
      });
    },
  }));
}

export const useGame = createGameStore();
