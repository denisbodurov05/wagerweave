import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';

export default function NotFound() {
  return (
    <section className="shell not-found">
      <p className="eyebrow">404 / A little off the beaten path</p>
      <h1>
        Let’s get back
        <br />
        to the <em>play.</em>
      </h1>
      <Link className="button button-primary" href="/games">
        Explore the games <ArrowUpRight size={18} />
      </Link>
    </section>
  );
}
