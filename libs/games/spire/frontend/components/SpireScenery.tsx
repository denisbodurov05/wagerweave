export function SpireSky() {
  return (
    <div className="spire-sky" aria-hidden="true">
      <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
        <g fill="#dbd5ff" opacity="0.55">
          <circle cx="107" cy="66" r="1.5" />
          <circle cx="283" cy="154" r="1" />
          <circle cx="447" cy="81" r="1.5" />
          <circle cx="650" cy="213" r="1" />
          <circle cx="787" cy="52" r="1" />
          <circle cx="950" cy="108" r="1.5" />
          <circle cx="1245" cy="235" r="1" />
          <circle cx="1360" cy="81" r="1.5" />
          <circle cx="88" cy="292" r="1" />
          <circle cx="382" cy="336" r="1" />
          <circle cx="1335" cy="403" r="1" />
          <circle cx="710" cy="121" r="1" />
        </g>
        <path
          d="M0 680 120 574 190 629 318 478 438 620 570 536 729 668 895 555 1040 622 1225 498 1440 643v257H0Z"
          fill="#17182e"
        />
        <path
          d="m0 770 180-103 166 87 188-92 178 105 201-81 164 74 191-107 172 111v136H0Z"
          fill="#101423"
        />
        <path
          d="M0 865c205-81 275-17 452-34s257-43 438-6 369-33 550-5v80H0Z"
          fill="#1d2038"
          opacity="0.55"
        />
      </svg>
    </div>
  );
}

export function SpireMoon() {
  return (
    <div className="spire-moon" aria-hidden="true">
      <span />
      <span />
      <span />
    </div>
  );
}

export function SpireCrown() {
  return (
    <svg className="spire-crown" width="420" height="40" viewBox="0 0 420 40" aria-hidden="true">
      <path d="M4 22h412v16H4Z" fill="#393c51" stroke="#71677f" strokeWidth="1.5" />
      {[4, 59, 114, 169, 224, 279, 334, 389].map((left) => (
        <g key={left}>
          <path d={`M${left} 25V4h27v21`} fill="#42445b" stroke="#8a7c98" strokeWidth="1.5" />
          <path d={`M${left + 4} 8h19`} stroke="#c0b0cf" opacity="0.45" />
        </g>
      ))}
      <path d="M4 36h412" stroke="#a491b5" strokeWidth="2" />
    </svg>
  );
}
