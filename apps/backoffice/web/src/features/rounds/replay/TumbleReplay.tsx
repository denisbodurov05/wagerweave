import type { SpinResponse } from '@wagerweave/contracts';
import { Empty } from '../../../components/Feedback';
import { Timeline } from './Timeline';

export function TumbleReplay({ playback }: { playback: SpinResponse }) {
  const frames = [
    ...playback.baseTimeline.map((tick) => ({ name: 'Base spin', tick })),
    ...(playback.bonus?.rounds ?? []).flatMap((round, index) =>
      round.timeline.map((tick) => ({ name: `Free spin ${index + 1}`, tick })),
    ),
  ];
  if (!frames.length) return <Empty>No grid frames are recorded.</Empty>;

  return (
    <Timeline label="Tumble frame" last={frames.length - 1} delay={420}>
      {(step) => {
        const { name, tick } = frames[step];
        return (
          <div className="tumble-trace">
            <div className="replay-caption">
              <strong>{name}</strong>
              <span>
                Frame win {tick.frameWin.toLocaleString('en-US', { maximumFractionDigits: 2 })}
              </span>
            </div>
            <div className="trace-grid" aria-label="Recorded symbols">
              {tick.grid?.columns.map((column, col) => (
                <div key={col}>
                  {column.symbols.map((symbol, row) => (
                    <span
                      key={row}
                      className="trace-symbol"
                      data-matched={tick.explosions.some(
                        (cell) => cell.col === col && cell.row === row,
                      )}
                      aria-label={`Column ${col + 1}, row ${row + 1}, symbol ${symbol}`}
                    >
                      {symbol}
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        );
      }}
    </Timeline>
  );
}
