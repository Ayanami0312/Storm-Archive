import { useEffect, useState } from 'react';
import type { Lang } from '../core/types';
import { LANGS } from '../core/types';

export type Route =
  | { page: 'library' }
  | { page: 'log' }
  | {
      page: 'read';
      lang: Lang;
      chapterId: string;
      ep: string | null;
      block: number | null;
      q: string | null;
      jumpKey: string;
    };

export function readRoute(
  lang: Lang,
  chapterId: string,
  options: { ep?: string | null; block?: number | null; q?: string | null } = {},
): string {
  const params = new URLSearchParams();
  if (options.ep) params.set('ep', options.ep);
  if (typeof options.block === 'number') params.set('block', String(options.block));
  if (options.q) params.set('q', options.q);
  const suffix = params.toString() ? `?${params.toString()}` : '';
  return `#/read/${encodeURIComponent(lang)}/${encodeURIComponent(chapterId)}${suffix}`;
}

export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#\/?/, '');
  if (!raw) return { page: 'library' };
  const [pathPart, queryPart = ''] = raw.split('?');
  const segments = pathPart.split('/').filter(Boolean).map((segment) => {
    try {
      return decodeURIComponent(segment);
    } catch {
      return segment;
    }
  });
  if (segments[0] === 'log') return { page: 'log' };
  if (segments[0] === 'read' && segments[1] && segments[2]) {
    const lang = LANGS.includes(segments[1] as Lang) ? (segments[1] as Lang) : null;
    if (!lang) return { page: 'library' };
    const params = new URLSearchParams(queryPart);
    const ep = params.get('ep');
    const blockRaw = params.get('block');
    const block = blockRaw !== null && /^\d+$/.test(blockRaw) ? Number(blockRaw) : null;
    return {
      page: 'read',
      lang,
      chapterId: segments[2],
      ep,
      block,
      q: params.get('q'),
      jumpKey: `${lang}:${segments[2]}:${ep ?? ''}:${block ?? ''}:${params.get('q') ?? ''}`,
    };
  }
  return { page: 'library' };
}

export function navigate(hash: string): void {
  if (window.location.hash === hash) {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = hash;
  }
}

export function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
