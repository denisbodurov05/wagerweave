'use client';

import { useState } from 'react';

export function useCursor() {
  const [cursors, setCursors] = useState(['']);
  return {
    cursor: cursors.at(-1) ?? '',
    page: cursors.length,
    next: (value: string) => setCursors((current) => [...current, value]),
    previous: () => setCursors((current) => (current.length > 1 ? current.slice(0, -1) : current)),
  };
}
