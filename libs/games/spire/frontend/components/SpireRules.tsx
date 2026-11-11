export function SpireRules() {
  return (
    <div className="mines-dialog-card">
      <p>
        Climb eight floors from the bottom. Low risk has four paths with three safe, Medium has
        three paths with two safe, and High has two paths with one safe. Choose a tile on the lit
        floor. A safe tile becomes an upward arrow and unlocks the next floor. Cash out after any
        safe step. A mine ends the climb, and reaching the top cashes out automatically.
      </p>
      <p>
        The payout schedule returns 96% of the fair payout before amounts are rounded down to cents.
      </p>
      <>
        <h3>Auto Bet</h3>
        <p>
          Auto Bet picks a random path on each floor, or follows your custom path when enabled, and
          cashes out after your target floor is cleared. Choose 1–100 climbs and optional limits for
          net loss or profit. Limits are checked after each completed climb. Changing risk clears
          the custom path.
        </p>
        <p>
          On win and On loss can reset to the original bet or increase the previous bet by your
          chosen percentage. Increases round up to the next $0.10 step. Auto Bet stops before a new
          wager if that bet exceeds $10, is unavailable for the offer, or exceeds your credits.
        </p>
        <p>
          Stop after this climb finishes the current climb before stopping. A connection or wallet
          error stops Auto Bet; resolve the round before starting again.
        </p>
      </>
    </div>
  );
}
