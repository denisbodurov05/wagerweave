import { useState } from 'react';
import { Risk, type Board } from '@wagerweave/contracts/plinko';
import type { Offer } from '@wagerweave/contracts/rgs';
import { GameMode } from '@wagerweave/contracts';
import {
  constellationFor,
  formatMultiplier,
  payoutGroups,
  payoutMultipliers,
} from '@wagerweave/wheel-frontend/model';
import { SelectField } from '../../components/SelectField';
import { money } from '../../lib/format';

const modes = {
  [GameMode.NORMAL]: 'Normal',
  [GameMode.DOUBLE_CHANCE]: 'Double Chance',
  [GameMode.FEATURE_BUY]: 'Feature Buy',
} as Record<number, string>;

const risks: Record<number, string> = {
  [Risk.LOW]: 'Low',
  [Risk.MEDIUM]: 'Medium',
  [Risk.HIGH]: 'High',
};

function Paytable({ board }: { board: Board }) {
  const [index, setIndex] = useState(0);
  const paytables = board.paytables.length ? board.paytables : [board];
  const selected = paytables[index] ?? paytables[0];
  return (
    <div className="offer-paytable">
      {paytables.length > 1 && (
        <SelectField
          label="Paytable"
          value={String(index)}
          onValueChange={(value) => setIndex(Number(value))}
          options={paytables.map((table, tableIndex) => ({
            value: String(tableIndex),
            label: `${table.rows} lines · ${risks[table.risk] || 'Default'}`,
          }))}
        />
      )}
      <p className="form-note">
        {selected.multipliersHundredths.map((value) => `${value / 100}×`).join(' · ')}
      </p>
    </div>
  );
}

export function OfferMath({ offer }: { offer: Offer }) {
  const offeredModes = [...new Set(offer.wagers.map((wager) => wager.mode))];
  return (
    <details>
      <summary>{offer.mathVersion}</summary>
      <div className="offer-paytable">
        {offeredModes.map((mode) => (
          <div key={mode}>
            <strong>{modes[mode] ?? mode}</strong>
            <small>
              {offer.wagers
                .filter((wager) => wager.mode === mode)
                .map((wager) => money(wager.wagerMinor, offer.currency))
                .join(', ')}
            </small>
          </div>
        ))}
        {offer.plinkoBoard && <Paytable board={offer.plinkoBoard} />}
        {offer.wheelPaytable && (
          <p className="form-note">
            {payoutGroups(payoutMultipliers(offer.wheelPaytable))
              .map(
                ([multiplier, count]) =>
                  `${constellationFor(multiplier).name} ${formatMultiplier(multiplier)} on ${count} ${count === 1 ? 'sector' : 'sectors'}`,
              )
              .join(' · ')}
          </p>
        )}
      </div>
    </details>
  );
}
