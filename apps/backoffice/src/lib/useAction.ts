'use client';

import { useState } from 'react';

export function useAction() {
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function run(action: () => Promise<string>) {
    setWorking(true);
    setError('');
    setMessage('');
    try {
      setMessage(await action());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The request failed.');
    } finally {
      setWorking(false);
    }
  }

  return { working, error, message, run };
}
