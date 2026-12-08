// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { useResource } from './useResource';

afterEach(cleanup);

function pendingResponse() {
  let resolve!: (value: string) => void;
  const promise = new Promise<string>((complete) => {
    resolve = complete;
  });
  return { promise, resolve };
}

test('discards a late response from the previous operator scope', async () => {
  const previous = pendingResponse();
  const current = pendingResponse();
  const load = vi.fn((path: string, _signal: AbortSignal) =>
    path === '/operators/one' ? previous.promise : current.promise,
  );
  const { result, rerender } = renderHook(({ path }) => useResource(path, load), {
    initialProps: { path: '/operators/one' },
  });

  rerender({ path: '/operators/two' });
  expect(load.mock.calls[0][1].aborted).toBe(true);
  expect(result.current).toMatchObject({ loading: true, data: undefined });

  await act(async () => current.resolve('Second operator'));
  await act(async () => previous.resolve('First operator'));
  expect(result.current).toMatchObject({ loading: false, data: 'Second operator' });
});

test('retries a failed request and clears the previous error', async () => {
  const load = vi
    .fn<(path: string, signal: AbortSignal) => Promise<string[]>>()
    .mockRejectedValueOnce(new Error('Service unavailable'))
    .mockResolvedValueOnce([]);
  const { result } = renderHook(() => useResource('/operators', load));

  await waitFor(() => expect(result.current.error).toBe('Service unavailable'));
  act(() => result.current.retry());
  await waitFor(() => expect(result.current.data).toEqual([]));
  expect(result.current).toMatchObject({ error: undefined, loading: false });
  expect(load).toHaveBeenCalledTimes(2);
});
