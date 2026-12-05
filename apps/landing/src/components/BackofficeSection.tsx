import { ChartLine, Search, SlidersHorizontal } from 'lucide-react';

const features = [
  {
    icon: ChartLine,
    title: 'Track game performance',
    description:
      'Follow observed RTP, settled rounds, stakes and payouts. Filter by period, operator or game.',
  },
  {
    icon: SlidersHorizontal,
    title: 'Manage operator offers',
    description: 'Set up operators, publish game offers, and manage promotions and player limits.',
  },
  {
    icon: Search,
    title: 'Investigate rounds',
    description: 'Look up players and rounds, trace wallet transactions, and review the audit log.',
  },
];

export function BackofficeSection() {
  return (
    <section className="backoffice-section" id="backoffice" aria-labelledby="backoffice-title">
      <div className="shell backoffice-layout">
        <div className="backoffice-intro">
          <h2 id="backoffice-title">Wagerweave Backoffice</h2>
          <p>Monitor game performance and manage operator launches from one console.</p>
        </div>
        <figure className="backoffice-preview">
          <div className="backoffice-screens">
            <img
              className="backoffice-overview"
              src="/backoffice/overview.webp"
              width="1800"
              height="1118"
              alt="Backoffice overview with its navigation sidebar and charts for daily RTP, stakes and payouts"
              loading="lazy"
            />
            <img
              className="backoffice-rounds"
              src="/backoffice/rounds.webp"
              width="1350"
              height="696"
              alt="Rounds view with filters and a table of game rounds, wagers, payouts and settlement status"
              loading="lazy"
            />
          </div>
          <figcaption>Sample Backoffice data with 96.3% observed RTP.</figcaption>
        </figure>
        <ul className="backoffice-features">
          {features.map(({ icon: Icon, title, description }) => (
            <li key={title}>
              <Icon size={20} aria-hidden="true" />
              <div>
                <h3>{title}</h3>
                <p>{description}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
