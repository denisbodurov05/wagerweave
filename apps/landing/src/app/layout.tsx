import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { SiteHeader } from '../components/SiteHeader';
import { SiteFooter } from '../components/SiteFooter';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Wagerweave — Independent game studio', template: '%s | Wagerweave' },
  description:
    'Discover Wagerweave, an independent game studio. Explore Tumble, Plinko, Casino Mines and Moon Spire, and play free demos with virtual credits.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        <SiteHeader />
        <main id="main-content">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
