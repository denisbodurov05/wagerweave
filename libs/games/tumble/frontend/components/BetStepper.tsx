import { Minus, Plus } from 'lucide-react';
import { adjacentBet, useGame } from '../store/game';

export function BetStepper() {
  const bet = useGame((s) => s.betAmount);
  const disabled = useGame((s) => s.phase !== 'idle' || !s.ready);
  const lowerBet = adjacentBet(bet, -1);
  const higherBet = adjacentBet(bet, 1);
  return (
    <div className="ww-bet-stepper">
      <button
        type="button"
        aria-label="Decrease base bet"
        title="Decrease base bet"
        disabled={disabled || lowerBet === undefined}
        onClick={() => lowerBet !== undefined && useGame.getState().setBet(lowerBet)}
      >
        <Minus />
      </button>
      <output aria-label="Base bet">${bet.toFixed(2)}</output>
      <button
        type="button"
        aria-label="Increase base bet"
        title="Increase base bet"
        disabled={disabled || higherBet === undefined}
        onClick={() => higherBet !== undefined && useGame.getState().setBet(higherBet)}
      >
        <Plus />
      </button>
    </div>
  );
}
