'use client';

import { createContext, useContext } from 'react';
import type { Staff, StaffPermission } from './api';

export const StaffAccount = createContext<Staff | null>(null);

export function useCan(permission: StaffPermission) {
  return useContext(StaffAccount)?.permissions?.includes(permission) ?? false;
}
