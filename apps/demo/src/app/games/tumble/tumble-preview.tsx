'use client';

import { useState } from 'react';

const skins = [
  { key: 'tropical-treats', title: 'Tropical Treats' },
  { key: 'harvest-haven', title: 'Harvest Haven' },
  { key: 'frosted-feast', title: 'Frosted Feast' },
  { key: 'blossom-bounty', title: 'Blossom Bounty' },
] as const;

export function TumblePreview({ gameUrl }: { gameUrl: string }) {
  const [skin, setSkin] = useState<(typeof skins)[number]>();
  const url = new URL(gameUrl);
  if (skin) url.searchParams.set('skin', skin.key);
  return (
    <>
      <div className="skin-list" role="group" aria-label="Tumble themes">
        {skins.map((option) => (
          <button
            key={option.key}
            type="button"
            aria-pressed={option.key === skin?.key}
            onClick={() => setSkin(option)}
          >
            Play {option.title}
          </button>
        ))}
      </div>
      {skin && (
        <iframe
          src={url.href}
          title={`Tumble · ${skin.title} demo`}
          allow="autoplay; fullscreen"
          referrerPolicy="no-referrer"
        />
      )}
    </>
  );
}
