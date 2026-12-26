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
import { Emblem } from './Emblem';
import {
  IconArchive,
  IconArchive as IconArchiveTab,
  IconCheck,
  IconExternal,
  IconInfo,
  IconSliders,
  IconSync,
  IconTrash,
} from './Icons';
import { CloseButton, Modal } from './Modal';

type PrefsTab = 'general' | 'source' | 'data' | 'about';

const TABS: Array<{ id: PrefsTab; label: string; icon: ReactNode }> = [
  { id: 'general', label: '常规', icon: <IconSliders size={16} /> },
  { id: 'source', label: '数据源', icon: <IconSync size={16} /> },
  { id: 'data', label: '本地数据', icon: <IconArchiveTab size={16} /> },
  { id: 'about', label: '关于', icon: <IconInfo size={16} /> },
];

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
      notify(`已移除 ${LANGUAGE_INFO[lang].native} 的本地档案`, 'success');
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
    <Modal onClose={onClose} className="prefs-modal" labelledBy="prefs-title">
      <div className="prefs-modal__inner">
        <header className="sync-head prefs-head">
          <div>
            <span className="modal-kicker">PREFERENCES · SOURCE & LOCAL DATA</span>
            <h2 id="prefs-title">设置</h2>
            <p>调整同步行为、更改数据源，管理本地档案与阅读数据。</p>
          </div>
          <CloseButton onClick={onClose} label="关闭设置" />
        </header>

        <nav className="prefs-tabs" aria-label="设置分类">
          {TABS.map((item) => (
            <button
              key={item.id}
              className={`prefs-tab ${tab === item.id ? 'is-active' : ''}`}
              onClick={() => setTab(item.id)}
              type="button"
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="prefs-body">
          {tab === 'general' && (
            <div className="prefs-pane">
              <section className="prefs-section">
                <h3>更新检查</h3>
                <div className="setting-row setting-row--toggle">
                  <div className="setting-row__text">
                    <span className="setting-row__label">启动时自动检查更新</span>
                    <p className="setting-row__hint">
                      应用打开后会静默读取上游最新提交。发现新档案时会在书架与导航上显示提示，不会自动下载或替换本地内容。
                    </p>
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
                <Field label="自动检查间隔" hint="每次打开某个语种时，距离上次检查超过这个间隔才会发起静默检查。">
                  <select
                    className="ink-select"
                    value={prefs.source.checkIntervalMinutes}
                    onChange={(event) => setSource({ checkIntervalMinutes: Number(event.target.value) })}
                  >
                    <option value={15}>每 15 分钟</option>
                    <option value={30}>每 30 分钟</option>
                    <option value={60}>每 1 小时</option>
                    <option value={180}>每 3 小时</option>
                    <option value={720}>每 12 小时</option>
                  </select>
                </Field>
                <p className="prefs-note">
                  手动同步面板中的「检查更新」不受此间隔限制。未登录 GitHub 时，API 每小时限 60 次请求；
                  正常检查更新只会消耗 1–2 次请求。
                </p>
              </section>

              <section className="prefs-section">
                <h3>当前书架</h3>
                <div className="prefs-language-list">
                  {installed.length === 0 && <p className="settings-empty">书架是空的。关闭设置后前往同步面板拉取档案。</p>}
                  {installed.map((lang) => {
                    const pack = packs[lang]!;
                    return (
                      <div className="prefs-language-row" key={lang}>
                        <div>
                          <strong>{LANGUAGE_INFO[lang].native}</strong>
                          <small>{LANGUAGE_INFO[lang].label} · {pack.chapters.length} 卷 · {pack.origin === 'seed' ? '内置快照' : pack.origin === 'local' ? '本地导入' : 'GitHub'}</small>
                        </div>
                        <code>{pack.commit.sha === 'local' ? 'local' : formatShortSha(pack.commit.sha)}</code>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {tab === 'source' && (
            <div className="prefs-pane">
              <section className="prefs-section">
                <div className="prefs-section__head">
                  <div>
                    <h3>剧情仓库</h3>
                    <p>默认从 Ayanami0312/Reverse1999-Story-Compendium 的 main 分支拉取阅读版 Markdown。</p>
                  </div>
                  <button className="btn btn--small btn--ghost-dark" onClick={resetSource} type="button">
                    恢复默认
                  </button>
                </div>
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
                  <Field label="GitHub API 地址" hint="通常不需要修改。使用 GitHub Enterprise 或反向代理时可填写自己的 API 根地址。">
                    <input
                      className="ink-input"
                      value={prefs.source.apiBase}
                      onChange={(event) => setSource({ apiBase: event.target.value.trim() })}
                      spellCheck={false}
                    />
                  </Field>
                </div>
                <Field
                  label="个人访问令牌（可选）"
                  hint="只需公开仓库读取权限（fine-grained token 的 Contents: Read）。令牌只保存在这台设备的本地存储中，不会随设置导出。"
                >
                  <div className="pref-token">
                    <input
                      className="ink-input"
                      type={showToken ? 'text' : 'password'}
                      value={prefs.source.token}
                      onChange={(event) => setSource({ token: event.target.value.trim() })}
                      placeholder="ghp_… / github_pat_…"
                      spellCheck={false}
                      autoComplete="off"
                    />
                    <button className="btn btn--small btn--ghost-dark" onClick={() => setShowToken((value) => !value)} type="button">
                      {showToken ? '隐藏' : '显示'}
                    </button>
                  </div>
                </Field>
                <Field
                  label="自定义文件镜像模板（可选）"
                  hint={
                    <>
                      依次尝试：此模板 → raw.githubusercontent.com → jsDelivr。可用占位符&nbsp;
                      <code>{'{owner}'}</code> <code>{'{repo}'}</code> <code>{'{ref}'}</code> <code>{'{path}'}</code>。
                      例如 <code>https://ghproxy.net/https://raw.githubusercontent.com/{'{owner}'}/{'{repo}'}/{'{ref}'}/{'{path}'}</code>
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
                <p className="prefs-note">
                  修改数据源后不会自动删除本地档案。下一次「检查更新」会按新的仓库、分支重新比较章节文件。
                  如果新仓库的提交历史不同，同步面板会显示完整的变化列表。
                </p>
              </section>
              <div className="prefs-inline-actions">
                <button
                  className="btn btn--primary"
                  onClick={() => {
                    notify('数据源设置已保存在本机', 'success');
                    onClose();
                  }}
                  type="button"
                >
                  <IconCheck size={16} /> 保存并关闭
                </button>
                <span className="prefs-auto-note">所有修改都会即时保存。</span>
              </div>
            </div>
          )}

          {tab === 'data' && (
            <div className="prefs-pane">
              <section className="prefs-section">
                <h3>本地数据概览</h3>
                <div className="data-counters">
                  <div><b>{counts?.packs ?? Object.keys(packs).length}</b><span>语种档案</span></div>
                  <div><b>{counts?.chapters ?? 0}</b><span>已转换章节</span></div>
                  <div><b>{counts?.progress ?? 0}</b><span>阅读记录</span></div>
                  <div><b>{counts?.bookmarks ?? 0}</b><span>书签</span></div>
                </div>
                <p className="prefs-note">
                  剧情正文、检索索引、阅读进度与书签都保存在当前设备的浏览器 IndexedDB 中。
                  桌面版数据位于应用的用户数据目录。清除应用缓存或更换浏览器会导致这些内容不可见。
                </p>
                <div className="prefs-button-row">
                  <button className="btn btn--small btn--ghost-dark" onClick={exportAllSettings} type="button">
                    导出全部设置
                  </button>
                  <label className="btn btn--small btn--ghost-dark prefs-file-btn">
                    导入设置文件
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
                <p className="prefs-note prefs-note--small">
                  设置文件只包含阅读偏好与数据源地址，不包含 GitHub 令牌；导入时会保留本机已有的令牌。
                </p>
              </section>

              <section className="prefs-section">
                <h3>语种档案</h3>
                {installed.length === 0 ? (
                  <p className="settings-empty">还没有安装任何语种档案。</p>
                ) : (
                  <ul className="data-pack-list">
                    {installed.map((lang) => {
                      const pack = packs[lang]!;
                      const entry = seedIndex?.seeds?.[lang];
                      const removing = confirmRemove === lang;
                      return (
                        <li key={lang}>
                          <div className="data-pack-list__main">
                            <strong>{LANGUAGE_INFO[lang].native}</strong>
                            <small>
                              {pack.chapters.length} 卷 · {pack.origin === 'seed' ? '内置快照' : pack.origin === 'local' ? '本地导入' : 'GitHub 拉取'} ·{' '}
                              {pack.commit.sha === 'local' ? 'local' : formatShortSha(pack.commit.sha)}
                              {entry && pack.commit.sha === entry.commitSha ? ' · 与内置快照同源' : ''}
                            </small>
                          </div>
                          <button
                            className={`btn btn--small ${removing ? 'btn--danger' : 'btn--ghost-dark'}`}
                            onClick={() => void doRemovePack(lang)}
                            onBlur={() => setConfirmRemove((current) => (current === lang ? null : current))}
                            disabled={busy}
                            type="button"
                          >
                            <IconTrash size={14} />
                            {removing ? '再次点击确认移除' : '移除'}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <p className="prefs-note prefs-note--small">
                  移除语种会同时删除该语种的章节、检索索引，以及对应的阅读进度与书签。之后可以重新从 GitHub 拉取，
                  或用同步面板里的「载入内置快照」恢复（如果内置快照可用）。
                </p>
              </section>

              <section className="prefs-section prefs-section--danger">
                <h3>阅读记录</h3>
                <p>清除所有语种的阅读进度、收藏与书签，但保留已下载的剧情档案。</p>
                <button
                  className={`btn btn--small ${confirmClear ? 'btn--danger' : 'btn--ghost-dark'}`}
                  onClick={() => void doClearReaderData()}
                  onBlur={() => setConfirmClear(false)}
                  disabled={busy}
                  type="button"
                >
                  <IconTrash size={14} />
                  {confirmClear ? '再次点击确认清除' : '清除阅读记录与书签'}
                </button>
              </section>
            </div>
          )}

          {tab === 'about' && (
            <div className="prefs-pane prefs-about">
              <div className="prefs-about__brand">
                <Emblem size={64} />
                <div>
                  <span className="modal-kicker">REVERSE: 1999 · STORY READER</span>
                  <h3>暴雨档案</h3>
                  <p>STORM ARCHIVE · v1.0.0</p>
                </div>
              </div>
              <p className="prefs-about__lead">
                一款为《重返未来：1999》制作的剧情查阅器。它从社区维护的剧情文本档案库读取阅读版 Markdown，
                去掉重复的客户端原文、目录与折叠框，重新排版成适合长时间阅读的卷宗；正文与检索索引都保存在本机。
              </p>
              <div className="prefs-about__features">
                <div>
                  <strong>本体与剧情包分离</strong>
                  <span>程序只带一份内置快照；连接 GitHub 后可检查、增量拉取并重新排版更新。</span>
                </div>
                <div>
                  <strong>离线可读</strong>
                  <span>没有网络也能翻阅已入档章节，检索、书签、进度均不需要联网。</span>
                </div>
                <div>
                  <strong>为阅读而做的设置</strong>
                  <span>字体、版心、对白样式、纸面质感、雨声与自动滚动均可调整。</span>
                </div>
              </div>
              <div className="prefs-about__links">
                <a
                  href="https://github.com/Ayanami0312/Reverse1999-Story-Compendium"
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  剧情文本来源：Ayanami0312 / Reverse1999-Story-Compendium <IconExternal size={15} />
                </a>
                <a
                  href={`https://github.com/${prefs.source.owner}/${prefs.source.repo}/tree/${encodeURIComponent(prefs.source.branch)}/readable/story_reader_linked`}
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  当前数据源 · 阅读版目录 <IconExternal size={15} />
                </a>
              </div>
              <p className="prefs-about__legal">
                本应用是非官方、非商业的同人剧情查阅工具，与游戏开发商、发行商及上游整理者均无隶属或合作关系。
                《重返未来：1999》的名称、角色、剧情文本及相关内容的权利归其各自权利人所有。
                若喜欢这些故事，请支持游戏官方版本。上游文本若存在缺漏或错误，欢迎在对应仓库反馈。
              </p>
              <div className="prefs-about__meta">
                <span>Desktop bridge: {window.stormDesktop?.isDesktop ? `Electron · ${window.stormDesktop.platform} · v${window.stormDesktop.version}` : 'Web / PWA'}</span>
                <span>本机语种：{installed.length} / {LANGS.length}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
