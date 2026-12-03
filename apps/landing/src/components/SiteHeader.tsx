'use client';

import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { Brand } from './Brand';

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  return (
    <header className="site-header shell">
      <Brand />
      <button
        className="mobile-menu icon-button"
        type="button"
        aria-label={open ? 'Close navigation' : 'Open navigation'}
        aria-expanded={open}
        aria-controls="site-navigation"
        onClick={() => setOpen((current) => !current)}
      >
        {open ? <X size={22} /> : <Menu size={22} />}
      </button>
      <nav
        id="site-navigation"
        className={open ? 'site-nav is-open' : 'site-nav'}
        aria-label="Main navigation"
      >
        <Link
          href="/games"
          aria-current={pathname.startsWith('/games') ? 'page' : undefined}
          onClick={() => setOpen(false)}
        >
          Games
        </Link>
        <Link href="/#studio" onClick={() => setOpen(false)}>
          Studio
        </Link>
        <Link
          href="/operators"
          aria-current={pathname === '/operators' ? 'page' : undefined}
          onClick={() => setOpen(false)}
        >
          For operators
        </Link>
        <Link
          className="button button-primary nav-contact"
          href="/#contact"
          onClick={() => setOpen(false)}
        >
          Contact
        </Link>
      </nav>
    </header>
  );
}
