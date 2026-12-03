import { useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react';
import type { Ball, Board, DropResponse } from '@wagerweave/contracts/plinko';

const center = 320;
const top = 90;
const bottom = 499;
const bucketTop = 536;
const spawn = { x: center, y: 23 };
const gravity = 0.007; // SVG units per millisecond squared.
const maxFrameStep = 1000 / 30;

type Point = { x: number; y: number };
type Arc = {
  from: Point;
  start: number;
  end: number;
  vx: number;
  vy: number;
  acceleration: number;
};

const columnSpacing = (rows: number) => 570 / (rows + 1);
const rowSpacing = (rows: number) => (bottom - top) / Math.max(1, rows - 1);

function position(row: number, column: number, rows: number): Point {
  return {
    x: center + (column - row / 2) * columnSpacing(rows),
    y: top + row * rowSpacing(rows),
  };
}

function trajectory(
  outcome: Pick<Ball, 'rightSteps'>,
  rows: number,
  ballRadius: number,
  pegRadius: number,
) {
  const contactRadius = ballRadius + pegRadius + 0.7; // Include the peg outline.
  const contactX = contactRadius * 0.29;
  const contactY = Math.sqrt(contactRadius ** 2 - contactX ** 2);
  let right = 0;
  // Aim at the side of each peg that deflects the ball along the server's path.
  const contacts = outcome.rightSteps.map((step, row) => {
    const peg = position(row, right, rows);
    right += Number(step);
    return { x: peg.x + (step ? contactX : -contactX), y: peg.y - contactY };
  });
  contacts.push({ x: position(rows, right, rows).x, y: bucketTop + ballRadius });

  let from = spawn;
  let start = 0;
  return contacts.map((to, index): Arc => {
    const launch = index === 0;
    const turn = index > 1 && outcome.rightSteps[index - 1] !== outcome.rightSteps[index - 2];
    const rise = Math.min(turn ? 4.1 : 3.2, rowSpacing(rows) * 0.11);
    // Release already moving, then ease the acceleration into the longer first gap.
    const vy = launch ? 0.16 : -Math.sqrt(2 * gravity * rise);
    const acceleration = launch ? gravity * 0.55 : gravity;
    const duration = (Math.sqrt(vy ** 2 + 2 * acceleration * (to.y - from.y)) - vy) / acceleration;
    const arc = {
      from,
      start,
      end: start + duration,
      vx: (to.x - from.x) / duration,
      vy,
      acceleration,
    };
    from = to;
    start = arc.end;
    return arc;
  });
}

function pose(arcs: Arc[], elapsed: number): Point {
  const { from, start, end, vx, vy, acceleration } =
    arcs.find((arc) => elapsed < arc.end) ?? arcs[arcs.length - 1];
  const time = Math.max(0, Math.min(elapsed, end) - start);
  return {
    x: from.x + vx * time,
    y: from.y + vy * time + (acceleration * time ** 2) / 2,
  };
}

function move(node: SVGElement, point: Point) {
  node.setAttribute('transform', `translate(${point.x},${point.y})`);
}

export function PlinkoBoard({
  board,
  outcome,
  landed,
  speed,
  onBallsLand,
  onLand,
}: {
  board: Pick<Board, 'rows' | 'multipliersHundredths'>;
  outcome?: DropResponse;
  landed: Record<number, number>;
  speed: number;
  onBallsLand: (buckets: number[]) => void;
  onLand: () => void;
}) {
  const ballLayer = useRef<SVGGElement>(null);
  const balls = outcome ? (outcome.balls.length ? outcome.balls : [outcome]) : [];
  const pace = useRef(speed);
  const spacing = columnSpacing(board.rows);
  const size = Math.min(1, (spacing - 8) / 36);
  const ballRadius = 8 * size;
  const pegRadius = 4 * size;

  useEffect(() => {
    pace.current = speed;
  }, [speed]);

  useLayoutEffect(() => {
    if (!outcome || !ballLayer.current) return;
    const paths = outcome.balls.length ? outcome.balls : [outcome];
    const elements = Array.from(ballLayer.current.children);
    const flights = paths.map((path, index) => {
      const arcs = trajectory(path, board.rows, ballRadius, pegRadius);
      return {
        arcs,
        start: index * 60,
        duration: arcs[arcs.length - 1].end,
        element: elements[index],
        sprites: Array.from(elements[index].children) as SVGElement[],
        bucket: path.bucket,
        started: false,
        landed: false,
      };
    });
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame: number;
    let previous = performance.now();
    let elapsed = 0;
    function draw(now: number) {
      // Resume from the visible pose after a stalled frame instead of skipping ahead.
      const delta = Math.min(maxFrameStep, Math.max(0, now - previous));
      previous = now;
      elapsed += delta * pace.current;
      const hits: number[] = [];
      for (const flight of flights) {
        const time = elapsed - flight.start;
        if (flight.landed || (!reducedMotion && time < 0)) continue;
        if (reducedMotion || time >= flight.duration) {
          flight.landed = true;
          flight.element.setAttribute('visibility', 'hidden');
          hits.push(flight.bucket);
          continue;
        }
        if (!flight.started) {
          flight.started = true;
          flight.element.setAttribute('visibility', 'visible');
        }
        flight.sprites.forEach((sprite, index) =>
          move(sprite, pose(flight.arcs, time - (flight.sprites.length - 1 - index) * 16)),
        );
      }
      if (hits.length) onBallsLand(hits);
      if (flights.every((flight) => flight.landed)) onLand();
      else frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [board.rows, outcome, onLand, onBallsLand, ballRadius, pegRadius]);

  const bucketWidth = spacing - 4;
  const spawnTransform = `translate(${spawn.x},${spawn.y})`;
  return (
    <svg className="plinko-board" viewBox="0 0 640 594" role="img" aria-label="Plinko pegboard">
      <defs>
        <radialGradient id="plinko-ball" cx="33%" cy="26%" r="72%">
          <stop offset="0%" stopColor="#fff1f4" />
          <stop offset="36%" stopColor="#ffa8be" />
          <stop offset="100%" stopColor="#f0688f" />
        </radialGradient>
        <radialGradient id="plinko-bucket-shade" cx="24%" cy="0%" r="106%">
          <stop offset="0%" stopColor="#ffe0ca" stopOpacity="0.52" />
          <stop offset="40%" stopColor="#ffc4ae" stopOpacity="0.16" />
          <stop offset="66%" stopColor="#59234b" stopOpacity="0.05" />
          <stop offset="100%" stopColor="#250f43" stopOpacity="0.54" />
        </radialGradient>
        <linearGradient id="plinko-bucket-rim" x1="0%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stopColor="#ffe0cb" stopOpacity="0.5" />
          <stop offset="56%" stopColor="#f0b8d3" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#c796dc" stopOpacity="0.27" />
        </linearGradient>
        <linearGradient id="plinko-bucket-beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="white" stopOpacity="0" />
          <stop offset="100%" stopColor="white" stopOpacity="0.75" />
        </linearGradient>
        <mask id="plinko-bucket-fade" maskContentUnits="objectBoundingBox">
          <rect width="1" height="1" fill="url(#plinko-bucket-beam)" />
        </mask>
      </defs>
      <g className="plinko-launcher">
        <rect x="290" y="4" width="60" height="7" rx="3.5" />
        {[21, 33, 45].map((y) => (
          <path key={y} d={`m300 ${y} 5 5 5-5m5 0 5 5 5-5m5 0 5 5 5-5`} />
        ))}
      </g>
      {Array.from({ length: board.rows }, (_, row) =>
        Array.from({ length: row + 1 }, (_, column) => {
          const peg = position(row, column, board.rows);
          return (
            <circle
              key={`${row}:${column}`}
              className="plinko-peg"
              cx={peg.x}
              cy={peg.y}
              r={pegRadius}
            />
          );
        }),
      )}
      {board.multipliersHundredths.map((multiplier, bucket) => {
        const label = `${multiplier / 100}×`;
        const fontSize = Math.min(12, (bucketWidth - 6) / (label.length * 0.7));
        return (
          <g
            key={bucket}
            className="plinko-bucket"
            data-bucket={bucket}
            data-won={!!landed[bucket]}
            transform={`translate(${position(board.rows, bucket, board.rows).x},${bucketTop})`}
            style={
              {
                '--bucket-hue': 140 * (1 - Math.abs(2 * bucket - board.rows) / board.rows) ** 1.4,
              } as CSSProperties
            }
          >
            {landed[bucket] > 0 && (
              <rect
                key={`beam-${landed[bucket]}`}
                className="plinko-bucket-beam"
                mask="url(#plinko-bucket-fade)"
                x={-bucketWidth / 2}
                y="-76"
                width={bucketWidth}
                height="80"
              />
            )}
            <g key={landed[bucket] ?? 0} className="plinko-bucket-tile">
              <rect
                className="plinko-bucket-base"
                x={-bucketWidth / 2}
                y="4"
                width={bucketWidth}
                height="32"
                rx="6"
              />
              <rect
                className="plinko-bucket-face"
                x={-bucketWidth / 2}
                width={bucketWidth}
                height="31"
                rx="6"
              />
              <rect
                x={-bucketWidth / 2}
                width={bucketWidth}
                height="31"
                rx="6"
                fill="url(#plinko-bucket-shade)"
                stroke="url(#plinko-bucket-rim)"
                strokeWidth="0.9"
              />
            </g>
            <text y="16" dominantBaseline="central" textAnchor="middle" fontSize={fontSize}>
              {label}
            </text>
          </g>
        );
      })}
      <g ref={ballLayer}>
        {balls.map((_, index) => (
          <g key={index} visibility="hidden">
            <circle
              className="plinko-trail plinko-trail-faint"
              r={ballRadius * 0.5}
              transform={spawnTransform}
            />
            <circle className="plinko-trail" r={ballRadius * 0.75} transform={spawnTransform} />
            <g className="plinko-ball" transform={spawnTransform}>
              <circle r={ballRadius} fill="url(#plinko-ball)" />
            </g>
          </g>
        ))}
      </g>
    </svg>
  );
}
