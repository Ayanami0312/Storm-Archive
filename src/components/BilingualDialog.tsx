import { useId } from 'react';
import type { Lang, PackManifest } from '../core/types';
import { LANGS, LANGUAGE_INFO } from '../core/types';
import { CloseButton, Modal } from './Modal';

interface BilingualDialogProps {
  packs: Partial<Record<Lang, PackManifest>>;
  lang: Lang;
  chapterId: string;
  compareLang: Lang | null;
  compareEnabled: boolean;
  compareActive: boolean;
  compareMessage: string | null;
  onApply: (lang: Lang) => void;
  onDisable: () => void;
  onChangePrimary: (lang: Lang) => void;
  onClose: () => void;
}

export function BilingualDialog({
  packs,
  lang,
  chapterId,
  compareLang,
  compareEnabled,
  compareActive,
  compareMessage,
  onApply,
  onDisable,
  onChangePrimary,
  onClose,
}: BilingualDialogProps) {
  const primaryId = useId();
  const secondaryId = useId();
  const installed = LANGS.filter((item) => packs[item]);
  const hasChapter = (item: Lang) =>
    Boolean(packs[item]?.chapters.some((chapter) => chapter.id === chapterId));
  const secondaryOptions = installed.filter((item) => item !== lang);
  const availableSecondaries = secondaryOptions.filter(hasChapter);
  const secondaryValue = compareLang && compareLang !== lang ? compareLang : '';
  const currentCompareLabel = compareLang ? LANGUAGE_INFO[compareLang].native : '';
  const primaryLabel = LANGUAGE_INFO[lang].native;

  return (
    <Modal onClose={onClose} className="bilingual-modal" labelledBy="bilingual-title">
      <header className="bilingual-dialog__head">
        <div>
          <h2 id="bilingual-title">双语对照</h2>
          <p>每句原文下方显示对应译文。主语言与对照语言可以随时互换。</p>
        </div>
        <CloseButton onClick={onClose} label="关闭双语对照" />
      </header>

      <div className="bilingual-dialog__body">
        <div className="bilingual-dialog__languages">
          <label className="bilingual-field" htmlFor={primaryId}>
            <span className="bilingual-field__label">
              主语言，在上
            </span>
            <select
              id={primaryId}
              className="ink-select"
              value={lang}
              onChange={(event) => {
                const next = event.target.value as Lang;
                if (next === lang) return;
                onChangePrimary(next);
                onClose();
              }}
            >
              {installed.map((item) => (
                <option key={item} value={item} disabled={!hasChapter(item)}>
                  {LANGUAGE_INFO[item].native}
                  {hasChapter(item) ? '' : '（本卷未收录）'}
                </option>
              ))}
            </select>
          </label>

          <label className="bilingual-field" htmlFor={secondaryId}>
            <span className="bilingual-field__label">
              对照语言，在下
            </span>
            <select
              id={secondaryId}
              className="ink-select"
              data-autofocus
              value={secondaryValue}
              disabled={availableSecondaries.length === 0}
              onChange={(event) => {
                const next = event.target.value as Lang;
                if (next && next !== lang) onApply(next);
              }}
            >
              <option value="">{availableSecondaries.length === 0 ? '暂无可对照语言' : '选择对照语言……'}</option>
              {secondaryOptions.map((item) => (
                <option key={item} value={item} disabled={!hasChapter(item)}>
                  {LANGUAGE_INFO[item].native}
                  {hasChapter(item) ? '' : '（本卷未收录）'}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div
          className={`bilingual-dialog__status ${compareActive ? 'is-active' : ''}`}
          role="status"
        >
          {compareActive && compareLang ? (
            <>
              <strong>正在对照：{primaryLabel}，{LANGUAGE_INFO[compareLang].native}</strong>
              <p>台词上下成组，对不上的单独显示。遇到还没有收录的卷会自动暂停。</p>
            </>
          ) : compareEnabled ? (
            <>
              <strong>对照已开启，但本卷暂时无法显示</strong>
              <p>{compareMessage ?? '所选对照语言与本卷内容暂时无法对齐。'}</p>
            </>
          ) : (
            <>
              <strong>选好对照语言就会开始</strong>
              <p>下一卷会接着对照；对照语言没有收录的卷会自动暂停，之后再恢复。</p>
            </>
          )}
        </div>

        {availableSecondaries.length === 0 && (
          <p className="bilingual-dialog__hint">
            {installed.length < 2
              ? '目前只有一个语种，可以在“同步”里再取回一个。'
              : `已安装的其他语言都还没有收录本卷（${LANGUAGE_INFO[lang].native}），因此暂时不能开启对照。`}
          </p>
        )}

        <p className="bilingual-dialog__note">
          各语种的收录进度不同。每一卷都会先核对两边的幕次，对不上就暂停，不会显示错位的内容。
        </p>
      </div>

      <footer className="bilingual-dialog__foot">
        {compareEnabled ? (
          <button className="btn btn--small btn--ghost-dark" onClick={onDisable} type="button">
            停用双语对照
          </button>
        ) : (
          <span>{installed.length} / {LANGS.length} 个语种在本地</span>
        )}
        <button className="btn btn--small btn--primary" onClick={onClose} type="button">
          完成
        </button>
      </footer>
    </Modal>
  );
}
