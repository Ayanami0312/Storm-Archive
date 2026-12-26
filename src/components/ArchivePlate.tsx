import { useId } from 'react';
import type { CategoryId } from '../core/types';
import { CATEGORY_INFO } from '../core/types';

interface PlatePalette {
  bg: string;
  ink: string;
  accent: string;
  second: string;
}

const PLATE_PALETTES: Record<CategoryId, PlatePalette> = {
  mainline: { bg: '#241c16', ink: '#f0e2ca', accent: '#c8a46b', second: '#cc7652' },
  activity: { bg: '#3b2319', ink: '#f5e7ce', accent: '#e0a06a', second: '#c8a46b' },
  character: { bg: '#2a211d', ink: '#f0e2ca', accent: '#d7a56f', second: '#8f6b52' },
  anecdote: { bg: '#2f2a20', ink: '#f0e2ca', accent: '#c9b176', second: '#c07755' },
  other: { bg: '#c8a46b', ink: '#1f1917', accent: '#9c4c2f', second: '#f4e6cc' },
  trails: { bg: '#d2be9e', ink: '#1f1917', accent: '#b05636', second: '#8a6b4c' },
};

function sparkle(cx: number, cy: number, r: number): string {
  return `M${cx} ${cy - r} Q${cx} ${cy} ${cx + r} ${cy} Q${cx} ${cy} ${cx} ${cy + r} Q${cx} ${cy} ${cx - r} ${cy} Q${cx} ${cy} ${cx} ${cy - r}Z`;
}

function CornerMarks({ color, opacity = 0.7 }: { color: string; opacity?: number }) {
  return (
    <g stroke={color} strokeWidth="1.2" opacity={opacity} fill="none">
      <path d="M30 48V30h18M410 48V30h-18M30 512v18h18M410 512v18h-18" />
    </g>
  );
}

function MainlineMotif({ palette }: { palette: PlatePalette }) {
  const ticks = Array.from({ length: 12 }, (_, index) => {
    const angle = (index * Math.PI) / 6;
    const inner = index % 3 === 0 ? 80 : 87;
    const outer = 96;
    return (
      <line
        key={index}
        x1={220 + Math.sin(angle) * inner}
        y1={270 - Math.cos(angle) * inner}
        x2={220 + Math.sin(angle) * outer}
        y2={270 - Math.cos(angle) * outer}
        stroke={palette.ink}
        strokeOpacity={index % 3 === 0 ? 0.8 : 0.45}
      />
    );
  });
  return (
    <g>
      <circle cx="220" cy="270" r="142" fill="none" stroke={palette.ink} strokeOpacity="0.16" />
      <circle cx="220" cy="270" r="128" fill="none" stroke={palette.accent} strokeOpacity="0.72" />
      <circle cx="220" cy="270" r="106" fill="none" stroke={palette.ink} strokeOpacity="0.3" />
      <circle cx="220" cy="270" r="96" fill="none" stroke={palette.ink} strokeOpacity="0.75" />
      <path d="M220 174a96 96 0 0 1 0 192Z" fill={palette.accent} fillOpacity="0.17" />
      {ticks}
      <path d="M220 197v73l48 29" fill="none" stroke={palette.accent} strokeWidth="3" strokeLinecap="round" />
      <circle cx="220" cy="270" r="7" fill={palette.accent} />
      <path d="M126 344c47-14 94 14 141 0s47-14 94 0" fill="none" stroke={palette.ink} strokeOpacity="0.45" />
      <path d="M94 384c62-18 126 18 188 0s64-18 126 0M112 405c54-16 110 16 164 0s54-16 108 0" fill="none" stroke={palette.accent} strokeOpacity="0.65" />
      <g stroke={palette.ink} strokeOpacity="0.35">
        <path d="M94 142l-16 30M118 124l-16 30M342 124l-16 30M366 142l-16 30M70 300l-20 36M370 300l-20 36" />
      </g>
      <g fill={palette.accent}>
        <path d={sparkle(84, 102, 6)} />
        <path d={sparkle(358, 100, 5)} />
        <path d={sparkle(376, 398, 6)} />
      </g>
    </g>
  );
}

