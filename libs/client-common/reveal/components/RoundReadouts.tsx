import { useAnimatedValue } from '../hooks/useAnimatedValue';
import { Status, type Snapshot } from '@wagerweave/contracts/mines';
import { RevealTileArt } from './RevealTileArt';
import { CashoutWin } from './CashoutWin';

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const multipliers = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const money = (minor: bigint) => currency.format(Number(minor) / 100);

function PayoutValue({
  label,
  amount,
  multiplier,
  roundId,
}: {
  label: string;
  amount: bigint | undefined;
  multiplier: number;
  roundId: string | undefined;
}) {
  const shownAmount = useAnimatedValue(Number(amount ?? 0n), roundId);
  const shownMultiplier = useAnimatedValue(multiplier, roundId);
  return (
    <div>
      <dt>{label}</dt>
      <dd
        aria-label={
          amount === undefined
            ? 'Unavailable'
            : `${multipliers.format(multiplier)} times, ${money(amount)}`
        }
      >
        <span aria-hidden="true">
          {amount === undefined ? '—' : `${multipliers.format(shownMultiplier)}×`}
        </span>
        <strong aria-hidden="true">
          {amount === undefined ? '—' : currency.format(Math.round(shownAmount) / 100)}
        </strong>
      </dd>
    </div>
  );
}

export function RoundPayouts({
  round,
  next,
  currentMultiplier,
  nextMultiplier,
  animateLoss,
  confirmedCashout,
  summit = false,
  label = 'Round payouts',
}: {
  round?: Snapshot;
  next: bigint | undefined;
  currentMultiplier: number;
  nextMultiplier: number;
  animateLoss: boolean;
  confirmedCashout: boolean;
  summit?: boolean;
  label?: string;
}) {
  if (round?.status === Status.BUST) {
    return (
      <div className="spire-loss" role="img" aria-label="Round lost">
        <div
          className="mines-tile spire-loss-art"
          data-state="mine"
          data-hit="true"
          data-reveal={animateLoss ? '' : undefined}
          aria-hidden="true"
        >
          <RevealTileArt mine hit animate={animateLoss} />
        </div>
      </div>
    );
  }

  if (confirmedCashout && round) {
    return <CashoutWin key={round.roundId} amount={round.payoutMinor} summit={summit} />;
  }

  return (
    <dl className="spire-payouts" aria-label={label} aria-live="polite" hidden={!round}>
      {[
        { label: 'Current', amount: round?.payoutMinor ?? 0n, multiplier: currentMultiplier },
        { label: 'Next', amount: next, multiplier: nextMultiplier },
      ].map((value) => (
        <PayoutValue key={value.label} {...value} roundId={round?.roundId} />
      ))}
    </dl>
  );
}

export function WalletReadouts({ balance, stake }: { balance: bigint; stake: bigint | undefined }) {
  return (
    <dl className="spire-wallet" aria-label="Wallet">
      <div>
        <dt>Credits</dt>
        <dd data-testid="mines-balance">{money(balance)}</dd>
      </div>
      <div>
        <dt>Bet</dt>
        <dd>{stake === undefined ? '—' : money(stake)}</dd>
      </div>
    </dl>
  );
}
