import { Fragment, type ReactNode } from 'react';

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
  const pattern = /\*\*([^*]+)\*\*|\*([^*\n]+)\*|`([^`]+)`|<br\s*\/?>|\r?\n|\\([*_`\\])/gi;
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let index = 0;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(...highlightPlain(text.slice(lastIndex, match.index), highlight, `${keyPrefix}-${index++}`));
    }
    const key = `${keyPrefix}-n-${index++}`;
    if (match[1] !== undefined) {
      nodes.push(
        <strong key={key}>{parseInline(match[1], highlight, key)}</strong>,
      );
    } else if (match[2] !== undefined) {
      nodes.push(<em key={key}>{parseInline(match[2], highlight, key)}</em>);
    } else if (match[3] !== undefined) {
      nodes.push(<code key={key}>{match[3]}</code>);
    } else if (match[4] !== undefined) {
      nodes.push(<br key={key} />);
    } else if (match[5] !== undefined) {
      nodes.push(<br key={key} />);
    } else {
      nodes.push(...highlightPlain(match[0].replace(/^\\/, ''), highlight, key));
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
