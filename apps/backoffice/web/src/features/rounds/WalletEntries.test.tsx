// @vitest-environment jsdom
import { fromJson } from '@bufbuild/protobuf';
import { WalletEntrySchema } from '@wagerweave/contracts/rgs';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { WalletEntries } from './WalletEntries';

afterEach(cleanup);

test('keeps the recorded signed amounts and resulting balances paired with their ledger references', () => {
  const entries = [
    { reference: 'round:debit', kind: 'debit', amountMinor: '-100', balanceAfterMinor: '900' },
    { reference: 'round:credit', kind: 'credit', amountMinor: '288', balanceAfterMinor: '1188' },
  ].map((entry) => fromJson(WalletEntrySchema, entry));

  render(<WalletEntries entries={entries} currency="USD" />);

  const debit = within(screen.getByRole('row', { name: /round:debit/ }));
  const credit = within(screen.getByRole('row', { name: /round:credit/ }));
  expect(debit.getByText('−USD 1.00')).toBeTruthy();
  expect(debit.getByText('USD 9.00')).toBeTruthy();
  expect(credit.getByText('USD 2.88')).toBeTruthy();
  expect(credit.getByText('USD 11.88')).toBeTruthy();
});
