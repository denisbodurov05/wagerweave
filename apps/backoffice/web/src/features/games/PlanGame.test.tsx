// @vitest-environment jsdom
import '../../../test/dialog';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { savePlan } from './api';
import { PlanGame } from './PlanGame';

vi.mock('./api', () => ({ savePlan: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

test('derives the planned title’s key and records its selected category', async () => {
  const plan = {
    key: 'royal-flush',
    title: 'Royal Flush!',
    family: 'Table' as const,
    createdAt: '2026-12-08T10:00:00Z',
    createdBy: 'test-staff',
  };
  vi.mocked(savePlan).mockResolvedValue(plan);
  const onSaved = vi.fn();
  const user = userEvent.setup();
  render(<PlanGame onSaved={onSaved} onDismiss={vi.fn()} />);

  await user.type(screen.getByLabelText('Game title'), plan.title);
  expect((screen.getByLabelText('Game key') as HTMLInputElement).value).toBe(plan.key);
  await user.click(screen.getByRole('combobox', { name: 'Category' }));
  await user.click(await screen.findByRole('option', { name: 'Table' }));
  await user.click(screen.getByRole('button', { name: 'Add planned game' }));

  await waitFor(() => expect(onSaved).toHaveBeenCalledExactlyOnceWith(plan));
  expect(vi.mocked(savePlan)).toHaveBeenCalledExactlyOnceWith({
    key: plan.key,
    title: plan.title,
    family: plan.family,
  });
});
