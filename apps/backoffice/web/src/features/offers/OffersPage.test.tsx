// @vitest-environment jsdom
import '../../../test/dialog';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { StaffAccount } from '../staff/access';
import { OffersPage } from './OffersPage';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test('confirms disabling an offer and refreshes the selected operator’s offers', async () => {
  let enabled = true;
  const fetchMock = vi.fn<typeof fetch>(async (url, request) => {
    if (url === '/api/backoffice/operators') {
      return Response.json([
        { id: 'one', key: 'Partner A', seamlessWallet: false, enabledOffers: 1 },
      ]);
    }
    if (url === '/api/backoffice/csrf') {
      return Response.json({ token: 'test-token', headerName: 'X-CSRF-TOKEN' });
    }
    if (request?.method === 'PUT') {
      enabled = false;
      return Response.json({});
    }
    return Response.json({
      offers: [{ key: 'shell-qa', title: 'Shell QA', game: 'shell', currency: 'USD', enabled }],
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  const user = userEvent.setup();
  render(
    <StaffAccount.Provider value={{ username: 'test-staff', permissions: ['games.manage'] }}>
      <OffersPage initialOperator="one" initialGame="shell" />
    </StaffAccount.Provider>,
  );

  const disable = await screen.findByRole('button', { name: 'Disable Shell QA' });
  await user.click(disable);
  await user.click(
    within(screen.getByRole('dialog', { name: 'Disable offer?' })).getByRole('button', {
      name: 'Cancel',
    }),
  );
  expect(fetchMock.mock.calls.filter(([, options]) => options?.method === 'PUT')).toHaveLength(0);

  await user.click(disable);
  await user.click(
    within(screen.getByRole('dialog', { name: 'Disable offer?' })).getByRole('button', {
      name: 'Disable offer',
    }),
  );

  expect(await screen.findByRole('button', { name: 'Enable Shell QA' })).toBeTruthy();
  const writes = fetchMock.mock.calls.filter(([, options]) => options?.method === 'PUT');
  expect(writes).toEqual([
    [
      '/api/backoffice/operators/one/offers/shell-qa',
      expect.objectContaining({ body: '{"enabled":false}' }),
    ],
  ]);
});
