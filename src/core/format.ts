import type { CategoryId, Lang } from './types';

const CATEGORY_CLASS: Record<CategoryId, string> = {
  mainline: 'mainline',
  activity: 'activity',
  character: 'character',
  anecdote: 'anecdote',
  other: 'other',
  trails: 'trails',
};

export function categoryClass(category: CategoryId): string {
  return `cat-${CATEGORY_CLASS[category]}`;
}

export function formatDate(iso: string | number | Date, withYear = true): string {
  const date = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  return withYear ? `${year} 年 ${month} 月 ${day} 日` : `${month} 月 ${day} 日`;
}

export function formatDateTime(iso: string | number | Date): string {
  const date = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${formatDate(date)} ${hours}:${minutes}`;
}

export function formatShortDate(iso: string | number | Date): string {
  const date = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}.${month}.${day}`;
}

export function formatCompactNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  if (value >= 100_000_000) return `${(value / 100_000_000).toFixed(1).replace(/\.0$/, '')} 亿`;
  if (value >= 10_000) return `${(value / 10_000).toFixed(1).replace(/\.0$/, '')} 万`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, '')} 千`;
  return String(value);
}

export function readingMinutes(charCount: number, lang: Lang): number {
  const perMinute = lang === 'en' ? 800 : 420;
  return Math.max(1, Math.round(charCount / perMinute));
}

export function formatRelativeTime(timestamp: number): string {
  const delta = Date.now() - timestamp;
  if (delta < 60_000) return '刚刚';
  if (delta < 3_600_000) return `${Math.floor(delta / 60_000)} 分钟前`;
  if (delta < 86_400_000) return `${Math.floor(delta / 3_600_000)} 小时前`;
  if (delta < 86_400_000 * 7) return `${Math.floor(delta / 86_400_000)} 天前`;
  return formatShortDate(timestamp);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function shorten(text: string, length = 120): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > length ? `${clean.slice(0, length - 1)}…` : clean;
}

export function sanitizeFileName(name: string): string {
  return name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/\s+/g, ' ').trim().slice(0, 120) || 'untitled';
}

export function formatShortSha(sha: string): string {
  return sha ? sha.slice(0, 7) : 'unknown';
}

export function languageIsCjk(lang: Lang): boolean {
  return lang !== 'en';
}
