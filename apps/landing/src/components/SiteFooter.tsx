import Link from 'next/link';
import { Brand } from './Brand';

export function SiteFooter() {
  return (
    <footer className="site-footer shell">
      <div className="footer-top">
        <Brand />
        <nav aria-label="Footer navigation">
          <Link href="/games">Games</Link>
          <Link href="/#studio">Studio</Link>
          <Link href="/operators">For operators</Link>
          <Link className="footer-contact" href="/#contact">
            Contact
          </Link>
        </nav>
      </div>
      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} Wagerweave</span>
        <span>Demos use virtual credits.</span>
      </div>
    </footer>
  );
}
