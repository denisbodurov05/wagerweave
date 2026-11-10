import type { PlinkoRoundControls } from '../hooks/usePlinkoRounds';

export function PlinkoAutoFields({
  autoFields,
  setAutoFields,
  locked,
}: Pick<PlinkoRoundControls, 'autoFields' | 'setAutoFields' | 'locked'>) {
  return (
    <fieldset disabled={locked}>
      <label>
        Rounds
        <input
          type="number"
          inputMode="numeric"
          name="rounds"
          min="1"
          max="100"
          step="1"
          value={autoFields.rounds}
          onChange={(event) => setAutoFields({ ...autoFields, rounds: event.currentTarget.value })}
          required
        />
      </label>
      <label>
        Stop on Loss
        <input
          type="number"
          inputMode="decimal"
          name="loss"
          min="0.01"
          max="1000000"
          step="0.01"
          placeholder="Off"
          value={autoFields.loss}
          onChange={(event) => setAutoFields({ ...autoFields, loss: event.currentTarget.value })}
        />
      </label>
      <label>
        Stop on Profit
        <input
          type="number"
          inputMode="decimal"
          name="profit"
          min="0.01"
          max="1000000"
          step="0.01"
          placeholder="Off"
          value={autoFields.profit}
          onChange={(event) => setAutoFields({ ...autoFields, profit: event.currentTarget.value })}
        />
      </label>
    </fieldset>
  );
}
