import { Shield } from 'lucide-react';
import { SmartImage } from './SmartImage.tsx';

export function TarajiCrest({ size = 48 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Logo Espérance Sportive de Tunis"
      className="shrink-0 drop-shadow-[0_2px_10px_rgba(255,215,0,0.28)]"
    >
      <path
        d="M32 3L56 12V31C56 45.5 45.5 56.8 32 61C18.5 56.8 8 45.5 8 31V12L32 3Z"
        fill="#000000"
        stroke="#FFD700"
        strokeWidth="2.8"
      />
      <clipPath id="taraji-shield-clip">
        <path d="M32 6.5L52.5 14.2V31C52.5 43.3 43.6 53.2 32 57.1C20.4 53.2 11.5 43.3 11.5 31V14.2L32 6.5Z" />
      </clipPath>
      <g clipPath="url(#taraji-shield-clip)">
        <rect x="10" y="6" width="9" height="54" fill="#FFD700" />
        <rect x="19" y="6" width="9" height="54" fill="#E30613" />
        <rect x="28" y="6" width="8" height="54" fill="#FFD700" />
        <rect x="36" y="6" width="9" height="54" fill="#E30613" />
        <rect x="45" y="6" width="9" height="54" fill="#FFD700" />
        <rect x="10" y="23" width="44" height="17" fill="#000000" fillOpacity="0.92" />
      </g>
      <path
        d="M32 10.5L33.7 15.2H38.6L34.6 18L36.1 22.6L32 19.7L27.9 22.6L29.4 18L25.4 15.2H30.3L32 10.5Z"
        fill="#FFD700"
      />
      <text
        x="32"
        y="35"
        textAnchor="middle"
        fill="#FFD700"
        fontSize="11.5"
        fontWeight="900"
        fontFamily="Barlow Condensed, sans-serif"
        letterSpacing="1.2"
      >
        EST
      </text>
      <text
        x="32"
        y="49"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="7"
        fontWeight="800"
        fontFamily="Barlow Condensed, sans-serif"
        letterSpacing="1"
      >
        1919
      </text>
    </svg>
  );
}

export function OpponentCrest({
  logoUrl,
  opponentName,
  size = 48,
}: {
  logoUrl?: string;
  opponentName: string;
  size?: number;
}) {
  if (!logoUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className="rounded-lg bg-neutral-900 border border-white/20 flex items-center justify-center shrink-0"
        aria-label={`Logo ${opponentName}`}
      >
        <Shield className="w-6 h-6 text-neutral-300" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div
      style={{ width: size, height: size }}
      className="rounded-lg bg-neutral-900 border border-white/15 overflow-hidden flex items-center justify-center shrink-0 p-1"
    >
      <SmartImage
        src={logoUrl}
        alt={`Logo ${opponentName}`}
        className="w-full h-full object-contain"
      />
    </div>
  );
}
