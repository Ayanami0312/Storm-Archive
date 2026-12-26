import { useId } from 'react';
import type { Lang, PackManifest } from '../core/types';
import { LANGS, LANGUAGE_INFO } from '../core/types';
import { CloseButton, Modal } from './Modal';
import { IconCheck, IconCompare } from './Icons';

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
          <span className="modal-kicker">PARALLEL READING · 逐句对照</span>
          <h2 id="bilingual-title">双语对照</h2>
          <p>每句原文下方显示对应译文。主语言与对照语言可以随时互换。</p>
        </div>
        <CloseButton onClick={onClose} label="关闭双语对照" />
      </header>

      <div className="bilingual-dialog__body">
        <div className="bilingual-dialog__languages">
          <label className="bilingual-field" htmlFor={primaryId}>
            <span className="bilingual-field__label">
              <i aria-hidden="true">A</i>
              主语言 · 在上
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

          <span className="bilingual-dialog__swap" aria-hidden="true">
            <IconCompare size={20} />
          </span>

          <label className="bilingual-field" htmlFor={secondaryId}>
            <span className="bilingual-field__label">
              <i aria-hidden="true">B</i>
              对照语言 · 在下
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
              <span className="bilingual-dialog__status-icon"><IconCheck size={15} /></span>
              <div>
                <strong>正在对照：{primaryLabel} × {LANGUAGE_INFO[compareLang].native}</strong>
                <p>台词上下成组，未配对的内容单独显示。遇到尚未收录的幕次与卷宗会自动暂停对照。</p>
              </div>
            </>
          ) : compareEnabled ? (
            <>
              <span className="bilingual-dialog__status-icon"><IconCompare size={15} /></span>
              <div>
                <strong>对照已开启，但本卷暂时无法显示</strong>
                <p>{compareMessage ?? '所选对照语言与本卷内容暂时无法对齐。'}</p>
              </div>
            </>
          ) : (
            <>
              <span className="bilingual-dialog__status-icon"><IconCompare size={15} /></span>
              <div>
                <strong>选择右侧语言即可开始对照</strong>
                <p>对照设置会保留到下一卷；如果对照语言尚未收录该卷，阅读器会自动暂时关闭对照并在支持的内容中恢复。</p>
              </div>
            </>
          )}
        </div>

        {availableSecondaries.length === 0 && (
          <p className="bilingual-dialog__hint">
            {installed.length < 2
              ? '目前只安装了当前语言。请先在「同步」中拉取或载入至少一个其他语言包。'
              : `已安装的其他语言都还没有收录本卷（${LANGUAGE_INFO[lang].native}），因此暂时不能开启对照。`}
          </p>
        )}

        <p className="bilingual-dialog__note">
          国服基线进度通常领先于其他语种。应用会逐卷检查对照语言是否收录本卷，以及两边的幕次是否能一一对应；无法对照时只会暂时停用，不会用错位的内容冒充对照。
        </p>
      </div>

      <footer className="bilingual-dialog__foot">
        {compareEnabled ? (
          <button className="btn btn--small btn--ghost-dark" onClick={onDisable} type="button">
            停用双语对照
          </button>
        ) : (
          <span>{installed.length} / {LANGS.length} 个语言包已入档</span>
        )}
        <button className="btn btn--small btn--primary" onClick={onClose} type="button">
          完成
        </button>
      </footer>
    </Modal>
  );
}
