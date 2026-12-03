'use client';

import { useEffect, useState } from 'react';

type Result<T> =
  { key: string; data: T; error?: never } | { key: string; data?: never; error: string };

export function useResource<T>(
  path: string | null,
  load: (path: string, signal: AbortSignal) => Promise<T>,
) {
  const [result, setResult] = useState<Result<T>>();
  const [revision, setRevision] = useState(0);
  const key = `${path}|${revision}`;

  useEffect(() => {
    if (path === null) return;
    const controller = new AbortController();
    void load(path, controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ key, data });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setResult({ key, error: error instanceof Error ? error.message : 'The request failed.' });
        }
      },
    );
    return () => controller.abort();
  }, [path, key, load]);

  const current = result?.key === key ? result : undefined;
  return {
    data: current?.data,
    error: current?.error,
    loading: path !== null && !current,
    retry: () => setRevision((value) => value + 1),
  };
}
