'use client';

import { createContext, useContext } from 'react';
import type { Staff } from './api';

export const StaffAccount = createContext<Staff | null>(null);

export function useCan(
  permission: 'games.manage' | 'operators.manage' | 'promotions.manage' | 'limits.manage',
) {
  return useContext(StaffAccount)?.permissions?.includes(permission) ?? false;
}
