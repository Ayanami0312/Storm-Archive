import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  clearReaderData,
  countLocalData,
  deletePackData,
} from '../core/db';
import { formatShortSha } from '../core/format';
import {
  saveReaderSettings,
  type ReaderSettings,
} from '../core/preferences';
import { DEFAULT_SOURCE } from '../core/types';
import type { Lang } from '../core/types';
import { LANGS, LANGUAGE_INFO } from '../core/types';
import { useArchive } from '../state/ArchiveContext';
import { useToast } from '../state/ToastContext';
import { navigate } from '../state/useHashRoute';
import { CloseButton, Modal } from './Modal';

type PrefsTab = 'general' | 'source' | 'data' | 'about';

const TABS: Array<{ id: PrefsTab; label: string }> = [
  { id: 'general', label: '常规' },
  { id: 'source', label: '数据源' },
  { id: 'data', label: '本地数据' },
  { id: 'about', label: '关于' },
];

const ORIGIN_LABEL = { seed: '内置快照', local: '本地导入', github: 'GitHub' } as const;

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <label className="pref-field">
      <span className="pref-field__label">{label}</span>
      {children}
      {hint && <span className="pref-field__hint">{hint}</span>}
    </label>
  );
}

export function PrefsDialog({ onClose }: { onClose: () => void }) {
  const {
    prefs,
    updatePrefs,
    packs,
    settings,
    presets,
    replaceSettings,
    resetSettings,
    removePack,
    refreshProgress,
    seedIndex,
    reloadPacks,
  } = useArchive();
  const { notify } = useToast();
  const [tab, setTab] = useState<PrefsTab>('general');
  const [counts, setCounts] = useState<{ packs: number; chapters: number; progress: number; bookmarks: number } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState<Lang | null>(null);
  const [showToken, setShowToken] = useState(false);
  const [busy, setBusy] = useState(false);

  const refreshCounts = useCallback(async () => {
    try {
      setCounts(await countLocalData());
    } catch {
      setCounts(null);
    }
  }, []);

  useEffect(() => {
    void refreshCounts();
  }, [refreshCounts, packs]);

  const installed = LANGS.filter((lang) => Boolean(packs[lang]));

  const setSource = (patch: Partial<typeof prefs.source>) => {
    updatePrefs({ source: { ...prefs.source, ...patch } });
  };

  const resetSource = () => {
    updatePrefs({ source: { ...DEFAULT_SOURCE }, lastChecks: {} });
    notify('已恢复官方默认数据源', 'info');
  };

  const doClearReaderData = async () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    setBusy(true);
    try {
      await clearReaderData();
      await refreshProgress();
      setConfirmClear(false);
      await refreshCounts();
      notify('已清除阅读进度、收藏与书签', 'success');
      onClose();
      navigate('#/');
    } catch {
      notify('清除失败，请稍后再试', 'error');
    } finally {
      setBusy(false);
    }
  };

  const doRemovePack = async (lang: Lang) => {
    if (confirmRemove !== lang) {
      setConfirmRemove(lang);
      return;
    }
    setBusy(true);
    try {
      await deletePackData(lang);
      removePack(lang);
      await refreshProgress();
      setConfirmRemove(null);
      await refreshCounts();
      notify(`已移除 ${LANGUAGE_INFO[lang].native} `, 'success');
      if (!LANGS.some((other) => other !== lang && packs[other])) {
        onClose();
        navigate('#/');
      }
    } catch {
      notify('移除失败，请稍后再试', 'error');
    } finally {
      setBusy(false);
    }
  };

  const exportAllSettings = () => {
    const payload = {
      app: 'storm-archive',
      version: 1,
      exportedAt: new Date().toISOString(),
      reading: settings,
      presets,
      source: { ...prefs.source, token: '' },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'storm-archive-preferences.json';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    notify('设置已导出（不包含访问令牌）', 'success');
  };

  const importAllSettings = async (file: File) => {
    try {
      const data = JSON.parse(await file.text());
      if (data?.reading && typeof data.reading === 'object') {
        replaceSettings({ ...(data.reading as ReaderSettings) });
        saveReaderSettings(data.reading as ReaderSettings);
      }
      if (data?.source && typeof data.source === 'object') {
        updatePrefs({
          source: {
            ...prefs.source,
            ...data.source,
            token: prefs.source.token,
          },
        });
      }
      notify('设置已导入（访问令牌保持不变）', 'success');
    } catch {
      notify('无法读取这份设置文件', 'error');
    }
  };

  return (
    <Modal onClose={onClose} className="sheet prefs-modal" labelledBy="prefs-title">
      <CloseButton onClick={onClose} label="关闭设置" />
      <header className="prefs-side">
        <h2 id="prefs-title">设置</h2>
        <nav className="prefs-tabs" aria-label="设置分类">
          {TABS.map((item) => (
            <button
              key={item.id}
              className={`prefs-tab ${tab === item.id ? 'is-active' : ''}`}
              onClick={() => setTab(item.id)}
              aria-current={tab === item.id ? 'page' : undefined}
              type="button"
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      <div className="prefs-body" key={tab}>
        {tab === 'general' && (
          <>
            <section className="prefs-section">
              <h3>检查更新</h3>
              <div className="setting-row setting-row--toggle">
                <div className="setting-row__text">
                  <span className="setting-row__label">启动时自动检查</span>
                  <p className="setting-row__hint">有更新时“同步”旁边会亮起红点，不会自动下载。</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs.source.autoCheck}
                  aria-label="启动时自动检查更新"
                  className={`ink-switch ${prefs.source.autoCheck ? 'is-on' : ''}`}
                  onClick={() => setSource({ autoCheck: !prefs.source.autoCheck })}
                >
                  <span className="ink-switch__thumb" />
                </button>
              </div>
              <label className="setting-row setting-row--toggle">
                <span className="setting-row__text">
                  <span className="setting-row__label">两次检查至少相隔</span>
                  <span className="setting-row__hint">在“同步”里手动检查不受限制。</span>
                </span>
                <select
                  className="ink-select"
                  value={prefs.source.checkIntervalMinutes}
                  onChange={(event) => setSource({ checkIntervalMinutes: Number(event.target.value) })}
                >
                  <option value={15}>15 分钟</option>
                  <option value={30}>30 分钟</option>
                  <option value={60}>1 小时</option>
                  <option value={180}>3 小时</option>
                  <option value={720}>12 小时</option>
                </select>
              </label>
              <p className="prefs-note">
                检查一次通常用掉 1–2 次 GitHub 请求；未登录时每小时限 60 次。
              </p>
            </section>

            <section className="prefs-section">
              <h3>当前书架</h3>
              {installed.length === 0 ? (
                <p className="prefs-note">书架是空的，可以在“同步”里取回剧情。</p>
              ) : (
                <ul className="prefs-list">
                  {installed.map((lang) => {
                    const pack = packs[lang]!;
                    return (
                      <li key={lang}>
                        <strong>{LANGUAGE_INFO[lang].native}</strong>
                        <span>{pack.chapters.length} 卷，{ORIGIN_LABEL[pack.origin]}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </>
        )}

        {tab === 'source' && (
          <section className="prefs-section">
            <h3>剧情仓库</h3>
            <p>改动会立即保存，不会删除本地内容。下一次检查更新时，按新的仓库和分支重新比较。</p>
            <div className="pref-grid">
              <Field label="仓库所有者">
                <input
                  className="ink-input"
                  value={prefs.source.owner}
                  onChange={(event) => setSource({ owner: event.target.value.trim() })}
                  spellCheck={false}
                />
              </Field>
              <Field label="仓库名">
                <input
                  className="ink-input"
                  value={prefs.source.repo}
                  onChange={(event) => setSource({ repo: event.target.value.trim() })}
                  spellCheck={false}
                />
              </Field>
              <Field label="分支">
                <input
                  className="ink-input"
                  value={prefs.source.branch}
                  onChange={(event) => setSource({ branch: event.target.value.trim() })}
                  spellCheck={false}
                />
              </Field>
              <Field label="GitHub API 地址" hint="使用 GitHub Enterprise 或反向代理时才需要改。">
                <input
                  className="ink-input"
                  value={prefs.source.apiBase}
                  onChange={(event) => setSource({ apiBase: event.target.value.trim() })}
                  spellCheck={false}
                />
              </Field>
            </div>
            <Field
              label="个人访问令牌，可以不填"
              hint="填了可以提高请求次数的上限，只需要公开仓库的读取权限（fine-grained token 的 Contents: Read）。令牌只保存在这台设备上，不会随设置导出。"
            >
              <span className="pref-token">
                <input
                  className="ink-input"
                  type={showToken ? 'text' : 'password'}
                  value={prefs.source.token}
                  onChange={(event) => setSource({ token: event.target.value.trim() })}
                  placeholder="ghp_… / github_pat_…"
                  spellCheck={false}
                  autoComplete="off"
                />
                <button className="plain-btn" onClick={() => setShowToken((value) => !value)} type="button">
                  {showToken ? '隐藏' : '显示'}
                </button>
              </span>
            </Field>
            <Field
              label="文件镜像地址，可以不填"
              hint={
                <>
                  先试这个地址，再试 raw.githubusercontent.com 和 jsDelivr。可以使用 <code>{'{owner}'}</code> <code>{'{repo}'}</code>{' '}
                  <code>{'{ref}'}</code> <code>{'{path}'}</code> 四个占位符，例如{' '}
                  <code>https://ghproxy.net/https://raw.githubusercontent.com/{'{owner}'}/{'{repo}'}/{'{ref}'}/{'{path}'}</code>
                </>
              }
            >
              <input
                className="ink-input"
                value={prefs.source.mirrorTemplate}
                onChange={(event) => setSource({ mirrorTemplate: event.target.value.trim() })}
                placeholder="https://…/{owner}/{repo}/{ref}/{path}"
                spellCheck={false}
              />
            </Field>
            <div className="prefs-actions">
              <button className="btn btn--ghost-dark" onClick={resetSource} type="button">恢复默认数据源</button>
            </div>
          </section>
        )}

        {tab === 'data' && (
          <>
            <section className="prefs-section">
              <h3>这台设备上</h3>
              <dl className="data-counters">
                <div><dt>语种</dt><dd>{counts?.packs ?? Object.keys(packs).length}</dd></div>
                <div><dt>剧情卷数</dt><dd>{counts?.chapters ?? 0}</dd></div>
                <div><dt>阅读记录</dt><dd>{counts?.progress ?? 0}</dd></div>
                <div><dt>书签</dt><dd>{counts?.bookmarks ?? 0}</dd></div>
              </dl>
              <p className="prefs-note">
                剧情、检索索引、进度和书签都只保存在这里。网页版换浏览器或清除网站数据后，就看不到它们了。
              </p>
            </section>

            <section className="prefs-section">
              <h3>已取回的语种</h3>
              {installed.length === 0 ? (
                <p className="prefs-note">还没有取回任何语种。</p>
              ) : (
                <ul className="prefs-list">
                  {installed.map((lang) => {
                    const pack = packs[lang]!;
                    const entry = seedIndex?.seeds?.[lang];
                    const removing = confirmRemove === lang;
                    return (
                      <li key={lang}>
                        <div>
                          <strong>{LANGUAGE_INFO[lang].native}</strong>
                          <span>
                            {pack.chapters.length} 卷，{ORIGIN_LABEL[pack.origin]}
                            {pack.commit.sha !== 'local' && `，提交 ${formatShortSha(pack.commit.sha)}`}
                            {entry && pack.commit.sha === entry.commitSha && pack.origin !== 'seed' ? '，与内置快照相同' : ''}
                          </span>
                        </div>
                        <button
                          className={`btn ${removing ? 'btn--danger' : 'btn--ghost-dark'}`}
                          onClick={() => void doRemovePack(lang)}
                          onBlur={() => setConfirmRemove((current) => (current === lang ? null : current))}
                          disabled={busy}
                          type="button"
                        >
                          {removing ? '再点一次，确认移除' : '移除'}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              <p className="prefs-note">
                移除语种时，它的阅读进度和书签也会一起删除。剧情之后可以在“同步”里重新取回。
              </p>
            </section>

            <section className="prefs-section">
              <h3>阅读记录</h3>
              <p>清除所有语种的阅读进度、收藏和书签，已取回的剧情会保留。</p>
              <div className="prefs-actions">
                <button
                  className={`btn ${confirmClear ? 'btn--danger' : 'btn--ghost-dark'}`}
                  onClick={() => void doClearReaderData()}
                  onBlur={() => setConfirmClear(false)}
                  disabled={busy}
                  type="button"
                >
                  {confirmClear ? '再点一次，确认清除' : '清除阅读记录与书签'}
                </button>
              </div>
            </section>

            <section className="prefs-section">
              <h3>设置文件</h3>
              <p>包含阅读设置与数据源地址，不包含 GitHub 令牌。</p>
              <div className="prefs-actions">
                <button className="btn btn--ghost-dark" onClick={exportAllSettings} type="button">导出设置</button>
                <label className="btn btn--ghost-dark">
                  导入设置
                  <input
                    type="file"
                    accept="application/json,.json"
                    hidden
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = '';
                      if (file) void importAllSettings(file);
                    }}
                  />
                </label>
              </div>
            </section>
          </>
        )}

        {tab === 'about' && (
          <section className="prefs-section prefs-about">
            <h3>暴雨档案</h3>
            <p className="prefs-about__version">
              STORM ARCHIVE · v1.0.0，{window.stormDesktop?.isDesktop ? '桌面版' : '网页版'}
            </p>
            <p>
              为《重返未来：1999》做的剧情查阅器。剧情来自社区整理的文本仓库，去掉重复的原文和目录后重新排版。
              程序自带一份快照，联网后只取回有变化的卷；阅读、检索、书签和进度都不需要联网。
            </p>
            <p className="prefs-about__links">
              <a href="https://github.com/Ayanami0312/Reverse1999-Story-Compendium" target="_blank" rel="noreferrer noopener">
                剧情文本来源
              </a>
              <a
                href={`https://github.com/${prefs.source.owner}/${prefs.source.repo}/tree/${encodeURIComponent(prefs.source.branch)}/readable/story_reader_linked`}
                target="_blank"
                rel="noreferrer noopener"
              >
                当前数据源
              </a>
            </p>
            <p className="prefs-note">
              本应用是非官方、非商业的同人作品，与游戏开发商、发行商及上游整理者均无隶属或合作关系。
              书架海报取自游戏美术，版权归深蓝互动所有；《重返未来：1999》的名称、角色、剧情文本及相关内容的权利归其各自权利人所有。
              喜欢这些故事的话，请支持游戏官方版本。文本有缺漏或错误，可以到来源仓库反馈。
            </p>
          </section>
        )}
      </div>
    </Modal>
  );
}
