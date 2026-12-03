import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight, Layers3, WalletCards, MonitorPlay } from 'lucide-react';
import { ContactSection } from '../../components/ContactSection';
import { GameArt } from '../../components/GameArt';

export const metadata: Metadata = {
  title: 'For operators',
  description:
    'Get to know Wagerweave’s games and integration approach. Talk to the studio about game demos, operator launches and wallet integration.',
};
export default function OperatorsPage() {
  return (
    <>
      <section className="operator-hero shell">
        <div>
          <p className="eyebrow">For operators & partners</p>
          <h1>
            A little more
            <br />
            <em>character.</em>
          </h1>
          <p>
            Give your collection a fresh perspective. Meet four distinctive games from a studio that
            cares about the small things.
          </p>
          <a className="button button-primary" href="#contact">
            Start a conversation <ArrowUpRight size={18} />
          </a>
        </div>
        <div className="operator-art">
          <GameArt game="mines" />
        </div>
      </section>
      <section className="operator-details shell">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Built to connect</p>
            <h2>
              Original play.
              <br />A considered platform.
            </h2>
          </div>
          <p>
            Explore the games today. Talk with us about integration requirements and availability
            for your platform.
          </p>
        </div>
        <div className="operator-pillars">
          <article>
            <MonitorPlay />
            <h3>Games with personality</h3>
            <p>
              Browser-based experiences for desktop and mobile, with accessible demos to help you
              explore the collection.
            </p>
          </article>
          <article>
            <WalletCards />
            <h3>Your player. Your wallet.</h3>
            <p>
              Operator session launches and a seamless wallet flow for bet debits and win credits.
            </p>
          </article>
          <article>
            <Layers3 />
            <h3>A connected experience</h3>
            <p>
              Centralised round history and settlement, with each game bringing its own rules and
              distinctive play.
            </p>
          </article>
        </div>
        <div className="operator-note">
          <span className="status-dot" />
          <p>
            We’re developing our operator offering. Contact us to discuss integration, testing, and
            launch requirements.
          </p>
          <Link className="text-link" href="/games">
            Try the games <ArrowUpRight size={18} />
          </Link>
        </div>
      </section>
      <ContactSection />
    </>
  );
}
