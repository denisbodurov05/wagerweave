import type { ReactNode } from 'react';
import { StaffConsole } from '../../features/staff/StaffConsole';

export default function ConsoleLayout({ children }: { children: ReactNode }) {
  return <StaffConsole>{children}</StaffConsole>;
}
