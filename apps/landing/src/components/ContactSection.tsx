import { ArrowUpRight } from 'lucide-react';
import { contactEmail } from '../data/games';

export function ContactSection({ studio = false }: { studio?: boolean }) {
  return (
    <section className="contact-section" id="contact" aria-labelledby="contact-title">
      <div className="shell" id={studio ? 'studio' : undefined}>
        <h2 id="contact-title">Bring Wagerweave to your players.</h2>
        {studio && <p>We’re an independent studio creating slots and arcade games.</p>}
        <a className="button button-primary" href={`mailto:${contactEmail}`}>
          Talk to the studio <ArrowUpRight size={18} aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}
