import { Fragment, type ReactNode } from 'react';
import { ENTITIES, INLINE_MARKUP } from '../core/converter';

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function highlightPlain(text: string, highlight: string | undefined, keyPrefix: string): ReactNode[] {
  if (!highlight || !highlight.trim()) return [text];
  const pattern = new RegExp(`(${escapeRegExp(highlight.trim())})`, 'gi');
  const parts = text.split(pattern);
  return parts.map((part, index) =>
    index % 2 === 1 ? (
      <mark className="rd-mark" key={`${keyPrefix}-h-${index}`}>
        {part}
      </mark>
    ) : (
      <Fragment key={`${keyPrefix}-t-${index}`}>{part}</Fragment>
    ),
  );
}

function parseInline(
  text: string,
  highlight: string | undefined,
  keyPrefix: string,
): ReactNode[] {
  const pattern = new RegExp(INLINE_MARKUP);
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let index = 0;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(...highlightPlain(text.slice(lastIndex, match.index), highlight, `${keyPrefix}-${index++}`));
    }
    const key = `${keyPrefix}-n-${index++}`;
    const [, tag, tagged, base, reading, bold, italic, code, escaped, entity] = match;
    const inner = (value: string) => parseInline(value, highlight, key);
    if (tag !== undefined) {
      const Tag = tag as 'strong' | 'b' | 'em' | 'i' | 'u' | 'del' | 'sup';
      nodes.push(<Tag key={key}>{inner(tagged)}</Tag>);
    } else if (base !== undefined) {
      nodes.push(<ruby key={key}>{inner(base)}<rt>{reading}</rt></ruby>);
    } else if (bold !== undefined) {
      nodes.push(<strong key={key}>{inner(bold)}</strong>);
    } else if (italic !== undefined) {
      nodes.push(<em key={key}>{inner(italic)}</em>);
    } else if (code !== undefined) {
      nodes.push(<code key={key}>{code}</code>);
    } else if (escaped !== undefined || entity !== undefined) {
      nodes.push(...highlightPlain(escaped ?? ENTITIES[entity], highlight, key));
    } else {
      nodes.push(<br key={key} />);
    }
    lastIndex = pattern.lastIndex;
  }
  if (lastIndex < text.length) {
    nodes.push(...highlightPlain(text.slice(lastIndex), highlight, `${keyPrefix}-tail`));
  }
  return nodes;
}

export function Inline({
  text,
  highlight,
}: {
  text: string;
  highlight?: string;
}) {
  return <>{parseInline(text, highlight, 'i')}</>;
}