function ActivityMotif({ palette }: { palette: PlatePalette }) {
  const rays = Array.from({ length: 28 }, (_, index) => {
    const angle = (index * Math.PI * 2) / 28;
    const long = index % 2 === 0;
    const inner = long ? 58 : 68;
    const outer = long ? 146 : 102;
    return (
      <line
        key={index}
        x1={220 + Math.sin(angle) * inner}
        y1={268 - Math.cos(angle) * inner}
        x2={220 + Math.sin(angle) * outer}
        y2={268 - Math.cos(angle) * outer}
        stroke={index % 4 === 0 ? palette.accent : palette.ink}
        strokeOpacity={long ? 0.85 : 0.35}
        strokeWidth={index % 4 === 0 ? 1.8 : 1}
      />
    );
  });
  return (
    <g>
      {rays}
      <circle cx="220" cy="268" r="152" fill="none" stroke={palette.ink} strokeOpacity="0.18" />
      <path d="M220 146 328 268 220 390 112 268Z" fill={palette.accent} />
      <path d="M220 166 308 268 220 370 132 268Z" fill={palette.bg} stroke={palette.ink} strokeOpacity="0.65" />
      <path d="M220 194 282 268 220 342 158 268Z" fill={palette.second} />
      <path d="M220 222 252 268 220 314 188 268Z" fill={palette.accent} />
      <circle cx="220" cy="268" r="14" fill={palette.bg} />
      <path d="M220 254v28M206 268h28" stroke={palette.accent} strokeWidth="2.2" />
      <path d="M52 422c20-72 26-158 8-250M388 422c-20-72-26-158-8-250" fill="none" stroke={palette.ink} strokeOpacity="0.35" />
      <path d="M78 418c15-49 18-104 8-156M362 418c-15-49-18-104-8-156" fill="none" stroke={palette.ink} strokeOpacity="0.22" />
      <g fill={palette.accent}>
        <path d={sparkle(88, 126, 7)} />
        <path d={sparkle(352, 130, 5)} />
        <path d={sparkle(334, 404, 6)} />
        <path d={sparkle(100, 400, 4)} />
      </g>
    </g>
  );
}

function CharacterMotif({ palette }: { palette: PlatePalette }) {
  return (
    <g>
      <path d="M86 430V218a134 134 0 0 1 268 0v212Z" fill={palette.accent} fillOpacity="0.06" stroke={palette.accent} />
      <path d="M102 430V220a118 118 0 0 1 236 0v210Z" fill="none" stroke={palette.ink} strokeOpacity="0.35" />
      <path d="M124 430V224a96 96 0 0 1 192 0v206Z" fill="none" stroke={palette.ink} strokeOpacity="0.2" />
      <circle cx="220" cy="244" r="44" fill={palette.accent} fillOpacity="0.28" stroke={palette.accent} strokeWidth="1.8" />
      <path d="M200 288c0 22-8 34-20 46-23 20-34 55-36 96h152c-2-41-13-76-36-96-12-12-20-24-20-46Z" fill={palette.ink} fillOpacity="0.86" />
      <circle cx="220" cy="246" r="52" fill="none" stroke={palette.ink} strokeOpacity="0.3" />
      <path d="M220 300v48M203 330l17 18 17-18" fill="none" stroke={palette.accent} strokeWidth="2.2" />
      <g fill="none" stroke={palette.accent} strokeOpacity="0.7">
        <circle cx="62" cy="152" r="16" />
        <path d="M62 136v32M46 152h32" />
      </g>
      <g fill="none" stroke={palette.ink} strokeOpacity="0.4">
        <circle cx="378" cy="368" r="18" />
        <path d="M378 350v36M360 368h36" />
      </g>
      <g fill={palette.accent}>
        <path d={sparkle(56, 326, 6)} />
        <path d={sparkle(370, 128, 7)} />
        <path d={sparkle(390, 188, 4)} />
      </g>
    </g>
  );
}

