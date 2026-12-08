// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { grantPromotion } from './api';
import { PromotionForm } from './PromotionForm';

vi.mock('./api', () => ({ grantPromotion: vi.fn() }));
const grant = vi.mocked(grantPromotion);

beforeEach(() => {
  grant.mockResolvedValue({
    id: 'grant',
    game: 'shell',
    playerReference: 'test+player',
    label: 'Launch credit',
    amountMinor: 129,
    balanceAfterMinor: '10129',
    createdBy: 'test-staff',
    createdAt: '2026-12-08T10:00:00Z',
  });
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

async function prepare(amount = '1.29') {
  const refresh = vi.fn();
  const user = userEvent.setup();
  render(
    <PromotionForm
      operator="partner-a"
      initialGame="shell"
      initialPlayer="  test+player  "
      refresh={refresh}
    />,
  );
  await user.type(screen.getByLabelText('Promotion name'), '  Launch credit  ');
  const credit = screen.getByLabelText('Credit amount in USD');
  await user.type(credit, amount);
  return { user, credit, refresh, submit: screen.getByRole('button', { name: 'Credit wallet' }) };
}

test('credits the exact scoped player amount and refreshes the history', async () => {
  const { user, submit, refresh } = await prepare();

  await user.click(submit);

  expect(await screen.findByText('Credited USD 1.29 to test+player.')).toBeTruthy();
  expect(grant).toHaveBeenCalledExactlyOnceWith('partner-a', {
    id: expect.any(String),
    playerReference: 'test+player',
    game: 'shell',
    label: 'Launch credit',
    amountMinor: 129,
  });
  expect(refresh).toHaveBeenCalledOnce();
});

test('keeps the same request ID when retrying the same credit after a failed response', async () => {
  grant.mockRejectedValueOnce(new Error('Connection interrupted'));
  const { user, submit } = await prepare();

  await user.click(submit);
  await screen.findByText('Connection interrupted');
  await user.click(submit);
  await screen.findByText('Credited USD 1.29 to test+player.');

  expect(grant).toHaveBeenCalledTimes(2);
  expect(grant.mock.calls[1]).toEqual(grant.mock.calls[0]);
});

test('starts a new credit request when staff changes the amount after a failure', async () => {
  grant.mockRejectedValueOnce(new Error('Please review the amount'));
  const { user, submit, credit } = await prepare();

  await user.click(submit);
  await screen.findByText('Please review the amount');
  await user.clear(credit);
  await user.type(credit, '2');
  await user.click(submit);
  await screen.findByText('Credited USD 2.00 to test+player.');

  const first = grant.mock.calls[0][1];
  const second = grant.mock.calls[1][1];
  expect(second).toEqual({ ...first, id: expect.any(String), amountMinor: 200 });
  expect(second.id).not.toBe(first.id);
});

test('rejects fractional cents before sending a credit request', async () => {
  const { credit } = await prepare('1.001');

  const form = credit.closest('form');
  if (!form) throw new Error('Credit form is missing');
  fireEvent.submit(form);

  expect(await screen.findByText('Enter a USD amount with up to two decimals.')).toBeTruthy();
  expect(grant).not.toHaveBeenCalled();
});
