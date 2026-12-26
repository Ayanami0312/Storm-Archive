import type { StoryBlock } from '../core/types';
import { Inline } from './Inline';

function isStageLabel(text: string): boolean {
  const value = text.trim();
  if (!value || value.includes('\n')) return false;
  if (/^[A-Z0-9][A-Z0-9 '&:!?.,…·\-–—]{2,48}$/.test(value) && /[A-Z]{2,}/.test(value)) return true;
  if (value.length <= 18 && /[·：]/.test(value) && !/[。！？!?，,；;“”"'（）()]/.test(value)) return true;
  if (/^\d{4}[^\n，。！？!?，,]{1,14}$/.test(value)) return true;
  return false;
}

interface StoryBlocksProps {
  blocks: StoryBlock[];
  highlight?: string;
  /** Original position of the first block when rendering a slice. */
  startIndex?: number;
  /** Prefix used for React keys when several block lists coexist on one page. */
  keyPrefix?: string;
}

export function StoryBlocks({ blocks, highlight, keyPrefix = 'b', startIndex = 0 }: StoryBlocksProps) {
  return (
    <>
      {blocks.map((block, offset) => {
        const index = startIndex + offset;
        const key = `${keyPrefix}-${index}`;
        switch (block.type) {
          case 'dialogue':
            return (
              <p className="block block--dialogue" data-block={index} key={key}>
                <span className="speaker">{block.speaker}</span>
                <span className="dialogue-text">
                  <Inline text={block.text} highlight={highlight} />
                </span>
              </p>
            );
          case 'paragraph':
            return (
              <p
                className={`block block--narration${isStageLabel(block.text) ? ' block--stage' : ''}`}
                data-block={index}
                key={key}
              >
                <Inline text={block.text} highlight={highlight} />
              </p>
            );
          case 'quote':
            return (
              <blockquote className="block block--quote" data-block={index} key={key}>
                {block.label && <span className="quote__label">{block.label}</span>}
                <span className="quote__text">
                  <Inline text={block.text} highlight={highlight} />
                </span>
              </blockquote>
            );
          case 'option':
            return (
              <div className="block block--option" data-block={index} key={key}>
                <span className="option__label">
                  <span className="option__diamond" aria-hidden="true" />
                  {block.label}
                </span>
                <span className="option__text">
                  <Inline text={block.text} highlight={highlight} />
                </span>
              </div>
            );
          case 'titlecard':
            if (!block.text) return null;
            return (
              <div className="block block--titlecard" data-block={index} key={key}>
                <strong className="titlecard__text">
                  <Inline text={block.text} highlight={highlight} />
                </strong>
              </div>
            );
          case 'note':
            return (
              <div className="block block--note" data-block={index} key={key}>
                <span className="note__label">{block.label}</span>
                <div className="note__text">
                  <Inline text={block.text} highlight={highlight} />
                </div>
              </div>
            );
          case 'heading':
            return (
              <h3 className="block block--heading" data-block={index} key={key}>
                <Inline text={block.text} highlight={highlight} />
              </h3>
            );
          case 'list': {
            const ListTag = block.ordered ? 'ol' : 'ul';
            return (
              <ListTag className="block block--list" data-block={index} key={key}>
                {block.items.map((item, itemIndex) => (
                  <li key={`${key}-li-${itemIndex}`}>
                    <Inline text={item} highlight={highlight} />
                  </li>
                ))}
              </ListTag>
            );
          }
          case 'meta':
            return (
              <div className="block block--meta" data-block={index} key={key}>
                <span className="meta__label">{block.label}</span>
                <span className="meta__value">
                  <Inline text={block.value} highlight={highlight} />
                </span>
              </div>
            );
          case 'rule':
            return (
              <div className="block block--rule" data-block={index} key={key} role="separator">
                <span className="rule__line" />
                <span className="rule__diamond" aria-hidden="true" />
                <span className="rule__line" />
              </div>
            );
          default:
            return null;
        }
      })}
    </>
  );
}
