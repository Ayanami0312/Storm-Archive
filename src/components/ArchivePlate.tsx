import { memo, useId, type ReactNode } from 'react';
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
  text, x, y, width, size, fill, anchor = 'start', sans = false, up = false, max = 3,
}: {
  text: string;
  x: number;
  y: number;
  width: number;
  size: number;
  fill: string;
  anchor?: 'start' | 'middle' | 'end';
  sans?: boolean;
  /** Grow upwards from y instead of downwards. */
  up?: boolean;
  max?: number;
}) {
  let lines = [text];
  let fitted = size;
  for (let count = 1; count <= max; count += 1) {
    lines = breakTitle(text, count);
    fitted = Math.min(size, width / Math.max(...lines.map(textUnits)));
    if (fitted >= size * 0.74) break;
  }
  const step = fitted * 1.24;
  const first = up ? y - step * (lines.length - 1) : y;
  return (
    <text textAnchor={anchor} fill={fill} fontFamily={sans ? SANS : SERIF} fontWeight="700" fontSize={fitted}>
      {lines.map((line, index) => (
        <tspan key={index} x={x} y={first + index * step}>{line}</tspan>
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
   one path, or, where many overlap, pass a function that draws only what lies between two x. */

function Washed({
  children, from, left = 0, right = W, strips = 20, pull = 54, seed = 1,
}: {
  children: ReactNode | ((from: number, to: number) => ReactNode);
  from: number;
  left?: number;
  right?: number;
  strips?: number;
  pull?: number;
  seed?: number;
}) {
  const id = `w${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const width = (right - left) / strips;
  const drawing = (start: number, end: number) =>
    typeof children === 'function'
      ? <g opacity={0.999}>{children(start, end)}</g>
      : <use href={`#${id}`} opacity={0.999} />;
  return (
    <>
      <defs>
        {typeof children !== 'function' && <g id={id}>{children}</g>}
        <clipPath id={`${id}-t`}><rect width={W} height={from + 0.8} /></clipPath>
        {Array.from({ length: strips }, (_, index) => (
          <clipPath id={`${id}-${index}`} key={index}>
            <rect x={left + index * width} y={from} width={width + 0.8} height={H - from} />
          </clipPath>
        ))}
      </defs>
      <g clipPath={`url(#${id}-t)`}>{drawing(0, W)}</g>
      {Array.from({ length: strips }, (_, index) => {
        const noise = Math.abs(Math.sin((index + 1) * 12.9898 * seed) * 43758.5453) % 1;
        return (
          <g transform={`translate(0 ${Math.round(noise * noise * pull)})`} key={index}>
            <g clipPath={`url(#${id}-${index})`}>
              {drawing(left + index * width, left + (index + 1) * width + 0.8)}
            </g>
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

/* Main story: one drawing per volume ------------------------------------ */

interface Sheet {
  bg: string;
  draw: (title: string, year?: string) => ReactNode;
}

const INK = '#1b1a17';
const RUST = '#d2592b';

const SKYLINE = [262, 236, 250, 196, 206, 150, 112, 64];

/** The lit windows of the 1929 skyline; here and there one in the second column is red. */
function skylineWindows(red: boolean): string {
  const pane = (x: number, y: number) => `M${x} ${y}h3.4v9h-3.4z`;
  return SKYLINE.flatMap((height, index) =>
    Array.from({ length: Math.max(0, Math.floor(height / 22) - 1) }, (_, row) => {
      if ((row * 7 + index * 3) % 4 === 0) return '';
      const x = 22 + index * 32;
      const y = 430 - height + row * 20;
      const isRed = (row + index) % 5 === 0;
      return (red ? '' : pane(x + 11, y)) + (red === isRed ? pane(x + 18, y) : '');
    }),
  ).join('');
}

/** The Secession grid: small and large squares, a few of them pale. */
function gridSquares(pale: boolean): string {
  return Array.from({ length: 81 }, (_, cell) => {
    const row = Math.floor(cell / 9);
    const column = cell % 9;
    if ((row * 5 + column * 3 + row * column) % 4 === 0 || ((row * column) % 7 === 3) !== pale) return '';
    const side = (row + column) % 3 ? 9 : 18;
    return `M${34 + column * 26} ${98 + row * 26}h${side}v${side}h-${side}z`;
  }).join('');
}

const MAINLINE: Record<string, Sheet> = {
  // 此即明日 — a Mod target, as on the pirate radio ship's flag.
  '301': {
    bg: '#e3d9c1',
    draw: (title, year) => (
      <>
        <Washed from={190} left={30} right={270} strips={24} pull={92} seed={1.3}>
          {[118, 98, 78, 58, 38, 18].map((radius, index) => (
            <circle key={radius} cx="150" cy="176" r={radius} fill={index % 2 ? '#e3d9c1' : index === 4 ? RUST : INK} />
          ))}
        </Washed>
        <Title text={title} x={24} y={42} width={168} size={25} fill={INK} sans />
        <Year text={year} x={276} y={42} size={27} fill={RUST} anchor="end" />
      </>
    ),
  },
  // 在我们的时代里 — a skyline that is also the falling index of 1929.
  '101': {
    bg: '#c9c6a4',
    draw: (title, year) => (
      <>
        <circle cx="222" cy="156" r="42" fill={RUST} />
        <Washed from={318} left={22} right={278} strips={32} pull={58} seed={2.1}>
          {SKYLINE.map((height, index) => {
            const x = 22 + index * 32;
            const top = 400 - height;
            return <path key={x} d={`M${x} 400V${top + 18}h5V${top + 8}h5V${top}h12v8h5v10h5V400z`} fill="#1c1d18" />;
          })}
          <path fill="#c9c6a4" d={skylineWindows(false)} />
          <path fill={RUST} d={skylineWindows(true)} />
        </Washed>
        <Year text={year} x={24} y={62} size={44} fill="#1c1d18" />
        <Title text={title} x={25} y={90} width={250} size={19} fill="#1c1d18" />
      </>
    ),
  },
  // 夜色温柔 — the moon runs, the forget-me-not stays.
  '102': {
    bg: '#7a1712',
    draw: (title) => (
      <>
        <Washed from={226} left={46} right={262} strips={24} pull={96} seed={1.7}>
          <path d="M164.3 73A104 104 0 1 0 252.9 191.3A96 96 0 1 1 164.3 73Z" fill="#e6d2b4" />
        </Washed>
        {Array.from({ length: 5 }, (_, index) => (
          <circle
            key={index} r="6.6" fill="#8fb0c9"
            cx={150 + Math.sin(index * 1.2566) * 9} cy={330 - Math.cos(index * 1.2566) * 9}
          />
        ))}
        <circle cx="150" cy="330" r="4" fill="#e2b64c" />
        <path d="M150 340q-3 32 6 62" stroke="#e6d2b4" strokeWidth="1.6" fill="none" />
        <Title text={title} x={150} y={48} width={244} size={30} fill="#e6d2b4" anchor="middle" max={1} />
      </>
    ),
  },
  // 故事一无所有 — an empty page with a way down.
  '103': {
    bg: '#3f8a87',
    draw: (title, year) => (
      <>
        <Washed from={312} left={58} right={242} strips={22} pull={50} seed={2.7}>
          <path d="M58 92h184v286H58z" fill="#e4e0d0" />
        </Washed>
        <path d="M122 182h70v172h-70z" fill="#0f2626" />
        <path d="M122 182l-34 18v180l34-26z" fill="#f4f1e4" />
        {Array.from({ length: 7 }, (_, index) => (
          <path
            key={index} fill={index % 2 ? '#173b3b' : '#1f4b4a'}
            d={`M${122 + index * 4} ${332 - index * 22}H${190 - index * 2}v22H${122 + index * 4}z`}
          />
        ))}
        <circle cx="96" cy="288" r="2.6" fill="#1f4b4a" />
        <Year text={year} x={58} y={78} size={28} fill="#e4e0d0" italic />
        <Title text={title} x={242} y={76} width={116} size={18} fill="#e4e0d0" anchor="end" up />
      </>
    ),
  },
  // 老虎的金黄 — a birthday candle is the pupil of the tiger's eye.
  '104': {
    bg: '#11100e',
    draw: (title, year) => (
      <>
        <Washed from={238} left={38} right={262} strips={20} pull={70} seed={3.1}>
          <circle cx="150" cy="190" r="112" fill="#cf9f35" />
          <path
            fill="#11100e"
            d={Array.from({ length: 8 }, (_, index) => {
              const y = 88 + index * 25;
              const bend = index % 2 ? 14 : -6;
              return `M30 ${y}Q${92 + bend} ${y + 4} 132 ${y + 21}Q${88 + bend} ${y + 17} 30 ${y + 13}zM270 ${y}Q${208 - bend} ${y + 4} 168 ${y + 21}Q${212 - bend} ${y + 17} 270 ${y + 13}z`;
            }).join('')}
          />
        </Washed>
        <path d="M145 206h10v98h-10z" fill="#efe6d0" />
        <path d="M150 164q15 21 0 38q-15 -17 0 -38z" fill={RUST} />
        <Year text={year} x={150} y={50} size={28} fill="#cf9f35" anchor="middle" />
        <Title text={title} x={150} y={408} width={240} size={26} fill="#efe6d0" anchor="middle" up />
      </>
    ),
  },
  // 洞穴的囚徒 — the small fire and the large shadow it throws.
  '105': {
    bg: '#34373a',
    draw: (title, year) => (
      <>
        <path d="M52 372L300 60V352z" fill="#c9c8c0" />
        <Washed from={290} left={164} right={262} strips={14} pull={46} seed={1.9}>
          <circle cx="212" cy="200" r="31" fill={INK} />
          <path d="M166 440V280q4 -40 46 -40t46 40V440z" fill={INK} />
        </Washed>
        <path d="M0 440v-46q70 -26 150 -10t150 -8v64z" fill={INK} />
        <circle cx="52" cy="372" r="9" fill={RUST} />
        <Year text={year} x={24} y={48} size={27} fill="#e2e0d8" italic />
        <Title text={title} x={24} y={80} width={176} size={25} fill="#e2e0d8" />
      </>
    ),
  },
  // 星 — the seventeenth card: one great star, seven small ones, a pool.
  '310': {
    bg: '#1d2c44',
    draw: (title, year) => (
      <>
        <path d={star(150, 170, 104, 0.24)} fill="#e7dcc0" />
        <path d={star(150, 170, 62, 0.42)} transform="rotate(45 150 170)" fill="#e7dcc0" />
        <circle cx="150" cy="170" r="15" fill={RUST} />
        {[[46, 118], [254, 118], [38, 206], [262, 206], [72, 262], [228, 262], [150, 58]].map(([x, y]) => (
          <path key={`${x}-${y}`} d={star(x, y, 11)} fill="#8fa9c9" />
        ))}
        <path d="M0 312h300v128H0z" fill="#111b2c" />
        <Washed from={336} left={44} right={256} strips={22} pull={56} seed={1.1}>
          <path d={star(150, 338, 100, 0.26)} transform="translate(0 152) scale(1 0.55)" fill="#e7dcc0" opacity="0.8" />
        </Washed>
        <Title text={title} x={24} y={46} width={170} size={34} fill="#e7dcc0" />
        <Year text={year} x={276} y={44} size={26} fill="#e7dcc0" anchor="end" italic />
      </>
    ),
  },
  // 今夜星光灿烂 — a Secession grid with the stage at its centre.
  '106': {
    bg: '#b8953f',
    draw: (title, year) => (
      <>
        <Washed from={270} left={34} right={266} strips={26} pull={60} seed={2.3}>
          <path d={gridSquares(true)} fill="#e9dcb4" />
          <path d={gridSquares(false)} fill="#1d1a14" />
          <circle cx="150" cy="216" r="62" fill="#b8953f" />
          <circle cx="150" cy="216" r="50" fill="#1d1a14" />
          <path d={star(150, 216, 34)} fill="#e9dcb4" />
        </Washed>
        <Year text={year} x={34} y={52} size={28} fill="#1d1a14" />
        <Title text={title} x={34} y={80} width={232} size={22} fill="#1d1a14" />
      </>
    ),
  },
  // 孤独之歌 — the crows fly to town; one does not.
  '107': {
    bg: '#cbc9c1',
    draw: (title, year) => (
      <>
        {[[52, 98, 1], [98, 82, 0.8], [140, 104, 1.1], [188, 86, 0.9], [232, 108, 1], [78, 132, 0.9], [122, 146, 1.2], [172, 134, 0.8], [214, 150, 1.1], [256, 142, 0.8], [60, 172, 0.8], [104, 186, 1], [158, 178, 0.9], [206, 192, 0.8], [248, 184, 1]].map(([x, y, scale]) => (
          <path
            key={`${x}-${y}`} fill={INK}
            transform={`translate(${x} ${y}) scale(${scale})`} d="M-17 -7Q-7 -9 0 1Q7 -9 17 -7Q8 -4 2 7L-2 7Q-8 -4 -17 -7Z"
          />
        ))}
        <path d="M-17 -7Q-7 -9 0 1Q7 -9 17 -7Q8 -4 2 7L-2 7Q-8 -4 -17 -7Z" fill={RUST} transform="translate(82 286) scale(-1.3 1.3)" />
        <Washed from={352} left={176} right={272} strips={16} pull={40} seed={2.9}>
          <g fill="none" stroke={INK} strokeLinecap="round">
            <path d="M224 440L225 336" strokeWidth="9" />
            <path d="M225 344Q224 306 230 252" strokeWidth="5" />
            <path d="M225 366Q206 336 192 290M226 352Q246 326 256 280" strokeWidth="3.6" />
            <path d="M206 330Q194 318 180 316M198 308Q202 288 198 268M242 326Q256 316 270 316M250 304Q246 284 250 262M228 296Q216 280 214 256M229 280Q240 266 240 246" strokeWidth="2" />
          </g>
        </Washed>
        <path d="M0 418h300v22H0z" fill="#e6e4de" />
        <Title text={title} x={24} y={48} width={176} size={27} fill={INK} />
        <Year text={year} x={276} y={48} size={27} fill={INK} anchor="end" italic />
      </>
    ),
  },
  // 走向新世界 — the curtain has not finished opening.
  '900001': {
    bg: '#efe4c8',
    draw: (title, year) => (
      <>
        <circle cx="150" cy="250" r="46" fill={RUST} />
        <path d="M136 378v-74q0 -12 14 -12t14 12v74z" fill={INK} />
        <circle cx="150" cy="282" r="9" fill={INK} />
        <path d="M0 378h300v62H0z" fill="#2a1310" />
        <Washed from={300} left={0} right={300} strips={30} pull={78} seed={1.45}>
          {Array.from({ length: 6 }, (_, index) => (
            <path
              key={index} fill={index % 2 ? '#7c1f17' : '#982c20'}
              d={`M${index * 19} 0h19Q${index * 19 + 15} 190 ${index * 15 + 15} 378h-15Q${index * 19 - 2} 190 ${index * 19} 0zM${300 - index * 19} 0h-19Q${285 - index * 19} 190 ${285 - index * 15} 378h15Q${302 - index * 19} 190 ${300 - index * 19} 0z`}
            />
          ))}
        </Washed>
        <path d="M0 0h300v96H0z" fill="#6a1812" />
        <Title text={title} x={150} y={44} width={250} size={27} fill="#efe4c8" anchor="middle" />
        <Year text={year} x={150} y={78} size={26} fill="#efe4c8" anchor="middle" italic />
      </>
    ),
  },
  // 忧郁的热带 — a palm growing out of a die already cast.
  '108': {
    bg: '#17483a',
    draw: (title, year) => (
      <>
        {Array.from({ length: 9 }, (_, index) => {
          const angle = ((-86 + index * 21.5) * Math.PI) / 180;
          const x = 150 + Math.sin(angle) * 132;
          const y = 222 - Math.cos(angle) * 132;
          return (
            <path
              key={index} fill={index % 2 ? '#7fb58e' : '#a5cba2'}
              d={`M150 222Q${(150 + x) / 2 + Math.cos(angle) * 20} ${(222 + y) / 2 + Math.sin(angle) * 20 - 10} ${x} ${y + 18}Q${(150 + x) / 2 - Math.cos(angle) * 6} ${(222 + y) / 2 + 22} 150 222z`}
            />
          );
        })}
        <path d="M146 218h8l5 116h-18z" fill="#a5cba2" />
        <Washed from={338} left={98} right={202} strips={16} pull={44} seed={1.4}>
          <path d="M98 274h104v104H98z" fill="#ece3cd" />
          {[[122, 298], [178, 298], [150, 326], [122, 354], [178, 354]].map(([x, y], index) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="8.5" fill={index ? '#17483a' : RUST} />
          ))}
        </Washed>
        <Title text={title} x={24} y={48} width={170} size={24} fill="#ece3cd" sans />
        <Year text={year} x={276} y={48} size={27} fill="#ece3cd" anchor="end" />
      </>
    ),
  },
  // 疯癫与文明 — the head is the cell.
  '109': {
    bg: '#b5ae9d',
    draw: (title, year) => (
      <>
        <Washed from={318} left={76} right={236} strips={22} pull={66} seed={2.45}>
          <path d="M148 104C212 104 248 146 246 202C245 240 232 262 224 284L226 392H122L120 344C96 346 84 340 84 322L86 292L68 280L86 236C80 158 100 104 148 104Z" fill={INK} />
        </Washed>
        <rect x="132" y="154" width="74" height="86" fill="#d9d2bf" />
        <circle cx="170" cy="212" r="15" fill={RUST} />
        <path d="M144 154v86M157 154v86M170 154v86M183 154v86M196 154v86" stroke={INK} strokeWidth="4.5" />
        <Title text={title} x={24} y={50} width={176} size={26} fill={INK} />
        <Year text={year} x={276} y={50} size={27} fill={INK} anchor="end" />
      </>
    ),
  },
  // 复乐园 — hic iacet: an orchard fruit under a headstone.
  '110': {
    bg: '#d6cda9',
    draw: (title, year) => (
      <>
        <Washed from={334} left={66} right={234} strips={24} pull={54} seed={1.65}>
          <path d="M66 392V206a84 84 0 0 1 168 0V392z" fill="#25281f" />
        </Washed>
        <path d="M150 218c-10 -12 -46 -8 -46 28c0 32 26 54 46 46c20 8 46 -14 46 -46c0 -36 -36 -40 -46 -28z" fill={RUST} />
        <path d="M150 220q-2 -22 8 -38" stroke="#d6cda9" strokeWidth="3.4" fill="none" />
        <path d="M157 190q10 -24 40 -20q-10 24 -40 20z" fill="#8fa06a" />
        <path d="M24 392h252" stroke="#25281f" strokeWidth="2" />
        <Title text={title} x={24} y={56} width={170} size={34} fill="#25281f" />
        <Year text={year} x={276} y={54} size={27} fill="#25281f" anchor="end" italic />
      </>
    ),
  },
  // 行于漫漫长路上 — one road, and it does not fork.
  '111': {
    bg: '#c3924c',
    draw: (title, year) => (
      <>
        <circle cx="150" cy="212" r="58" fill="#efdcae" />
        <path d="M0 212h300v228H0z" fill="#8a5d2b" />
        <Washed from={322} left={0} right={300} strips={26} pull={46} seed={2.2}>
          <path d="M145 212h10L286 440H14z" fill="#221a12" />
        </Washed>
        {[[224, 1.6, 9], [244, 2.4, 13], [272, 3.6, 19], [310, 5.4, 28], [362, 8, 40]].map(([y, half, length]) => (
          <path key={y} d={`M${150 - half} ${y}h${half * 2}l${half * 0.34} ${length}h${-half * 2.68}z`} fill="#efdcae" />
        ))}
        <path d="M176 262l3 -26q5 -6 10 0l3 26l-3 24h-3l-2 -18l-2 18h-3z" fill="#221a12" />
        <circle cx="184" cy="228" r="5" fill="#221a12" />
        <path d="M177 236l-5 24h4z" fill={RUST} />
        <Year text={year} x={24} y={50} size={27} fill="#221a12" italic />
        <Title text={title} x={24} y={82} width={250} size={26} fill="#221a12" />
      </>
    ),
  },
  // 远征记 — the helmets go into the grass and are not seen again.
  '112': {
    bg: '#d9b957',
    draw: (title, year) => (
      <>
        {[[58, 236, 1.1], [116, 222, 1.02], [170, 212, 0.92], [218, 204, 0.8], [256, 198, 0.68], [284, 194, 0.56]].map(([x, y, scale], index) => (
          <g key={x} transform={`translate(${x} ${y}) scale(${scale})`}>
            <path d="M-30 0Q-22 -6 -19 -7Q-15 -26 0 -26T19 -7Q22 -6 30 0z" fill={index === 0 ? RUST : '#2b2415'} />
            <path d="M-12 0h24v70h-24z" fill="#2b2415" />
          </g>
        ))}
        <Washed from={344} left={0} right={300} strips={34} pull={62} seed={1.25}>
          {(start, end) => Array.from({ length: 62 }, (_, index) => {
            const x = index * 5 - 4;
            if (x > end || x + 9 < start) return null;
            const top = 214 + ((index * 37) % 41) + (x < 150 ? 22 : 0);
            return (
              <path
                key={index} fill={index % 3 ? '#8f6f22' : '#6d5317'}
                d={`M${x} 440L${x + 3 + (index % 4)} ${top}L${x + 9} 440z`}
              />
            );
          })}
        </Washed>
        <Title text={title} x={24} y={58} width={170} size={36} fill="#2b2415" />
        <Year text={year} x={276} y={54} size={28} fill="#2b2415" anchor="end" />
      </>
    ),
  },
  // 他者的悲哀 — peace on one pan, its price on the other.
  '113': {
    bg: '#5a6572',
    draw: (title, year) => (
      <>
        <path d="M147 120h6v262h-6z" fill="#1a1e23" />
        <path d="M50 132L250 178l-1.4 6L48.6 138z" fill="#1a1e23" />
        <circle cx="150" cy="156" r="9" fill="#e5e1d4" />
        <path d="M54 136L24 226h60z M246 180l-34 96h68z" fill="none" stroke="#1a1e23" strokeWidth="1.6" />
        <path d="M18 226h72q-6 20 -36 20t-36 -20z" fill="#e5e1d4" />
        <path d="M54 222q-26 -12 -28 -40q14 4 20 14q0 -18 12 -28q8 14 5 28q10 -6 20 -4q-2 22 -29 30z" fill="#f3f0e6" />
        <Washed from={316} left={204} right={288} strips={14} pull={64} seed={2.05}>
          <path d="M206 276h80q-6 22 -40 22t-40 -22z" fill="#1a1e23" />
          <circle cx="246" cy="246" r="29" fill={RUST} />
          <path d="M210 296h72v36h-72z" fill="#1a1e23" />
        </Washed>
        <path d="M96 382h108v10H96z" fill="#1a1e23" />
        <Title text={title} x={24} y={52} width={176} size={27} fill="#e5e1d4" />
        <Year text={year} x={276} y={52} size={27} fill="#e5e1d4" anchor="end" italic />
      </>
    ),
  },
  // 应门者 — whoever answers the door is only an eye.
  '114': {
    bg: '#2b3a32',
    draw: (title, year) => (
      <>
        <Washed from={316} left={92} right={208} strips={18} pull={70} seed={1.85}>
          <path d="M150 104a58 58 0 0 1 34 105L208 392H92L116 209a58 58 0 0 1 34 -105z" fill="#e2dcc4" />
        </Washed>
        <path d="M104 162q46 -44 92 0q-46 44 -92 0z" fill="#2b3a32" />
        <circle cx="150" cy="162" r="17" fill={RUST} />
        <circle cx="150" cy="162" r="7" fill="#141a16" />
        <Title text={title} x={24} y={54} width={170} size={34} fill="#e2dcc4" />
        <Year text={year} x={276} y={52} size={27} fill="#e2dcc4" anchor="end" />
      </>
    ),
  },
  // 船喻 — the sail is a sonnet: fourteen lines.
  '313': {
    bg: '#8fa5a2',
    draw: (title, year) => (
      <>
        <path d="M146 92h5v238h-5z" fill="#1d2626" />
        <path d="M155 104Q246 178 236 300H155z" fill="#efe9d8" />
        <path d="M142 142Q92 210 74 300h68z" fill="#d2592b" />
        {Array.from({ length: 14 }, (_, index) => {
          const y = 150 + index * 10.4;
          const reach = 184 + index * 3.5 - (index % 3) * 6;
          return <path key={index} d={`M162 ${y}H${reach}`} stroke="#1d2626" strokeWidth="2.2" />;
        })}
        <path d="M0 352h300v88H0z" fill="#5f7a78" />
        <Washed from={350} left={54} right={250} strips={22} pull={58} seed={2.6}>
          <path d="M54 322h196q-14 46 -58 46h-82q-42 0 -56 -46z" fill="#1d2626" />
        </Washed>
        <Title text={title} x={24} y={52} width={176} size={34} fill="#1d2626" />
        <Year text={year} x={276} y={50} size={27} fill="#1d2626" anchor="end" italic />
      </>
    ),
  },
};

/* Other categories: one composition each, varied per volume ------------- */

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

function templateSheet(volume: Volume, category: Exclude<CategoryId, 'mainline'>): Sheet {
  const palette = templatePalette(volume.id);
  const seed = volumeSeed(volume.id);
  return {
    bg: palette.bg,
    draw: (title, year) => (
      <>
        {TEMPLATES[category](palette, seed)}
        <Year text={year} x={276} y={418} size={30} fill={palette.ink} anchor="end" italic />
        <Title text={title} x={24} y={52} width={252} size={31} fill={palette.ink} sans={pick(seed, 13, 3) === 0} />
      </>
    ),
  };
}

/** Poster for one volume. Everything here is drawn for this app; no game art is used. */
export const ArchivePlate = memo(function ArchivePlate({ volume, className = '' }: { volume: Volume; className?: string }) {
  const category = volume.category === 'mainline' ? 'other' : volume.category;
  const sheet = (volume.category === 'mainline' && MAINLINE[volume.id]) || templateSheet(volume, category);
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className={`archive-plate ${className}`}
      role="img"
      aria-label={`${CATEGORY_INFO[volume.category].label} · ${volume.title}`}
    >
      <rect width={W} height={H} fill={sheet.bg} />
      {sheet.draw(volume.title, eraOf(volume)?.year)}
    </svg>
  );
});
