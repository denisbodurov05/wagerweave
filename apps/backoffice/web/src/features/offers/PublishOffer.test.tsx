// @vitest-environment jsdom
import '../../../test/dialog';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { PublishOffer } from './PublishOffer';

const releases = [
  { key: 'tumble', title: 'Tumble', skins: ['blossom-bounty', 'lucky-slice'] },
  { key: 'shell', title: 'Shell', skins: ['shell'] },
];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function openPublisher() {
  const user = userEvent.setup();
  const refresh = vi.fn();
  render(<PublishOffer operator="operator-a" operatorName="Partner A" refresh={refresh} />);

  await user.click(screen.getByRole('button', { name: 'Publish offer' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Publish offer' }));
  await dialog.findByText('blossom-bounty');
  return { user, dialog, refresh };
}

test('switches to the new game’s skin and removes modes from the previous game', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(releases)));
  const { user, dialog } = await openPublisher();
  await user.click(dialog.getByRole('checkbox', { name: 'Feature Buy' }));

  await user.click(dialog.getByRole('combobox', { name: 'Game' }));
  await user.click(await dialog.findByRole('option', { name: 'Shell' }));

  expect(dialog.getByRole('combobox', { name: 'Skin' }).textContent).toContain('shell');
  expect(dialog.queryByRole('checkbox', { name: 'Feature Buy' })).toBeNull();
});

test('publishes the selected operator’s stakes in minor units and reports the revision', async () => {
  const fetchMock = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json(releases))
    .mockResolvedValueOnce(Response.json({ token: 'test-token', headerName: 'X-CSRF-TOKEN' }))
    .mockResolvedValueOnce(Response.json({ key: 'summer', revision: 3 }));
  vi.stubGlobal('fetch', fetchMock);
  const { user, dialog, refresh } = await openPublisher();

  await user.type(dialog.getByLabelText('Offer key'), 'summer');
  await user.type(dialog.getByLabelText('Title'), 'Summer offer');
  const stakes = dialog.getByLabelText('Stakes in USD');
  await user.clear(stakes);
  await user.type(stakes, '0.01, 1.2 5');
  await user.click(dialog.getByRole('checkbox', { name: 'Feature Buy' }));
  await user.click(dialog.getByRole('button', { name: 'Publish offer' }));

  expect(await screen.findByText('Published summer revision 3.')).toBeTruthy();
  const [url, options] = fetchMock.mock.calls[2];
  expect(url).toBe('/api/backoffice/operators/operator-a/offers');
  expect(options?.method).toBe('POST');
  expect(JSON.parse(String(options?.body))).toEqual({
    key: 'summer',
    title: 'Summer offer',
    game: 'tumble',
    skin: 'blossom-bounty',
    baseBetsMinor: [1, 120, 500],
    modes: ['GAME_MODE_NORMAL', 'GAME_MODE_FEATURE_BUY'],
  });
  expect(refresh).toHaveBeenCalledOnce();
});
