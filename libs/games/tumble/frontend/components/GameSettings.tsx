import { Coins, History, Volume2 } from 'lucide-react';
import { useGame, wagerCost } from '../store/game';
import { AudioSettings } from './AudioSettings';
import { BetStepper } from './BetStepper';

export function GameSettings({ openHistory }: { openHistory: () => void }) {
  const bet = useGame((state) => state.betAmount);
  const mode = useGame((state) => state.playMode);
  const historyDisabled = useGame((state) => !state.ready || state.phase !== 'idle');

  return (
    <div className="ww-game-settings">
      <section className="ww-menu-card">
        <h3>
          <Coins aria-hidden="true" /> Base bet
        </h3>
        <p>Sets the value used to calculate payouts.</p>
        <BetStepper />
        {mode === 'DoubleChance' && (
          <p className="ww-settings-total">
            With Double Chance <strong>${wagerCost(bet, mode).toFixed(2)}</strong>
          </p>
        )}
      </section>
      <section className="ww-menu-card">
        <h3>
          <Volume2 aria-hidden="true" /> Audio
        </h3>
        <p>Set the volume for each channel.</p>
        <AudioSettings />
      </section>
      <section className="ww-menu-card ww-history-card">
        <h3>
          <History aria-hidden="true" /> Round history
        </h3>
        <button
          className="ww-secondary"
          type="button"
          disabled={historyDisabled}
          onClick={openHistory}
        >
          Open round history
        </button>
      </section>
    </div>
  );
}
