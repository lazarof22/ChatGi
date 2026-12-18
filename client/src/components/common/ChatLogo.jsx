import { useId } from 'react';

/** Logotipo de ChatGi: burbuja con tres puntos. */
export default function ChatLogo({ size = 44, white = false, style }) {
  const uid = useId().replace(/:/g, '');
  const gradId = `cg-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" style={style} aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          {white ? (
            <>
              <stop stopColor="#ffffff" />
              <stop offset="1" stopColor="#d8f4ef" />
            </>
          ) : (
            <>
              <stop stopColor="#8cebdd" />
              <stop offset="0.5" stopColor="#39baae" />
              <stop offset="1" stopColor="#1a8d8c" />
            </>
          )}
        </linearGradient>
      </defs>
      <path
        d="M17 7h30c6.6 0 12 5.4 12 12v18c0 6.6-5.4 12-12 12H31L15 62V49.1C9.1 47 5 41.4 5 35V19C5 12.4 10.4 7 17 7Z"
        fill={`url(#${gradId})`}
      />
      <circle cx="21" cy="28" r="3.7" fill={white ? '#1f8a8a' : '#ffffff'} />
      <circle cx="32" cy="28" r="3.7" fill={white ? '#1f8a8a' : '#ffffff'} />
      <circle cx="43" cy="28" r="3.7" fill={white ? '#1f8a8a' : '#ffffff'} />
    </svg>
  );
}
