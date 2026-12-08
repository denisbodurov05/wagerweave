// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { OperatorScope } from './OperatorScope';

const directory = [
  { id: 'one', key: 'first-operator', seamlessWallet: false, enabledOffers: 1 },
  { id: 'two', key: 'second-operator', seamlessWallet: false, enabledOffers: 0 },
];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderScope(initialOperator?: string) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(directory)));
  return render(
    <OperatorScope initialOperator={initialOperator}>
      {(operator) => <h2>Records for {operator.key}</h2>}
    </OperatorScope>,
  );
}

test('uses the selected operator for scoped records as the operator changes', async () => {
  const user = userEvent.setup();
  renderScope('two');
  expect(await screen.findByRole('heading', { name: 'Records for second-operator' })).toBeTruthy();

  await user.click(await screen.findByRole('combobox', { name: 'Operator' }));
  await user.click(await screen.findByRole('option', { name: 'first-operator' }));

  expect(await screen.findByRole('heading', { name: 'Records for first-operator' })).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Records for second-operator' })).toBeNull();
});

test('asks staff to choose an operator when a deep link points to a missing entry', async () => {
  renderScope('missing');

  expect(await screen.findByText('Choose an operator.', { exact: true })).toBeTruthy();
  expect(screen.queryByRole('heading', { name: /Records for/ })).toBeNull();
});
