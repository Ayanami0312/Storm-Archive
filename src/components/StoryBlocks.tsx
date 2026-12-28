import type { Lang, StoryBlock } from '../core/types';
import { Inline } from './Inline';

/** Script cues the upstream text leaves in English, in simplified and traditional Chinese. */
const CUES: Record<string, [string, string]> = {
  COMBAT: ['此处有一场战斗', '此處有一場戰鬥'],
  'COMBAT ONLY': ['这一幕只有战斗', '這一幕只有戰鬥'],
  GAMEPLAY: ['此处是一段游玩', '此處是一段遊玩'],
  'GAMEPLAY ONLY': ['这一幕只有游玩', '這一幕只有遊玩'],
  'TALK AGAIN': ['再次交谈', '再次交談'],
  'NEXT SCENE': ['下一场', '下一場'],
  'SUMMONING TUTORIAL': ['召唤教学', '召喚教學'],
  'AFTER SUMMONING': ['召唤之后', '召喚之後'],
  INVESTIGATION: ['调查', '調查'],
};

const cueText = (text: string, lang?: Lang) =>
  lang === 'zh-CN' || lang === 'zh-TW' ? CUES[text.trim()]?.[lang === 'zh-CN' ? 0 : 1] ?? text : text;

function isMarker(block?: StoryBlock): boolean {
  return block?.type === 'titlecard' || (block?.type === 'paragraph' && isStageLabel(block.text));
}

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
  /** Render just this block, still knowing its neighbours. */
  only?: number;
  lang?: Lang;
  /** Prefix used for React keys when several block lists coexist on one page. */
  keyPrefix?: string;
}

export function StoryBlocks({ blocks, highlight, keyPrefix = 'b', only, lang }: StoryBlocksProps) {
  return (
    <>
      {(only === undefined ? blocks : blocks.slice(only, only + 1)).map((block, offset) => {
        const index = offset + (only ?? 0);
        const previous = blocks[index - 1];
        const key = `${keyPrefix}-${index}`;
        switch (block.type) {
          case 'dialogue':
            return (
              <p
                className={`block block--dialogue${previous?.type === 'dialogue' && previous.speaker === block.speaker ? ' is-cont' : ''}`}
                data-block={index}
                key={key}
              >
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
                <Inline text={cueText(block.text, lang)} highlight={highlight} />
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
              <div
                className={`block ${CUES[block.text.trim()] ? 'block--stage' : 'block--titlecard'}`}
                data-block={index}
                key={key}
              >
                <strong className="titlecard__text">
                  <Inline text={cueText(block.text, lang)} highlight={highlight} />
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
              <div
                className={`block block--rule${isMarker(previous) || isMarker(blocks[index + 1]) ? ' is-spare' : ''}`}
                data-block={index}
                key={key}
                role="separator"
              />
            );
          default:
            return null;
        }
      })}
    </>
  );
}
