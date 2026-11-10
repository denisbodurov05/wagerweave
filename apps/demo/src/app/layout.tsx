import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Wagerweave Demo Lobby', template: '%s | Wagerweave Demo Lobby' },
  description: 'Explore Wagerweave games and try them with virtual credits.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <Link href="/">Wagerweave</Link>
          <span>Demo Lobby</span>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
