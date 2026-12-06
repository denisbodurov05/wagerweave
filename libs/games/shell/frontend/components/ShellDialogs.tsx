import { X } from 'lucide-react';
import type { Ref } from 'react';
import { money, payoutMultipliers } from '../model/demo-ledger';
import type { CompletedRound } from '../model/demo-ledger';
import { slotNames, slots } from '../model/round';

export function ShellHistory({
  dialogRef,
  rounds,
}: {
  dialogRef: Ref<HTMLDialogElement>;
  rounds: CompletedRound[];
}) {
  return (
    <dialog ref={dialogRef} className="shell-dialog" aria-labelledby="shell-history-title">
      <header>
        <h2 id="shell-history-title">Round history</h2>
        <form method="dialog">
          <button type="submit" className="shell-button" aria-label="Close round history">
            <X size={20} aria-hidden="true" />
          </button>
        </form>
      </header>
      {rounds.length === 0 ? (
        <p className="shell-history-empty">Your completed rounds will appear here.</p>
      ) : (
        <>
          <div className="shell-history-key">
            <span>
              <i className="shell-ball" aria-hidden="true" /> Ball
            </span>
            <span>
              <i className="shell-picked-mark" aria-hidden="true">
                ✓
              </i>{' '}
              Your pick
            </span>
          </div>
          <ol aria-label="Completed rounds">
            {rounds.map((round) => (
              <li className="shell-history-round" key={round.number}>
                <div className="shell-round-tag">
                  <strong>Round {round.number}</strong>
                  {round.ballCount === 1 ? '1 ball' : '2 balls'}
                </div>
                <ol className="shell-mini-cups" aria-label={`Cups in round ${round.number}`}>
                  {slots.map((slot) => {
                    const hasBall = round.balls.includes(slot);
                    const picked = round.picked === slot;
                    return (
                      <li
                        key={slot}
                        data-ball={hasBall}
                        data-picked={picked}
                        aria-label={`${slotNames[slot]} cup, ${hasBall ? 'ball' : 'empty'}${picked ? ', your pick' : ''}`}
                      >
                        <i className="shell-mini-cup" aria-hidden="true" />
                        {hasBall && <i className="shell-ball" aria-hidden="true" />}
                        {picked && (
                          <i className="shell-picked-mark" aria-hidden="true">
                            ✓
                          </i>
                        )}
                      </li>
                    );
                  })}
                </ol>
                <dl className="shell-round-money">
                  <div>
                    <dt>Bet</dt>
                    <dd>{money(round.betMinor)}</dd>
                  </div>
                  <div>
                    <dt>Payout</dt>
                    <dd data-win={round.payoutMinor > 0}>{money(round.payoutMinor)}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ol>
        </>
      )}
    </dialog>
  );
}

export function ShellRules({ dialogRef }: { dialogRef: Ref<HTMLDialogElement> }) {
  return (
    <dialog
      ref={dialogRef}
      className="shell-dialog shell-rules"
      aria-labelledby="shell-rules-title"
    >
      <header>
        <h2 id="shell-rules-title">How to play</h2>
        <form method="dialog">
          <button type="submit" className="shell-button" aria-label="Close rules">
            <X size={20} aria-hidden="true" />
          </button>
        </form>
      </header>
      <p>
        Set your demo bet and choose one or two balls. Shuffle, then pick one cup. Ball positions
        are drawn independently of the animation.
      </p>
      <p>
        The <strong>one-ball mode</strong> has a 1 in 3 hit chance and pays{' '}
        {payoutMultipliers[1] / 100}×. The <strong>two-ball mode</strong> has a 2 in 3 hit chance
        and pays {payoutMultipliers[2] / 100}×. Gross payouts include the bet, with a theoretical
        return of {payoutMultipliers[1] / 3}% in both modes.
      </p>
    </dialog>
  );
}
