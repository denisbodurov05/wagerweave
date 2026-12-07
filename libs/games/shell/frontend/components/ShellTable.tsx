import { Fragment, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { Ref } from 'react';
import { slotX, slots } from '../model/round';
import type { BoardFrame } from '../model/round';
import type { CupScene } from './scene';

export type ShellTableHandle = Pick<CupScene, 'draw'>;

function FlatTable({ frame }: { frame: BoardFrame }) {
  return (
    <div className="shell-flat-table" aria-hidden="true">
      {slots.map((slot) => {
        const { x, z, lift, tilt } = frame.cups[slot]!;
        const left = `${50 + slotX(slot) * 10}%`;
        return (
          <Fragment key={slot}>
            <div className="shell-flat-ring" data-mark={frame.marks[slot]} style={{ left }} />
            {frame.balls.includes(slot) && <div className="shell-flat-ball" style={{ left }} />}
            <div
              className="shell-flat-cup"
              data-moving={!!frame.trails && Math.abs(x - slotX(slot)) > 0.02}
              style={{
                left: `${50 + x * 10}%`,
                top: `${59 + z * 6}%`,
                transform: `translate(-50%, calc(-100% - ${lift * 54}%)) rotate(${tilt}rad)`,
                zIndex: Math.round(15 + z * 5 + lift * 2),
              }}
            />
          </Fragment>
        );
      })}
    </div>
  );
}

export function ShellTable({
  ref,
  opening,
  onReady,
}: {
  ref: Ref<ShellTableHandle>;
  opening: BoardFrame;
  onReady: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<CupScene | null>(null);
  const latestFrame = useRef(opening);
  const usingFallback = useRef(true);
  const [flatFrame, setFlatFrame] = useState<BoardFrame | undefined>(opening);

  useImperativeHandle(
    ref,
    () => ({
      draw(frame) {
        latestFrame.current = frame;
        scene.current?.draw(frame);
        if (usingFallback.current) setFlatFrame(frame);
      },
    }),
    [],
  );

  useEffect(() => {
    const surface = canvas.current;
    if (!surface) return;
    let active = true;

    function showFallback() {
      if (!active) return;
      scene.current?.dispose();
      scene.current = null;
      usingFallback.current = true;
      setFlatFrame(latestFrame.current);
      onReady();
    }

    surface.addEventListener('webglcontextlost', showFallback);
    void import('./scene')
      .then(({ createScene }) => {
        if (!active) return;
        scene.current = createScene(surface, latestFrame.current, () => {
          usingFallback.current = false;
          setFlatFrame(undefined);
          onReady();
        });
      })
      .catch(showFallback);

    return () => {
      active = false;
      surface.removeEventListener('webglcontextlost', showFallback);
      scene.current?.dispose();
      scene.current = null;
    };
  }, [onReady]);

  return (
    <div className="shell-table">
      <canvas className="shell-canvas" aria-hidden="true" ref={canvas} data-ready={!flatFrame} />
      {flatFrame && <FlatTable frame={flatFrame} />}
    </div>
  );
}
