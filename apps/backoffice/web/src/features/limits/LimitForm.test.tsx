// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { saveLimit, type LimitRule } from './api';
import { LimitForm } from './LimitForm';

vi.mock('./api', () => ({ saveLimit: vi.fn() }));
const save = vi.mocked(saveLimit);
const rule: LimitRule = {
  id: 'limit',
  game: 'tumble',
  playerReference: 'saved-player',
  maxWagerMinor: 125,
  blocked: false,
  enabled: true,
  reason: 'Existing cap',
  updatedBy: 'test-staff',
  updatedAt: '2026-12-08T10:00:00Z',
};

beforeEach(() => {
  save.mockResolvedValue(rule);
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function openForm(existing?: LimitRule) {
  const refresh = vi.fn();
  const user = userEvent.setup();
  render(
    <LimitForm
      operator="operator-a"
      player="player+qa"
      game="shell"
      rule={existing}
      refresh={refresh}
      reset={vi.fn()}
    />,
  );
  return { user, refresh, submit: screen.getByRole('button', { name: 'Save limit' }) };
}

test('creates a scoped block with an omitted stake cap', async () => {
  const { user, submit, refresh } = openForm();
  await user.type(screen.getByLabelText('Reason'), 'Account review');
  await user.click(screen.getByRole('checkbox', { name: 'Block play' }));
  await user.click(submit);

  expect(await screen.findByText('Limit saved.')).toBeTruthy();
  expect(save).toHaveBeenCalledExactlyOnceWith('operator-a', {
    playerReference: 'player+qa',
    game: 'shell',
    maxWagerMinor: null,
    blocked: true,
    enabled: true,
    reason: 'Account review',
  });
  expect(refresh).toHaveBeenCalledOnce();
});

test('converts a new cap to cents while retaining the operator and game scope', async () => {
  const { user, submit } = openForm();
  await user.type(screen.getByLabelText('Maximum wager in USD'), '2.05');
  await user.type(screen.getByLabelText('Reason'), 'Risk cap');
  await user.click(submit);

  expect(await screen.findByText('Limit saved.')).toBeTruthy();
  expect(save).toHaveBeenCalledExactlyOnceWith('operator-a', {
    playerReference: 'player+qa',
    game: 'shell',
    maxWagerMinor: 205,
    blocked: false,
    enabled: true,
    reason: 'Risk cap',
  });
});

test('disables the existing rule without moving it into the active filter scope', async () => {
  const { user, submit } = openForm(rule);
  expect((screen.getByLabelText('Player reference') as HTMLInputElement).readOnly).toBe(true);
  await user.click(screen.getByRole('checkbox', { name: 'Enabled' }));
  await user.click(submit);

  expect(await screen.findByText('Limit saved.')).toBeTruthy();
  expect(save).toHaveBeenCalledExactlyOnceWith('operator-a', {
    playerReference: rule.playerReference,
    game: rule.game,
    maxWagerMinor: rule.maxWagerMinor,
    blocked: false,
    enabled: false,
    reason: rule.reason,
  });
});

test('keeps the attempted cap and displays the reason when the server rejects an update', async () => {
  save.mockRejectedValueOnce(new Error('This game is unavailable'));
  const { user, submit, refresh } = openForm();
  const cap = screen.getByLabelText('Maximum wager in USD') as HTMLInputElement;

  await user.type(cap, '3');
  await user.type(screen.getByLabelText('Reason'), 'Risk cap');
  await user.click(submit);

  expect(await screen.findByText('This game is unavailable')).toBeTruthy();
  expect(cap.value).toBe('3');
  expect(refresh).not.toHaveBeenCalled();
});
