export function MinesRules() {
  return (
    <div className="mines-dialog-card">
      <p>
        Reveal gems to increase your payout. Cash out after any safe pick. A mine ends the round,
        and finding every gem cashes out automatically.
      </p>
      <p>
        The payout schedule returns 96% of the fair payout before amounts are rounded down to cents.
      </p>
      <h3>Auto Bet</h3>
      <p>
        Auto Bet reveals random unopened tiles, or follows your custom selection, then cashes out
        after your target number of safe picks. Choose 1–100 rounds. Finding every safe tile cashes
        out automatically.
      </p>
      <p>
        Net loss and profit limits are checked after each completed round. On win and On loss reset
        to your original bet or increase the previous bet by your chosen percentage, rounding up to
        the next $0.10. Auto Bet stops before an unavailable stake, a bet above $10, or insufficient
        credits. Stop after this round finishes the active round. A connection or wallet error stops
        Auto Bet; check the round before continuing.
      </p>
    </div>
  );
}
