import { useEffect, useRef } from 'react';

/**
 * The “暴雨” is the only large motion in the app: it falls while an era is being
 * replaced, or quietly in the background when a page asks for it.
 */
const FULL_DROPS = 520;

type Swap = () => void;

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let canvas: HTMLCanvasElement | null = null;
let melt: SVGFEDisplacementMapElement | null = null;
let ambient = 0;
let level = 0;
let raining = false;
let drops: Array<[x: number, y: number, depth: number]> = [];
/** Newest request; replaced when another arrives while the storm is running. */
let queued: Swap | null = null;
let storming = false;

function draw() {
  const target = storming ? 1 : ambient;
  level += (target - level) * 0.09;
  const context = canvas?.getContext('2d');
  if (!canvas || !context || (target === 0 && level < 0.004)) {
    raining = false;
    level = 0;
    drops = [];
    context?.clearRect(0, 0, canvas!.width, canvas!.height);
    return;
  }
  const { width, height } = canvas;
  context.clearRect(0, 0, width, height);
  const count = Math.round((level * FULL_DROPS * width) / 1440);
  while (drops.length < count) drops.push([Math.random() * width, Math.random() * height, 0.5 + Math.random()]);
  drops.length = Math.min(drops.length, count);
  context.lineWidth = 1.1;
  for (const drop of drops) {
    const depth = drop[2];
    drop[1] += 26 * depth;
    if (drop[1] > height + 80) {
      drop[1] = -80;
      drop[0] = Math.random() * width;
    }
    context.strokeStyle = `rgba(205, 205, 198, ${0.13 + 0.2 * (depth - 0.5)})`;
    context.beginPath();
    context.moveTo(drop[0], drop[1]);
    context.lineTo(drop[0] - 5 * depth, drop[1] + 64 * depth);
    context.stroke();
  }
  window.requestAnimationFrame(draw);
}

function startRain() {
  if (raining || reducedMotion()) return;
  raining = true;
  window.requestAnimationFrame(draw);
}

/**
 * Let the storm wash the current page away and run `swap` at its height.
 * Elements marked `data-melt` run down with the rain. When several requests
 * arrive during one storm, only the last one is kept.
 */
export function storm(swap: Swap, duration = 1150): void {
  if (reducedMotion() || document.hidden || !canvas) {
    swap();
    return;
  }
  queued = swap;
  if (storming) return;
  storming = true;
  startRain();
  document.documentElement.classList.add('is-storming');
  const started = performance.now();
  let swapped = false;
  const step = (now: number) => {
    const progress = Math.min(1, Math.max(0, (now - started) / duration));
    const rise = progress < 0.5 ? progress * 2 : 2 - progress * 2;
    melt?.setAttribute('scale', (rise * rise * 210).toFixed(1));
    if (progress >= 0.5 && (!swapped || queued)) {
      swapped = true;
      const next = queued;
      queued = null;
      next?.();
    }
    if (progress < 1) {
      window.requestAnimationFrame(step);
      return;
    }
    storming = false;
    document.documentElement.classList.remove('is-storming');
  };
  window.requestAnimationFrame(step);
}

/** Steady background rain while the calling component is mounted. */
export function useRain(strength: number): void {
  useEffect(() => {
    if (!strength) return;
    ambient = strength;
    startRain();
    return () => {
      ambient = 0;
    };
  }, [strength]);
}

export function StormLayer() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const meltRef = useRef<SVGFEDisplacementMapElement>(null);

  useEffect(() => {
    const element = canvasRef.current;
    if (!element) return;
    const resize = () => {
      element.width = window.innerWidth;
      element.height = window.innerHeight;
    };
    resize();
    canvas = element;
    melt = meltRef.current;
    if (ambient) startRain();
    window.addEventListener('resize', resize);
    return () => {
      window.removeEventListener('resize', resize);
      canvas = null;
      melt = null;
    };
  }, []);

  return (
    <>
      <canvas className="storm-layer" ref={canvasRef} aria-hidden="true" />
      <svg className="storm-filter" width="0" height="0" aria-hidden="true">
        <filter id="melt" x="-5%" y="-10%" width="110%" height="150%">
          <feTurbulence type="fractalNoise" baseFrequency=".055 .003" numOctaves="2" seed="4" />
          <feDisplacementMap ref={meltRef} in="SourceGraphic" scale="0" xChannelSelector="A" yChannelSelector="R" />
        </filter>
      </svg>
    </>
  );
}
