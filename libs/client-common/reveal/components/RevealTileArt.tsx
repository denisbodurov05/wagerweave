const smokePuffs = [
  { angle: 6, size: 1.1 },
  { angle: 61, size: 0.78 },
  { angle: 116, size: 0.99 },
  { angle: 177, size: 0.83 },
  { angle: 236, size: 1.08 },
  { angle: 298, size: 0.88 },
];

function Mine({ burning = false }: { burning?: boolean }) {
  return (
    <svg
      className={burning ? 'mines-tile-art mines-tile-bomb' : 'mines-tile-art'}
      viewBox="0 0 64 64"
      aria-hidden="true"
    >
      <path d="M36 24c0-9 5-12 12-12" fill="none" stroke="#e7a76d" strokeWidth="3" />
      <path d="M30 15h11l2 12H28z" fill="#9d5250" />
      <circle cx="30" cy="38" r="20" fill="#351f2a" stroke="#b05d54" strokeWidth="2" />
      <path d="M13 41a18 18 0 0 1 30-17 18 18 0 0 1-30 17Z" fill="#62404a" />
      <ellipse cx="22" cy="31" rx="6" ry="3" fill="#bc7a76" transform="rotate(-37 22 31)" />
      {burning ? (
        <>
          <g className="mines-fuse-flame">
            <path d="M46 17c-5-5 1-9 2-14 1 4 3 5 4 7 2-1 3-3 4-5 2 6-3 13-8 13Z" fill="#ff8b43" />
            <path d="M47 16c-1-2 1-4 2-7 0 3 4 3 2 6-1 2-3 3-4 1Z" fill="#fff1ad" />
          </g>
          <path
            className="mines-fuse-sparks"
            d="m43 5-4-3m14 1 2-4m4 11 5-2m-7 9 4 1"
            fill="none"
            stroke="#ffc16d"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </>
      ) : (
        <path d="m50 4 2 6 7 1-6 3-1 6-3-5-6-1 5-3Z" fill="#ffbe76" />
      )}
    </svg>
  );
}

export function GemSparkleShapes() {
  return (
    <>
      <path d="M16 5l2 6 6 2-6 2-2 6-2-6-6-2 6-2ZM53 12l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" />
      <path d="m33 3 2 4-2 4-2-4ZM7 35l3 4-3 4-3-4ZM56 40l3 4-3 4-3-4ZM20 52l3 5-3 4-3-4ZM43 51l2 4-2 4-2-4Z" />
    </>
  );
}

export function RevealTileArt({
  mine,
  hit,
  animate,
}: {
  mine: boolean;
  hit: boolean;
  animate: boolean;
}) {
  return (
    <>
      {hit ? (
        <svg className="mines-tile-art mines-tile-skull" viewBox="0 0 64 64" aria-hidden="true">
          <path
            d="M32 7a23 23 0 0 0-15 40v8l7 3h16l7-3v-8A23 23 0 0 0 32 7Z"
            fill="#fff2dc"
            stroke="#a24f4b"
            strokeWidth="1.5"
          />
          <path d="M17 47c8 4 22 4 30 0v8l-7 3H24l-7-3Z" fill="#e4b99e" />
          <ellipse cx="22" cy="34" rx="6" ry="7" fill="#56313a" transform="rotate(-17 22 34)" />
          <ellipse cx="42" cy="34" rx="6" ry="7" fill="#56313a" transform="rotate(17 42 34)" />
          <path
            d="m32 39 4 6h-8Zm-7 12v6m7-6v7m7-7v6"
            fill="#56313a"
            stroke="#56313a"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      ) : mine ? (
        <Mine />
      ) : (
        <svg className="mines-tile-art" viewBox="0 0 64 64" aria-hidden="true">
          <path d="M5 24 17 13h30l12 11-27 31Z" fill="#54e7cd" />
          <path d="m5 24 16 1 11 30Z" fill="#2cae9c" />
          <path d="m21 25 11 30 11-30Z" fill="#7ff5d9" />
          <path d="M43 25 59 24 32 55Z" fill="#238e86" />
          <path d="m5 24 12-11 4 12 11-12 11 12 4-12 12 11-16 1H21Z" fill="#c1ffec" />
          <path d="m5 24 12-11h30l12 11-27 31Z" fill="none" stroke="#9bffe7" strokeWidth="1.4" />
        </svg>
      )}
      {hit && animate && (
        <>
          <Mine burning />
          <svg className="mines-tile-smoke" viewBox="0 0 64 64" aria-hidden="true">
            {smokePuffs.map(({ angle, size }) => (
              <g key={angle} transform={`rotate(${angle} 32 32)`}>
                <g className="mines-smoke-puff">
                  <g transform={`translate(32 32) scale(${size}) translate(-32 -32)`}>
                    <path
                      d="M24 39a6 6 0 0 1-1-10 7 7 0 0 1 13-4 6 6 0 0 1 6 8 5 5 0 0 1-6 7 8 8 0 0 1-12-1Z"
                      fill="#847784"
                    />
                    <path
                      d="M25 34c-2-3 1-6 4-5 1-5 8-5 9 0 4 2 1 7-2 6-2 4-8 3-9 0Z"
                      fill="#b3a3a9"
                    />
                    <path
                      d="M29 31c1-2 4-3 6-1"
                      fill="none"
                      stroke="#d7c6c7"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                  </g>
                </g>
              </g>
            ))}
          </svg>
        </>
      )}
      {animate && (
        <svg className="mines-tile-sparks" viewBox="0 0 64 64" aria-hidden="true">
          {mine ? (
            <>
              <path d="m13 8 8 6 1 8-8-6ZM33 2l4 8-4 6-2-8ZM57 12l-3 9-9 2 7-7ZM64 33l-9 5-7-3 9-4ZM49 58l-8-4-1-9 7 7ZM24 63l-2-8 6-8v9ZM4 50l6-8 8-1-5 6ZM0 26l10-1 6 5-8 1Z" />
              <path
                d="m10 4 4 2-2 5-4-3ZM47 4l4 1-2 5-4-1ZM60 48l3 4-4 3-4-3ZM5 58l5-2 1 4-4 2Z"
                fill="#ff805c"
              />
            </>
          ) : (
            <GemSparkleShapes />
          )}
        </svg>
      )}
    </>
  );
}
