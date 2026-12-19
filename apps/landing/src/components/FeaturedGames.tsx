'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { demoHref, games } from '../data/games';
import { GameArt } from './GameArt';

export function FeaturedGames() {
  const [slide, setSlide] = useState(0);
  const game = games[slide]!;
  const title = game.id === 'tumble' ? 'Blossom Bounty' : game.name;

  function moveSlide(direction: number) {
    setSlide((current) => (current + direction + games.length) % games.length);
  }

  return (
    <section className="featured-games" aria-label="Featured games" aria-roledescription="carousel">
      <GameArt game={game.id} branded featured />
      <button
        className="feature-arrow feature-prev"
        type="button"
        aria-label="Previous featured game"
        onClick={() => moveSlide(-1)}
      >
        <ChevronLeft aria-hidden="true" />
      </button>
      <button
        className="feature-arrow feature-next"
        type="button"
        aria-label="Next featured game"
        onClick={() => moveSlide(1)}
      >
        <ChevronRight aria-hidden="true" />
      </button>
      <div className="featured-controls shell">
        <div className="featured-action">
          <p className="eyebrow" aria-live="polite">
            Featured game <span className="sr-only">{title}</span>
          </p>
          <Link
            className="button button-primary"
            href={demoHref(game)}
            aria-label={`Play ${title} demo`}
          >
            Play demo <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
        </div>
        <div className="featured-dots" role="group" aria-label="Choose a featured game">
          {games.map((entry, index) => (
            <button
              key={entry.id}
              type="button"
              aria-label={entry.id === 'tumble' ? 'Blossom Bounty' : entry.name}
              aria-pressed={slide === index}
              onClick={() => setSlide(index)}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
