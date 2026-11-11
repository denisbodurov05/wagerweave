const tunnelX = 720;
const tunnelY = 520;

export function MinesScenery() {
  return (
    <div className="mines-cave" aria-hidden="true">
      <svg className="mines-cave-rock" viewBox="0 0 1440 900" preserveAspectRatio="none">
        <path d="M0 0h1440v900H0Z" fill="#172128" />
        <path
          d="m0 0 286 0 140 92 153 34 141 116 142-116 153-34L1154 0h286v383l-159-88-156 24-142-68-120 83H577l-120-83-142 68-156-24L0 383Z"
          fill="#283139"
        />
        <path
          d="m0 0 187 112 107 187-72 171 84 194L0 816Zm1440 0-187 112-107 187 72 171-84 194 306 152Z"
          fill="#202c33"
        />
        <path d="m0 350 132 72 90-31-64 195 94 89L0 810Z" fill="#2a353b" />
        <path d="m1440 350-132 72-90-31 64 195-94 89 252 135Z" fill="#263138" />
        <path d="m466 707 33-305 86-101 135-47 135 47 86 101 33 305Z" fill="#111b22" />
        <path d="m577 707 25-242 57-66 61-22 61 22 57 66 25 242Z" fill="#0c151d" />
        <path d="m0 796 291-99 187 34 242-89 242 89 187-34 291 99v104H0Z" fill="#1e292e" />
        <path d="m0 867 238-48 201 29 281-158 281 158 201-29 238 48v33H0Z" fill="#172127" />
        <g fill="#354044" opacity="0.5">
          <path d="m111 724 39-28 56 12 14 27Z" />
          <path d="m1220 735 14-27 56-12 39 28Z" />
          <path d="m275 861 31-18 45 7 12 19Z" />
          <path d="m1035 872 24-20 47 7 15 18Z" />
        </g>
      </svg>
      <svg className="mines-cave-timbers" viewBox="0 0 1440 900" preserveAspectRatio="none">
        <g transform="translate(720 900) scale(.55 .6) translate(-720 -900)">
          <g fill="#494135" opacity="0.65">
            {[0.09, 0.14, 0.21, 0.31, 0.44, 0.6, 0.78, 0.98].map((depth) => {
              const front = depth + 0.035 * depth * depth;
              return (
                <path
                  key={depth}
                  d={`M${tunnelX - 440 * depth} ${tunnelY + 380 * depth}H${tunnelX + 440 * depth}L${tunnelX + 440 * front} ${tunnelY + 380 * front}H${tunnelX - 440 * front}Z`}
                />
              );
            })}
          </g>
          <g fill="#555e5a" opacity="0.65">
            <path d={`M${tunnelX} ${tunnelY} 311.2 945.6H322.4Z`} />
            <path d={`M${tunnelX} ${tunnelY} 1117.6 945.6h11.2Z`} />
          </g>
          <g fill="#899084" opacity="0.4">
            <path d={`M${tunnelX} ${tunnelY} 315 945.6h3Z`} />
            <path d={`M${tunnelX} ${tunnelY} 1122 945.6h3Z`} />
          </g>
        </g>
        <g fill="#403a32" opacity="0.7">
          <path d="m102 78 28 22 271.4 193.2-15.12-11.88Z" />
          <path d="m1338 78-28 22-271.4 193.2 15.12-11.88Z" />
        </g>
        {[0.54, 0.76, 1].map((depth) => (
          <g
            key={depth}
            transform={`translate(${tunnelX * (1 - depth)} ${tunnelY * (1 - depth)}) scale(${depth})`}
            opacity={depth === 1 ? 0.85 : depth - 0.19}
          >
            <path d="m102 254 26 26 174-174h-52Zm1236 0-26 26-174-174h52Z" fill="#51473a" />
            <path d="M64 104h64v796H64Zm1248 0h64v796h-64Z" fill="#423c35" />
            <path d="M114 108h14v792h-14Zm1198 0h14v792h-14Z" fill="#60503e" />
            <path d="M36 35h1368l-11 72H47Z" fill="#55493c" />
            <path d="M36 35h1368l-6 14H41Z" fill="#6c5944" />
            <path
              d="m137 250 138-138m1028 138-138-138M66 74h1308"
              fill="none"
              stroke="#7b6347"
              strokeWidth="3"
              opacity="0.45"
            />
            <path
              d="m83 310 6 171-5 128m1273-299-6 171 5 128"
              fill="none"
              stroke="#272a29"
              strokeWidth="4"
              opacity="0.5"
            />
            <path d="M82 81h26v66H82Zm1250 0h26v66h-26Z" fill="#30312c" />
            <g fill="#242a2a">
              <circle cx="95" cy="92" r="4" />
              <circle cx="95" cy="132" r="4" />
              <circle cx="1345" cy="92" r="4" />
              <circle cx="1345" cy="132" r="4" />
              <circle cx="119" cy="252" r="4" />
              <circle cx="1321" cy="252" r="4" />
              <circle cx="265" cy="95" r="4" />
              <circle cx="1175" cy="95" r="4" />
            </g>
          </g>
        ))}
      </svg>
      {['left', 'right'].map((side) => (
        <div key={side} className={`mines-cave-lantern mines-cave-lantern-${side}`}>
          <span className="mines-cave-lantern-glow" />
          <svg viewBox="0 0 64 112">
            <circle cx="32" cy="2" r="3" fill="#34332b" />
            <path d="M32 0v27" stroke="#877153" strokeWidth="3" />
            <path d="M24 42v-8a8 8 0 0 1 16 0v8" fill="none" stroke="#a3895c" strokeWidth="3" />
            <path d="m17 44 5-8h20l5 8-4 7H21Z" fill="#65543d" />
            <path d="M18 51h28l4 43H14Z" fill="#e7af55" />
            <path d="M25 53h14l4 37H21Z" fill="#ffdd8c" />
            <path d="M32 88c-16-5-5-18-2-26 1 9 13 14 5 23Z" fill="#fff0b1" />
            <path d="m19 50-5 44m31-44 5 44M32 51v43" stroke="#806343" strokeWidth="3" />
            <path d="M12 94h40l-5 9H17Z" fill="#69543b" />
            <path d="M19 105h26" stroke="#322f2b" strokeWidth="3" strokeLinecap="round" />
          </svg>
        </div>
      ))}
    </div>
  );
}
