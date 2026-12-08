// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { useCursor } from './useCursor';

afterEach(cleanup);

test('restores previous cursors and keeps the first page at the beginning', () => {
  const { result } = renderHook(useCursor);

  act(() => result.current.next('page-2'));
  act(() => result.current.next('page-3'));
  expect(result.current).toMatchObject({ page: 3, cursor: 'page-3' });

  act(() => result.current.previous());
  expect(result.current).toMatchObject({ page: 2, cursor: 'page-2' });

  act(() => {
    result.current.previous();
    result.current.previous();
  });
  expect(result.current).toMatchObject({ page: 1, cursor: '' });
});