function AnecdoteMotif({ palette }: { palette: PlatePalette }) {
  return (
    <g>
      <path d="M267 108a140 140 0 1 0 37 264 116 116 0 0 1-37-264Z" fill={palette.accent} fillOpacity="0.88" />
      <circle cx="220" cy="274" r="150" fill="none" stroke={palette.ink} strokeOpacity="0.15" />
      <path d="M92 286c50-62 108-92 174-92s106 32 122 76c-50 62-108 92-174 92s-106-32-122-76Z" fill={palette.bg} stroke={palette.ink} strokeOpacity="0.8" />
      <path d="M92 286c50 62 108 92 174 92s106-32 122-76" fill="none" stroke={palette.ink} strokeOpacity="0.45" />
      <circle cx="256" cy="272" r="51" fill={palette.accent} fillOpacity="0.24" stroke={palette.accent} strokeWidth="1.8" />
      <circle cx="256" cy="272" r="29" fill={palette.ink} />
      <circle cx="256" cy="272" r="18" fill={palette.accent} />
      <circle cx="264" cy="263" r="7" fill={palette.bg} />
      <path d="M138 248c33-32 66-49 99-54M346 328c-30 27-61 43-93 51" fill="none" stroke={palette.ink} strokeOpacity="0.3" />
      <g fill={palette.ink} fillOpacity="0.7">
        <path d={sparkle(92, 142, 8)} />
        <path d={sparkle(122, 112, 4)} />
        <path d={sparkle(360, 408, 6)} />
        <path d={sparkle(380, 372, 3)} />
      </g>
      <path d="M92 408c42-10 84 10 126 0s86 10 130 0" fill="none" stroke={palette.ink} strokeOpacity="0.28" />
    </g>
  );
}

function OtherMotif({ palette }: { palette: PlatePalette }) {
  return (
    <g>
      <g fill="none" stroke={palette.ink} strokeOpacity="0.36">
        <ellipse cx="220" cy="266" rx="156" ry="58" transform="rotate(-24 220 266)" />
        <ellipse cx="220" cy="266" rx="152" ry="64" transform="rotate(34 220 266)" />
        <ellipse cx="220" cy="266" rx="116" ry="116" />
        <ellipse cx="220" cy="266" rx="84" ry="44" transform="rotate(76 220 266)" />
      </g>
      <circle cx="220" cy="266" r="112" fill="none" stroke={palette.ink} strokeOpacity="0.2" strokeDasharray="2 8" />
      <path d="M220 188 298 266 220 344 142 266Z" fill={palette.ink} fillOpacity="0.88" />
      <path d="M220 214 272 266 220 318 168 266Z" fill={palette.bg} />
      <path d="M220 230 256 266 220 302 184 266Z" fill={palette.accent} />
      <circle cx="352" cy="188" r="13" fill={palette.accent} />
      <circle cx="352" cy="188" r="20" fill="none" stroke={palette.ink} strokeOpacity="0.5" />
      <circle cx="96" cy="366" r="8" fill={palette.ink} />
      <circle cx="326" cy="388" r="5" fill={palette.accent} />
      <g fill={palette.ink} fillOpacity="0.75">
        <path d={sparkle(90, 130, 7)} />
        <path d={sparkle(338, 112, 4)} />
        <path d={sparkle(374, 336, 5)} />
        <path d={sparkle(128, 410, 4)} />
      </g>
    </g>
  );
}

