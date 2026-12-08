// @vitest-environment jsdom
import '../../../test/dialog';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { write } from '../../lib/api';
import { ProvisionOperator } from './ProvisionOperator';

vi.mock('../../lib/api', () => ({ write: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const operator = { id: 'one', key: 'partner-qa', seamlessWallet: false, enabledOffers: 0 };

async function openForm() {
  const user = userEvent.setup();
  const refresh = vi.fn();
  render(<ProvisionOperator refresh={refresh} />);

  await user.click(screen.getByRole('button', { name: 'Add operator' }));
  const dialog = within(screen.getByRole('dialog', { name: 'New sandbox operator' }));
  await user.type(dialog.getByLabelText('Operator slug'), operator.key);
  return { user, submit: dialog.getByRole('button', { name: 'Create operator' }), refresh };
}

test('retries the same operator slug with its original generated credential', async () => {
  const issued = vi.mocked(write);
  issued.mockRejectedValueOnce(new Error('Connection interrupted')).mockResolvedValueOnce(operator);
  const { user, submit } = await openForm();

  await user.click(submit);
  await screen.findByText('Connection interrupted');
  await user.click(submit);

  const firstCall = issued.mock.calls[0];
  expect(firstCall).toEqual([
    '/operators',
    { key: operator.key, credential: expect.stringMatching(/^[a-f0-9]{64}$/) },
  ]);
  expect(issued.mock.calls[1]).toEqual(firstCall);
  expect(await screen.findByRole('dialog', { name: 'API key for partner-qa' })).toBeTruthy();
});

test('exposes the issued key in the success dialog and clears it on dismissal', async () => {
  vi.mocked(write).mockResolvedValue(operator);
  const { user, submit, refresh } = await openForm();

  await user.click(submit);

  const issued = (await screen.findByLabelText('Operator API key')) as HTMLInputElement;
  expect(issued.readOnly).toBe(true);
  expect(issued.value).toMatch(/^[a-f0-9]{64}$/);
  expect(refresh).toHaveBeenCalledOnce();
  await user.click(screen.getByRole('button', { name: 'Done' }));
  expect(screen.queryByLabelText('Operator API key')).toBeNull();

  await user.click(screen.getByRole('button', { name: 'Add operator' }));
  expect(screen.getByRole('dialog', { name: 'New sandbox operator' })).toBeTruthy();
});
