'use client';

import { Play } from 'lucide-react';
import { useCallback, useState } from 'react';
import type { Board, DropResponse } from '@wagerweave/contracts/plinko';
import { PlinkoBoard } from '@wagerweave/plinko-frontend/board';

export function PlinkoReplay({ replay, board }: { replay: DropResponse; board: Board }) {
  const [playing, setPlaying] = useState(false);
  const [landed, setLanded] = useState<Record<number, number>>({});
  const onBallsLand = useCallback((buckets: number[]) => {
    setLanded((previous) => {
      const next = { ...previous };
      for (const bucket of buckets) next[bucket] = (next[bucket] ?? 0) + 1;
      return next;
    });
  }, []);
  const onLand = useCallback(() => setPlaying(false), []);

  return (
    <div className="replay">
      <div className="plinko-trace">
        <PlinkoBoard
          board={board}
          outcome={playing ? replay : undefined}
          landed={landed}
          speed={1.65}
          onBallsLand={onBallsLand}
          onLand={onLand}
        />
      </div>
      <div className="timeline">
        <button
          type="button"
          className="button secondary"
          disabled={playing}
          onClick={() => {
            setLanded({});
            setPlaying(true);
          }}
        >
          <Play size={17} aria-hidden="true" />
          {playing ? 'Playing…' : 'Play replay'}
        </button>
        <span>
          {replay.balls.length || 1} {replay.balls.length > 1 ? 'balls' : 'ball'} · {board.rows}{' '}
          lines
        </span>
      </div>
    </div>
  );
}
