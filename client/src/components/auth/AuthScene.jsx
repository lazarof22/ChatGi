/** Ilustración vectorial de la escena de oficina (escritorio, laptop, taza y planta) del diseño aprobado. */
export default function AuthScene({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 620 380" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="as-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0b3943" />
          <stop offset="0.55" stopColor="#082c36" />
          <stop offset="1" stopColor="#041c24" />
        </linearGradient>
        <linearGradient id="as-glass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1c6070" stopOpacity="0.55" />
          <stop offset="0.5" stopColor="#0d3e4b" stopOpacity="0.5" />
          <stop offset="1" stopColor="#061f29" stopOpacity="0.85" />
        </linearGradient>
        <linearGradient id="as-desk" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1d6570" />
          <stop offset="0.18" stopColor="#0f4854" />
          <stop offset="1" stopColor="#031923" />
        </linearGradient>
        <linearGradient id="as-screen" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0f4f5d" />
          <stop offset="0.55" stopColor="#093643" />
          <stop offset="1" stopColor="#052530" />
        </linearGradient>
        <linearGradient id="as-lid" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2a6c7b" />
          <stop offset="0.45" stopColor="#123e4b" />
          <stop offset="1" stopColor="#081f29" />
        </linearGradient>
        <linearGradient id="as-base" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#1f5562" />
          <stop offset="0.5" stopColor="#0e3440" />
          <stop offset="1" stopColor="#08232d" />
        </linearGradient>
        <linearGradient id="as-mug" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#e7f7f5" />
          <stop offset="0.5" stopColor="#b9dedd" />
          <stop offset="1" stopColor="#6fa7ab" />
        </linearGradient>
        <linearGradient id="as-pot" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#e6f6f4" />
          <stop offset="0.55" stopColor="#a7cfd0" />
          <stop offset="1" stopColor="#5f959a" />
        </linearGradient>
        <linearGradient id="as-leaf" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#67c7a7" />
          <stop offset="1" stopColor="#1c7a70" />
        </linearGradient>
        <linearGradient id="as-leaf-dark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2f9787" />
          <stop offset="1" stopColor="#0d4c4e" />
        </linearGradient>
        <radialGradient id="as-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#59e0d0" stopOpacity="0.75" />
          <stop offset="0.45" stopColor="#2cb1a7" stopOpacity="0.28" />
          <stop offset="1" stopColor="#2cb1a7" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="as-bubble" cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#9af2e5" />
          <stop offset="0.55" stopColor="#38bcb0" />
          <stop offset="1" stopColor="#188a89" />
        </radialGradient>
        <filter id="as-blur" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
        <filter id="as-soft" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="3" />
        </filter>
        <filter id="as-shadow" x="-30%" y="-30%" width="160%" height="170%">
          <feDropShadow dx="0" dy="10" stdDeviation="9" floodColor="#001016" floodOpacity="0.6" />
        </filter>
      </defs>

      {/* Fondo: ventanales de oficina */}
      <rect width="620" height="380" fill="url(#as-bg)" />
      <g opacity="0.95">
        <rect x="18" y="0" width="180" height="272" fill="url(#as-glass)" />
        <rect x="208" y="0" width="164" height="272" fill="url(#as-glass)" opacity="0.88" />
        <rect x="382" y="0" width="218" height="272" fill="url(#as-glass)" />
        {/* reflejos de luces del edificio */}
        <g opacity="0.35" filter="url(#as-soft)">
          <rect x="38" y="150" width="7" height="68" fill="#7fe6dd" />
          <rect x="54" y="120" width="4" height="98" fill="#4fb9c4" />
          <rect x="140" y="138" width="10" height="80" fill="#69d5d0" />
          <rect x="252" y="164" width="6" height="58" fill="#58c6cb" />
          <rect x="310" y="128" width="5" height="92" fill="#3aa6b7" />
          <rect x="470" y="150" width="8" height="70" fill="#4fc2c6" />
        </g>
        {/* marcos verticales */}
        {[18, 200, 374, 594].map((x) => (
          <rect key={x} x={x} y="0" width="7" height="276" fill="#051f28" opacity="0.9" />
        ))}
        <rect x="0" y="96" width="620" height="6" fill="#05212b" opacity="0.7" />
        <rect x="0" y="262" width="620" height="12" fill="#051c25" opacity="0.85" />
      </g>
      {/* Haces de luz diagonales */}
      <g opacity="0.35" filter="url(#as-blur)">
        <polygon points="220,-20 300,-20 160,300 80,300" fill="#4ad4cd" opacity="0.25" />
        <polygon points="420,-20 470,-20 360,280 300,280" fill="#3fc4c6" opacity="0.18" />
      </g>

      {/* Escritorio */}
      <polygon points="0,282 620,260 620,380 0,380" fill="url(#as-desk)" />
      <polygon points="0,282 620,260 620,270 0,294" fill="#4fb2b7" opacity="0.28" />
      <ellipse cx="300" cy="330" rx="290" ry="46" fill="#03141c" opacity="0.55" filter="url(#as-blur)" />

      {/* Planta */}
      <g>
        <ellipse cx="505" cy="282" rx="56" ry="12" fill="#02131b" opacity="0.6" filter="url(#as-soft)" />
        <g stroke="#1f6f66" strokeWidth="3" fill="none" strokeLinecap="round">
          <path d="M505 248 C 500 205 490 172 468 140" />
          <path d="M505 246 C 508 200 520 166 548 132" />
          <path d="M506 246 C 505 200 502 160 500 118" />
          <path d="M508 248 C 520 214 545 190 572 180" />
        </g>
        <path d="M468 142 C 430 132 420 96 430 74 C 462 84 482 112 468 142 Z" fill="url(#as-leaf-dark)" />
        <path d="M500 120 C 482 92 490 56 514 38 C 532 64 528 98 500 120 Z" fill="url(#as-leaf)" />
        <path d="M548 134 C 548 98 574 74 600 70 C 602 102 584 124 548 134 Z" fill="url(#as-leaf)" />
        <path d="M556 182 C 572 156 602 152 616 162 C 606 186 584 196 556 182 Z" fill="url(#as-leaf-dark)" />
        <path d="M486 196 C 456 186 440 162 444 142 C 472 148 490 168 486 196 Z" fill="url(#as-leaf)" />
        <path d="M518 174 C 534 146 560 136 578 142 C 566 166 546 178 518 174 Z" fill="url(#as-leaf-dark)" opacity="0.9" />
        {/* Maceta */}
        <path d="M464 232 H548 L536 296 C 534 306 476 306 474 296 Z" fill="url(#as-pot)" />
        <ellipse cx="506" cy="232" rx="43" ry="10" fill="#d9f0ee" />
        <ellipse cx="506" cy="233" rx="34" ry="6.5" fill="#3d5a5b" opacity="0.7" />
      </g>

      {/* Laptop */}
      <g filter="url(#as-shadow)">
        {/* tapa */}
        <polygon points="76,142 300,112 338,250 116,288" fill="url(#as-lid)" />
        <polygon points="86,150 290,123 324,242 125,274" fill="url(#as-screen)" />
        {/* reflejo pantalla */}
        <polygon points="90,150 170,140 236,262 127,274" fill="#5bd8d0" opacity="0.07" />
        <polygon points="228,131 290,123 304,170 246,180" fill="#8feeea" opacity="0.07" />
        {/* logo chat en pantalla */}
        <g transform="translate(186 190) rotate(-8)">
          <ellipse cx="18" cy="18" rx="56" ry="44" fill="#39d5cb" opacity="0.28" filter="url(#as-blur)" />
          <path d="M2 2 H40 C46 2 50 6 50 12 V26 C50 32 46 36 40 36 H22 L8 46 V37 C3 35 0 31 0 26 V12 C0 6 4 2 10 2 Z" transform="translate(-8 -4) scale(0.86)" fill="url(#as-bubble)" />
          <circle cx="11" cy="14" r="2.7" fill="#fff" />
          <circle cx="20" cy="14" r="2.7" fill="#fff" />
          <circle cx="29" cy="14" r="2.7" fill="#fff" />
        </g>
        {/* base / teclado */}
        <polygon points="114,284 340,248 398,266 164,318" fill="url(#as-base)" />
        <polygon points="116,284 340,249 352,252 130,290" fill="#63c9c9" opacity="0.35" />
        <polygon points="146,292 336,258 364,266 178,304" fill="#061e27" opacity="0.65" />
        {/* reflejo de la base en el escritorio */}
        <polygon points="164,318 398,266 422,300 190,355" fill="#2c8f96" opacity="0.13" filter="url(#as-blur)" />
      </g>

      {/* Taza con logo */}
      <g filter="url(#as-shadow)">
        <ellipse cx="424" cy="318" rx="42" ry="9" fill="#03151d" opacity="0.65" filter="url(#as-soft)" />
        <path d="M449 260 C 482 254 488 300 452 298" fill="none" stroke="#b6d9d8" strokeWidth="8" strokeLinecap="round" />
        <path d="M394 254 H452 L446 306 C 444 318 402 318 400 306 Z" fill="url(#as-mug)" />
        <ellipse cx="423" cy="254" rx="29" ry="7.5" fill="#f1fbfa" />
        <ellipse cx="423" cy="255" rx="22" ry="4.8" fill="#3f6063" opacity="0.55" />
        {/* mini logo */}
        <g transform="translate(410 270)" fill="#1d858a">
          <path d="M2 0 H20 C24 0 27 3 27 7 V15 C27 19 24 22 20 22 H12 L5 27 V22.4 C1.8 21.4 0 18.7 0 15 V7 C0 3 1 0 2 0 Z" opacity="0.9" />
          <circle cx="8" cy="11" r="1.9" fill="#fff" />
          <circle cx="13.5" cy="11" r="1.9" fill="#fff" />
          <circle cx="19" cy="11" r="1.9" fill="#fff" />
        </g>
        <path d="M398 264 L432 264 L429 300 L421 300 L423 270 Z" fill="#ffffff" opacity="0.18" />
      </g>

      {/* Destellos ambientales */}
      <circle cx="120" cy="84" r="78" fill="url(#as-glow)" opacity="0.5" />
      <circle cx="540" cy="220" r="62" fill="url(#as-glow)" opacity="0.38" />
      <g fill="#9cf0e7" opacity="0.5">
        <circle cx="356" cy="112" r="2" />
        <circle cx="378" cy="140" r="1.2" />
        <circle cx="70" cy="210" r="1.5" />
        <circle cx="588" cy="108" r="1.6" />
      </g>
    </svg>
  );
}