function TrailsMotif({ palette }: { palette: PlatePalette }) {
  return (
    <g>
      <path d="M54 432V272a166 166 0 0 1 332 0v160" fill="none" stroke={palette.ink} strokeOpacity="0.35" />
      <path d="M80 432V276a140 140 0 0 1 280 0v156" fill="none" stroke={palette.accent} />
      <path d="M108 432V282a112 112 0 0 1 224 0v150" fill={palette.accent} fillOpacity="0.09" stroke={palette.ink} strokeOpacity="0.5" />
      <path d="M140 432V292a80 80 0 0 1 160 0v140" fill="none" stroke={palette.ink} strokeOpacity="0.4" />
      <path d="M192 136a34 34 0 1 1 56 0" fill="none" stroke={palette.ink} strokeOpacity="0.55" />
      <circle cx="220" cy="140" r="19" fill={palette.accent} />
      <path d="M192 432c7-39 45-47 43-83-2-31-36-35-29-71 6-30 43-39 38-86" fill="none" stroke={palette.accent} strokeWidth="7" strokeLinecap="round" />
      <path d="M214 432c6-31 35-41 31-74-4-30-34-40-24-77 8-29 37-46 30-83" fill="none" stroke={palette.ink} strokeOpacity="0.55" strokeWidth="1.5" strokeDasharray="2 9" strokeLinecap="round" />
      <g fill="none" stroke={palette.ink} strokeOpacity="0.3">
        <path d="M54 374h332M54 398h332M54 422h332" />
        <path d="M140 412l18-28 18 28M244 412l18-28 18 28M318 412l18-28 18 28" />
      </g>
      <g fill={palette.accent}>
        <path d={sparkle(74, 136, 7)} />
        <path d={sparkle(374, 146, 5)} />
        <path d={sparkle(368, 398, 4)} />
      </g>
    </g>
  );
}

interface ArchivePlateProps {
  category: CategoryId;
  className?: string;
  /** Hide bottom title for smaller plates. */
  small?: boolean;
}

/**
 * Generative cover plate for a chapter, built only from geometric SVG shapes.
 * Each category gets its own motif and ink palette so covers feel like a set
 * of vintage file folders rather than generic cards.
 */
export function ArchivePlate({ category, className, small = false }: ArchivePlateProps) {
  const palette = PLATE_PALETTES[category];
  const info = CATEGORY_INFO[category];
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const patternId = `plates-${uid}`;

  let motif;
  switch (category) {
    case 'mainline':
      motif = <MainlineMotif palette={palette} />;
      break;
    case 'activity':
      motif = <ActivityMotif palette={palette} />;
      break;
    case 'character':
      motif = <CharacterMotif palette={palette} />;
      break;
    case 'anecdote':
      motif = <AnecdoteMotif palette={palette} />;
      break;
    case 'other':
      motif = <OtherMotif palette={palette} />;
      break;
    default:
      motif = <TrailsMotif palette={palette} />;
  }

  return (
    <svg
      viewBox="0 0 440 560"
      className={`archive-plate ${className ?? ''}`}
      role="img"
      aria-label={`${info.label} · 档案封面`}
    >
      <defs>
        <pattern id={patternId} width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <line x1="0" y1="0" x2="0" y2="10" stroke={palette.ink} strokeOpacity="0.06" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="440" height="560" fill={palette.bg} />
      <rect width="440" height="560" fill={`url(#${patternId})`} />
      <rect x="14" y="14" width="412" height="532" fill="none" stroke={palette.accent} strokeOpacity="0.7" strokeWidth="1.2" />
      <rect x="21" y="21" width="398" height="518" fill="none" stroke={palette.ink} strokeOpacity="0.2" />
      <CornerMarks color={palette.accent} />

      <text x="36" y="48" fill={palette.ink} fillOpacity="0.82" className="plate-label">
        {info.label} / {info.en.toUpperCase()}
      </text>
      <text x="404" y="48" textAnchor="end" fill={palette.ink} fillOpacity="0.62" className="plate-label plate-label--small">
        REVERSE : 1999
      </text>
      <line x1="36" y1="62" x2="404" y2="62" stroke={palette.ink} strokeOpacity="0.26" />
      <line x1="36" y1="446" x2="404" y2="446" stroke={palette.ink} strokeOpacity="0.26" />

      {motif}

      {!small && (
        <>
          <text x="36" y="472" fill={palette.ink} fillOpacity="0.6" className="plate-label plate-label--small">
            ARCHIVE FILE · {info.numeral}
          </text>
          <g transform="translate(372 500)">
            <circle r="30" fill="none" stroke={palette.accent} strokeOpacity="0.75" />
            <circle r="24" fill="none" stroke={palette.ink} strokeOpacity="0.28" />
            <text y="7" textAnchor="middle" fill={palette.accent} className="plate-mark">
              {info.mark}
            </text>
          </g>
        </>
      )}
    </svg>
  );
}
