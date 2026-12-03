'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Activity, Building2, CirclePlay, LayoutGrid, LogOut } from 'lucide-react';
import type { ReactNode } from 'react';
import { Brand } from './Brand';

const navigation = [
  {
    group: 'Operations',
    items: [
      { href: '/', label: 'Overview', icon: LayoutGrid },
      { href: '/operators', label: 'Operators', icon: Building2 },
    ],
  },
  {
    group: 'Investigation',
    items: [
      { href: '/rounds', label: 'Rounds', icon: CirclePlay },
      { href: '/activity', label: 'Audit log', icon: Activity },
    ],
  },
];

export function ConsoleLayout({
  username,
  onSignOut,
  signingOut,
  children,
}: {
  username: string;
  onSignOut: () => void;
  signingOut: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
  const section = navigation.flatMap((group) => group.items).find((item) => isActive(item.href));

  return (
    <div className="console">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <Brand />
          <span>Backoffice</span>
        </div>
        <nav aria-label="Backoffice">
          {navigation.map(({ group, items }) => (
            <div className="nav-group" key={group}>
              <p>{group}</p>
              {items.map(({ href, label, icon: Icon }) => (
                <Link key={href} href={href} aria-current={isActive(href) ? 'page' : undefined}>
                  <Icon size={18} aria-hidden="true" /> {label}
                </Link>
              ))}
            </div>
          ))}
        </nav>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Backoffice</span>
            <span aria-hidden="true">/</span>
            <strong>{section?.label}</strong>
          </div>
          <div className="staff-controls">
            <span className="environment">
              <span aria-hidden="true" />
              Sandbox
            </span>
            <span className="staff-name">{username}</span>
            <button
              className="icon-button"
              type="button"
              onClick={onSignOut}
              disabled={signingOut}
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut size={17} aria-hidden="true" />
            </button>
          </div>
        </header>
        <main className="main-content" id="main-content">
          {children}
        </main>
      </div>
    </div>
  );
}
