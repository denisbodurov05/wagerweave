'use client';

import { useState } from 'react';

export function useAction() {
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  function reset() {
    setError('');
    setMessage('');
  }

  async function run(action: () => Promise<string>) {
    setWorking(true);
    reset();
    try {
      setMessage(await action());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The request failed.');
    } finally {
      setWorking(false);
    }
  }

  return { working, error, message, reset, run };
}
