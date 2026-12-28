import { memo, useId, useState, type ReactNode } from 'react';
import { coverOf } from '../core/covers';
import { eraOf, templatePalette, volumeSeed, type PosterPalette } from '../core/eras';
import type { CategoryId, ChapterMeta } from '../core/types';
import { CATEGORY_INFO } from '../core/types';

type Volume = Pick<ChapterMeta, 'id' | 'title' | 'category' | 'synopsis'>;

const W = 300;
const H = 440;
const SERIF = "'Noto Serif SC Variable', 'Noto Serif SC', 'Songti SC', serif";
const SANS = "'Noto Sans SC Variable', 'Noto Sans SC', 'PingFang SC', sans-serif";
const DECO = "'Bodoni Moda', 'Bodoni 72', 'Times New Roman', serif";

/* Lettering ------------------------------------------------------------- */

/** Rough advance width of a bold glyph, in em. */
function glyphUnits(char: string): number {
  if (char.charCodeAt(0) > 0x2e7f) return 1;
  if (/[iljtfI.,:;'’!\s]/.test(char)) return 0.36;
  return /[A-Zmw&]/.test(char) ? 0.78 : 0.6;
}
const textUnits = (text: string) => Array.from(text).reduce((sum, char) => sum + glyphUnits(char), 0);

/** Break a title into at most `max` balanced lines; CJK breaks anywhere, Latin on spaces. */
function breakTitle(title: string, max: number): string[] {
  if (max < 2) return [title];
  const parts = title.includes(' ') ? title.split(' ') : Array.from(title);
  const glue = title.includes(' ') ? ' ' : '';
  const target = textUnits(title) / max;
  const lines: string[] = [];
  let line = '';
  for (const part of parts) {
    const next = line ? line + glue + part : part;
    const leadsLine = /^[，。、！？：；”’）》」』…—,.!?:;)]/.test(part);
    if (line && !leadsLine && lines.length < max - 1 && textUnits(next) > target * 1.12) {
      lines.push(line);
      line = part;
    } else {
      line = next;
    }
  }
  lines.push(line);
  return lines;
}

function Title({
  text, x, y, width, size, fill, sans = false,
}: {
  text: string;
  x: number;
  y: number;
  width: number;
  size: number;
  fill: string;
  sans?: boolean;
}) {
  let lines = [text];
  let fitted = size;
  for (let count = 1; count <= 3; count += 1) {
    lines = breakTitle(text, count);
    fitted = Math.min(size, width / Math.max(...lines.map(textUnits)));
    if (fitted >= size * 0.74) break;
  }
  const step = fitted * 1.24;
  return (
    <text fill={fill} fontFamily={sans ? SANS : SERIF} fontWeight="700" fontSize={fitted}>
      {lines.map((line, index) => (
        <tspan key={index} x={x} y={y + index * step}>{line}</tspan>
      ))}
    </text>
  );
}

function Year({
  text, x, y, size, fill, anchor = 'start', italic = false,
}: {
  text?: string;
  x: number;
  y: number;
  size: number;
  fill: string;
  anchor?: 'start' | 'middle' | 'end';
  italic?: boolean;
}) {
  if (!text) return null;
  return (
    <text
      x={x} y={y} textAnchor={anchor} fill={fill} fontFamily={DECO} fontSize={size}
      fontWeight={italic ? 400 : 700} fontStyle={italic ? 'italic' : undefined}
    >
      {text}
    </text>
  );
}

/* The one rule every poster shares: below `from`, the rain has pulled it down.
   Neighbouring strips overlap a little, and the near-1 opacity flattens the drawing
   before it is clipped; without either, hairlines show along the cuts.
   Every strip repeats the whole drawing, so keep its shapes few: put those of one colour into
   one path. */

function Washed({
  children, from, left = 0, right = W, strips = 20, pull = 54, seed = 1,
}: {
  children: ReactNode;
  from: number;
  left?: number;
  right?: number;
  strips?: number;
  pull?: number;
  seed?: number;
}) {
  const id = `w${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const width = (right - left) / strips;
  const drawing = <use href={`#${id}`} opacity={0.999} />;
  return (
    <>
      <defs>
        <g id={id}>{children}</g>
        <clipPath id={`${id}-t`}><rect width={W} height={from + 0.8} /></clipPath>
        {Array.from({ length: strips }, (_, index) => (
          <clipPath id={`${id}-${index}`} key={index}>
            <rect x={left + index * width} y={from} width={width + 0.8} height={H - from} />
          </clipPath>
        ))}
      </defs>
      <g clipPath={`url(#${id}-t)`}>{drawing}</g>
      {Array.from({ length: strips }, (_, index) => {
        const noise = Math.abs(Math.sin((index + 1) * 12.9898 * seed) * 43758.5453) % 1;
        return (
          <g transform={`translate(0 ${Math.round(noise * noise * pull)})`} key={index}>
            <g clipPath={`url(#${id}-${index})`}>{drawing}</g>
          </g>
        );
      })}
    </>
  );
}

const star = (cx: number, cy: number, r: number, inner = 0.3) =>
  `M${Array.from({ length: 8 }, (_, index) => {
    const angle = (index * Math.PI) / 4;
    const radius = index % 2 ? r * inner : r;
    return `${(cx + Math.sin(angle) * radius).toFixed(1)} ${(cy - Math.cos(angle) * radius).toFixed(1)}`;
  }).join('L')}Z`;

/* Volumes without a cover: one composition per category, varied per volume */

type Draw = (palette: PosterPalette, seed: number) => ReactNode;

const pick = (seed: number, shift: number, count: number) => (seed >>> shift) % count;

const TEMPLATES: Record<Exclude<CategoryId, 'mainline'>, Draw> = {
  // A lit stage waiting for this evening's piece.
  activity: ({ ink, hot, bg }, seed) => {
    const lamp = 60 + pick(seed, 3, 4) * 60;
    const prop = pick(seed, 7, 6);
    return (
      <>
        <path d={`M${lamp - 7} 116h14L236 338H64z`} fill={ink} opacity="0.2" />
        <Washed from={344} left={46} right={254} strips={22} pull={52} seed={1.2 + (seed % 7) / 5}>
          <ellipse cx="150" cy="342" rx="100" ry="26" fill={ink} />
        </Washed>
        {prop === 0 && <><circle cx="150" cy="262" r="62" fill={hot} /><circle cx="150" cy="262" r="26" fill={bg} /></>}
        {prop === 1 && <path d="M150 182L214 334H86z" fill={hot} />}
        {prop === 2 && <path d={star(150, 256, 82, 0.34)} fill={hot} />}
        {prop === 3 && <path d="M88 334v-36h31v-36h31v-36h31v-36h31v144z" fill={hot} />}
        {prop === 4 && <path d="M98 334V234a52 52 0 0 1 104 0v100z M126 334v-92a24 24 0 0 1 48 0v92z" fillRule="evenodd" fill={hot} />}
        {prop === 5 && <path d="M92 334l20 -140h22l-10 140z M166 334l-10 -140h22l30 140z M96 176h104v14H96z" fill={hot} />}
      </>
    );
  },
  // A sitter, seen against one coloured disc.
  character: ({ ink, hot }, seed) => {
    const side = pick(seed, 4, 2) ? 1 : -1;
    const hat = pick(seed, 9, 5);
    return (
      <>
        <circle cx={150 + side * 46} cy="222" r="78" fill={hot} />
        <Washed from={352} left={48} right={252} strips={22} pull={58} seed={1.15 + (seed % 9) / 6}>
          <circle cx="150" cy="238" r="42" fill={ink} />
          <path d="M138 270h24v28q58 6 74 60q8 34 8 82H56q0 -48 8 -82q16 -54 74 -60z" fill={ink} />
          {hat === 0 && <path d="M92 214h116v9H92zM112 146h76v70h-76z" fill={ink} />}
          {hat === 1 && <path d="M98 214q0 -46 58 -46q50 0 48 30q-20 18 -106 16z" fill={ink} />}
          {hat === 2 && <path d="M150 164q62 14 58 84q-2 34 -22 50q10 -56 -36 -70q-46 14 -36 70q-20 -16 -22 -50q-4 -70 58 -84z" fill={ink} />}
          {hat === 3 && <path d="M84 226q66 -22 132 0l-30 -14q-6 -44 -36 -44t-36 44z" fill={ink} />}
          {hat === 4 && <path d="M108 240q-6 -50 42 -52q48 2 42 52q8 34 20 46q-22 0 -30 -16h-64q-8 16 -30 16q12 -12 20 -46z" fill={ink} />}
        </Washed>
      </>
    );
  },
  // The moon on the night it happened, over a dark water line.
  anecdote: ({ bg, ink, hot }, seed) => {
    const phase = pick(seed, 5, 5) * 22 - 44;
    const x = 104 + pick(seed, 10, 4) * 30;
    return (
      <>
        <circle cx={x} cy="194" r="60" fill={ink} />
        <circle cx={x + (phase || 74)} cy="188" r="58" fill={bg} />
        <path d="M0 300h300v140H0z" fill={ink} opacity="0.16" />
        <Washed from={300} left={x - 48} right={x + 48} strips={16} pull={64} seed={1.3 + (seed % 5) / 4}>
          <path d={`M${x - 46} 300h92q-6 74 -46 96q-40 -22 -46 -96z`} fill={ink} />
        </Washed>
        <path d={`M${x > 150 ? 48 : 226} 270h22v30h-22z`} fill={ink} />
        <path d={`M${x > 150 ? 55 : 233} 278h8v9h-8z`} fill={hot} />
      </>
    );
  },
  // Three plain shapes that do not quite agree.
  other: ({ ink, hot, era }, seed) => {
    const turn = pick(seed, 6, 6) * 15;
    return (
      <Washed from={308} left={40} right={260} strips={22} pull={60} seed={1.4 + (seed % 6) / 5}>
        <rect x="88" y="144" width="124" height="124" fill={era} transform={`rotate(${turn} 150 206)`} />
        <circle cx={116 + pick(seed, 11, 4) * 20} cy="276" r="66" fill={ink} />
        <path d="M178 158L252 314H150z" fill={hot} transform={`rotate(${-turn / 3} 200 250)`} />
      </Washed>
    );
  },
  // A path that keeps turning away.
  trails: ({ ink, hot }, seed) => (
    <>
      <circle cx={pick(seed, 5, 2) ? 214 : 86} cy="150" r="24" fill={hot} />
      <Washed from={322} left={40} right={260} strips={24} pull={48} seed={1.6 + (seed % 5) / 4}>
        <path d="M150 440C40 400 250 352 174 300S70 262 142 222S198 186 150 158" fill="none" stroke={ink} strokeWidth="17" strokeDasharray="12 9" />
      </Washed>
    </>
  ),
};

function TemplatePlate({ volume, className }: { volume: Volume; className: string }) {
  const palette = templatePalette(volume.id);
  const seed = volumeSeed(volume.id);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} role="img" aria-label={plateLabel(volume)}>
      <rect width={W} height={H} fill={palette.bg} />
      {TEMPLATES[volume.category === 'mainline' ? 'other' : volume.category](palette, seed)}
      <Year text={eraOf(volume)?.year} x={276} y={418} size={30} fill={palette.ink} anchor="end" italic />
      <Title text={volume.title} x={24} y={52} width={252} size={31} fill={palette.ink} sans={pick(seed, 13, 3) === 0} />
    </svg>
  );
}

const plateLabel = (volume: Volume) => `${CATEGORY_INFO[volume.category].label} · ${volume.title}`;

/** Poster for one volume: its cover from the game, or a drawn one where there is none or it cannot be loaded. */
export const ArchivePlate = memo(function ArchivePlate({ volume, large }: { volume: Volume; large?: boolean }) {
  const cover = coverOf(volume.id, large);
  const [missing, setMissing] = useState<string>();
  if (!cover || missing === cover) return <TemplatePlate volume={volume} className="archive-plate" />;
  return (
    <img
      className="archive-plate"
      src={cover}
      width={W}
      height={H}
      alt={plateLabel(volume)}
      loading="lazy"
      draggable={false}
      onError={() => setMissing(cover)}
    />
  );
});
