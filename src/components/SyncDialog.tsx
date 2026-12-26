import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import JSZip from 'jszip';
import {
  getChaptersForLang,
} from '../core/db';
import {
  categoryClass,
  formatDate,
  formatDateTime,
  formatShortSha,
} from '../core/format';
import {
  describeGithubError,
  progressLabel,
} from '../core/github';
import {
  checkLanguageUpdate,
  importLocalSource,
  installSeedPack,
  pullLanguagePack,
  type RawLocalFile,
} from '../core/packs';
import type {
  ChangeItem,
  CheckResult,
  Lang,
  PullProgress,
} from '../core/types';
import { CATEGORY_IDS, CATEGORY_INFO, LANGS, LANGUAGE_INFO } from '../core/types';
import { useArchive } from '../state/ArchiveContext';
import { useToast } from '../state/ToastContext';
import {
  IconArrowRight,
  IconArrowUpRight,
  IconCheck,
  IconDownload,
  IconFolder,
  IconSliders,
  IconSparkle,
  IconSync,
} from './Icons';
import { CloseButton, Modal } from './Modal';

type Phase = 'idle' | 'checking' | 'checked' | 'pulling' | 'success' | 'error';

interface SuccessInfo {
  kind: 'github' | 'local' | 'seed';
  chapters: number;
  added: number;
  updated: number;
  removed: number;
  commit: string;
  firstInstall?: boolean;
}

interface SyncDialogProps {
  onClose: () => void;
  initialLang?: Lang;
  onOpenPrefs?: () => void;
}

function CommitCard({
  label,
  sublabel,
  commit,
  emptyText,
  tone = 'local',
}: {
  label: string;
  sublabel: string;
  commit: { sha: string; message: string; author: string; date: string; url: string } | null;
  emptyText: string;
  tone?: 'local' | 'remote';
}) {
  return (
    <div className={`commit-card commit-card--${tone} ${commit ? '' : 'is-empty'}`}>
      <div className="commit-card__head">
        <span>{label}</span>
        <small>{sublabel}</small>
      </div>
      {commit ? (
        <>
          <div className="commit-card__sha">
            <span>{commit.sha === 'local' ? 'LOCAL' : formatShortSha(commit.sha)}</span>
            {commit.url && commit.sha !== 'local' && (
              <a href={commit.url} target="_blank" rel="noreferrer noopener" title="在 GitHub 查看这次提交">
                <IconArrowUpRight size={14} />
              </a>
            )}
          </div>
          <p className="commit-card__message">{commit.message}</p>
          <p className="commit-card__meta">{commit.author} · {formatDate(commit.date, true)}</p>
        </>
      ) : (
        <div className="commit-card__empty">
          <span className="commit-card__empty-line" />
          <p>{emptyText}</p>
        </div>
      )}
    </div>
  );
}

function ChangeGroup({
  label,
  mark,
  items,
  tone,
}: {
  label: string;
  mark: string;
  items: ChangeItem[];
  tone: 'added' | 'updated' | 'removed';
}) {
  if (items.length === 0) return null;
  const preview = items.slice(0, 8);
  return (
    <div className={`change-group change-group--${tone}`}>
      <div className="change-group__head">
        <span className="change-group__mark">{mark}</span>
        <span>{label}</span>
        <b>{items.length}</b>
      </div>
      <ul>
        {preview.map((item) => (
          <li key={item.id}>
            <span className={`change-group__cat ${categoryClass(item.category)}`}>{CATEGORY_INFO[item.category].label}</span>
            <span className="change-group__title">{item.title}</span>
          </li>
        ))}
        {items.length > preview.length && (
          <li className="change-group__more">还有 {items.length - preview.length} 卷……</li>
        )}
      </ul>
    </div>
  );
}

export function SyncDialog({ onClose, initialLang, onOpenPrefs }: SyncDialogProps) {
  const {
    packs,
    activeLang,
    updates,
    prefs,
    seedIndex,
    setPackManifest,
    clearUpdateResult,
    setUpdateResult,
    updatePrefs,
  } = useArchive();
  const { notify } = useToast();

  const [selectedLang, setSelectedLang] = useState<Lang>(
    initialLang && LANGS.includes(initialLang) ? initialLang : activeLang,
  );
  const [check, setCheck] = useState<CheckResult | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<PullProgress | null>(null);
  const [successInfo, setSuccessInfo] = useState<SuccessInfo | null>(null);
  const [exporting, setExporting] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const operationRef = useRef(0);

  const localPack = packs[selectedLang];
  const languageInfo = LANGUAGE_INFO[selectedLang];
  const isBusy = phase === 'checking' || phase === 'pulling';
  const seedEntry = seedIndex?.seeds?.[selectedLang];
  const localUpdate = updates[selectedLang];
  const runningRef = useRef(false);

  const source = prefs.source;

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const runCheck = useCallback(
    async (lang: Lang) => {
      const currentPack = packs[lang];
      if (!currentPack) return;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const op = ++operationRef.current;
      setPhase('checking');
      setError(null);
      setProgress(null);
      setSuccessInfo(null);
      try {
        const result = await checkLanguageUpdate(lang, source, currentPack, {
          signal: controller.signal,
        });
        if (op !== operationRef.current || controller.signal.aborted) return;
        setCheck(result);
        setUpdateResult(result);
        setPhase('checked');
      } catch (err) {
        if (controller.signal.aborted || op !== operationRef.current) return;
        setPhase('error');
        setError(describeGithubError(err));
      }
    },
    [packs, setUpdateResult, source],
  );

  useEffect(() => {
    runningRef.current = false;
    abortRef.current?.abort();
    abortRef.current = null;
    operationRef.current += 1;
    setSuccessInfo(null);
    setProgress(null);
    setError(null);
    setPhase('idle');
    const cached = updates[selectedLang] ?? null;
    setCheck(cached);
    if (packs[selectedLang] && !cached) {
      void runCheck(selectedLang);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLang]);

  const runPull = useCallback(async () => {
    if (isBusy) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const op = ++operationRef.current;
    setPhase('pulling');
    setError(null);
    setSuccessInfo(null);
    setProgress({ phase: 'commit', current: 0, total: 1, label: '读取时间线' });
    try {
      const wasInstalled = Boolean(packs[selectedLang]);
      const result = await pullLanguagePack(selectedLang, source, {
        signal: controller.signal,
        local: packs[selectedLang] ?? null,
        onProgress: (value) => {
          if (op === operationRef.current) setProgress(value);
        },
      });
      if (op !== operationRef.current || controller.signal.aborted) return;
      setPackManifest(result.manifest);
      clearUpdateResult(selectedLang);
      updatePrefs({
        activeLang: selectedLang,
        lastChecks: { ...prefs.lastChecks, [selectedLang]: Date.now() },
      });
      setCheck(null);
      setSuccessInfo({
        kind: 'github',
        chapters: result.manifest.chapters.length,
        added: result.added.length,
        updated: result.updated.length,
        removed: result.removed.length,
        commit: result.manifest.commit.sha,
        firstInstall: !wasInstalled,
      });
      setPhase('success');
      notify('剧情档案已更新并重新排版', 'success');
    } catch (err) {
      if (controller.signal.aborted || op !== operationRef.current) return;
      setPhase('error');
      setError(describeGithubError(err));
    }
  }, [
    clearUpdateResult,
    isBusy,
    notify,
    packs,
    prefs.lastChecks,
    selectedLang,
    setPackManifest,
    source,
    updatePrefs,
  ]);

  const runSeed = useCallback(async () => {
    if (isBusy) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const op = ++operationRef.current;
    setPhase('pulling');
    setError(null);
    setSuccessInfo(null);
    setProgress({ phase: 'download', current: 0, total: 1, label: '解封内置快照' });
    try {
      const manifest = await installSeedPack(selectedLang, {
        force: false,
        index: seedIndex,
        signal: controller.signal,
      });
      if (!manifest) throw new Error('没有找到这个语种的内置快照');
      if (op !== operationRef.current || controller.signal.aborted) return;
      setPackManifest(manifest);
      clearUpdateResult(selectedLang);
      updatePrefs({
        activeLang: selectedLang,
        lastChecks: { ...prefs.lastChecks, [selectedLang]: Date.now() },
      });
      setSuccessInfo({
        kind: 'seed',
        chapters: manifest.chapters.length,
        added: 0,
        updated: 0,
        removed: 0,
        commit: manifest.commit.sha,
      });
      setPhase('success');
      notify(`${languageInfo.native} 内置快照已载入`, 'success');
    } catch (err) {
      if (controller.signal.aborted || op !== operationRef.current) return;
      setPhase('error');
      setError(err instanceof Error ? err.message : '内置快照载入失败');
    }
  }, [
    clearUpdateResult,
    isBusy,
    languageInfo.native,
    notify,
    prefs.lastChecks,
    selectedLang,
    seedIndex,
    setPackManifest,
    updatePrefs,
  ]);

  const runLocalImport = useCallback(
    async (files: FileList | File[]) => {
      if (isBusy) return;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const op = ++operationRef.current;
      setPhase('pulling');
      setError(null);
      setSuccessInfo(null);
      setProgress({ phase: 'download', current: 0, total: 1, label: '读取本地源目录' });
      try {
        const langLower = selectedLang.toLowerCase();
        const selected = Array.from(files).filter((file) => {
          const relative = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
          const normalized = relative.replace(/\\/g, '/').toLowerCase();
          if (!normalized.endsWith('.md')) return false;
          return normalized.startsWith(`${langLower}/`) || normalized.includes(`/${langLower}/`);
        });
        if (selected.length === 0) {
          throw new Error(
            `所选文件夹中找不到 ${selectedLang}/README.md。请选择 read/${selectedLang} 文件夹，或整个上游仓库根目录。`,
          );
        }
        const rawFiles: RawLocalFile[] = [];
        for (const file of selected) {
          if (controller.signal.aborted) return;
          rawFiles.push({
            path:
              (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name,
            text: await file.text(),
          });
        }
        const result = await importLocalSource(selectedLang, source, rawFiles, {
          signal: controller.signal,
          onProgress: (value) => {
            if (op === operationRef.current) setProgress(value);
          },
        });
        if (op !== operationRef.current || controller.signal.aborted) return;
        setPackManifest(result.manifest);
        clearUpdateResult(selectedLang);
        updatePrefs({
          activeLang: selectedLang,
          lastChecks: { ...prefs.lastChecks, [selectedLang]: Date.now() },
        });
        setCheck(null);
        setSuccessInfo({
          kind: 'local',
          chapters: result.manifest.chapters.length,
          added: result.added.length,
          updated: 0,
          removed: result.removed.length,
          commit: 'local',
        });
        setPhase('success');
        notify('已从本地源文件夹重新建档', 'success');
      } catch (err) {
        if (controller.signal.aborted || op !== operationRef.current) return;
        setPhase('error');
        setError(err instanceof Error ? err.message : '本地源文件夹导入失败');
      }
    },
    [
      clearUpdateResult,
      isBusy,
      notify,
      prefs.lastChecks,
      selectedLang,
      setPackManifest,
      source,
      updatePrefs,
    ],
  );

  const chooseFolder = () => {
    const input = folderRef.current;
    if (!input) return;
    input.setAttribute('webkitdirectory', '');
    input.setAttribute('directory', '');
    input.value = '';
    input.click();
  };

  const onFolderChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && files.length > 0) void runLocalImport(files);
    event.target.value = '';
  };

  const exportPack = useCallback(async () => {
    if (!localPack || exporting) return;
    setExporting(true);
    try {
      const zip = new JSZip();
      const root = `暴雨档案-${languageInfo.native}`;
      const chapters = await getChaptersForLang(selectedLang);
      const byCategory = new Map<string, typeof localPack.chapters>();
      for (const category of CATEGORY_IDS) {
        byCategory.set(
          category,
          localPack.chapters.filter((chapter) => chapter.category === category),
        );
      }
      for (const chapter of localPack.chapters) {
        const stored = chapters.find((item) => item.chapterId === chapter.id);
        if (!stored) continue;
        const fileName = `${chapter.id}-${chapter.title.replace(/[\\/:*?"<>|]/g, '_')}.md`;
        zip.file(`${root}/${chapter.category}/${fileName}`, stored.markdown);
      }
      const readmeLines: string[] = [
        `# 暴雨档案 · ${languageInfo.native}`,
        '',
        `- 上游仓库：${localPack.source.owner}/${localPack.source.repo}`,
        `- 上游提交：\`${localPack.commit.sha}\``,
        `- 导出时间：${formatDateTime(new Date())}`,
        `- 章节数量：${localPack.chapters.length}`,
        '',
        '本目录中的 Markdown 已将上游阅读版整理为简洁排版，移除了重复的客户端原文、导航块与折叠异文。',
        '',
      ];
      for (const category of CATEGORY_IDS) {
        const items = byCategory.get(category) ?? [];
        if (items.length === 0) continue;
        readmeLines.push(`## ${CATEGORY_INFO[category].label} / ${CATEGORY_INFO[category].en}`, '');
        for (const chapter of items) {
          const fileName = `${chapter.id}-${chapter.title.replace(/[\\/:*?"<>|]/g, '_')}.md`;
          readmeLines.push(`- [${chapter.id} · ${chapter.title}](<${category}/${fileName}>)`);
        }
        readmeLines.push('');
      }
      zip.file(`${root}/README.md`, readmeLines.join('\n'));
      zip.file(`${root}/manifest.json`, JSON.stringify(localPack, null, 2));
      const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `暴雨档案-${selectedLang}-${localPack.commit.sha === 'local' ? 'local' : formatShortSha(localPack.commit.sha)}.zip`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 3000);
      notify('已导出简洁 Markdown 剧情包', 'success');
    } catch (err) {
      notify(`导出失败：${err instanceof Error ? err.message : '未知错误'}`, 'error');
    } finally {
      setExporting(false);
    }
  }, [exporting, languageInfo.native, localPack, notify, selectedLang]);

  const closeDialog = () => {
    abortRef.current?.abort();
    onClose();
  };

  const progressPercent = (() => {
    if (!progress) return 0;
    if (progress.phase === 'download' && progress.total > 0) {
      return Math.max(2, Math.min(100, (progress.current / progress.total) * 100));
    }
    if (progress.phase === 'tree' || progress.phase === 'readme') return 22;
    if (progress.phase === 'commit') return 8;
    if (progress.phase === 'convert') return 88;
    if (progress.phase === 'save') return 95;
    if (progress.phase === 'done') return 100;
    return 12;
  })();
  const progressIndeterminate =
    phase === 'pulling' && (!progress || (progress.phase !== 'download' && progress.phase !== 'done'));

  const showUpdate = Boolean(check?.hasUpdate);
  const changeCount = check ? check.added.length + check.updated.length + check.removed.length : 0;
  const statusPill = phase === 'pulling'
    ? '同步中'
    : successInfo
      ? '已封存'
      : localPack
        ? check?.hasUpdate
          ? '可更新'
          : phase === 'checked'
            ? '已校准'
            : phase === 'checking'
              ? '校准中'
              : '已入档'
        : '未入档';

  const primaryLabel = (() => {
    if (!localPack) return `从 GitHub 拉取 ${languageInfo.native}`;
    if (showUpdate) {
      if (phase === 'pulling') return '正在拉取……';
      return changeCount > 0 ? '拉取更新并重新排版' : '同步档案记录';
    }
    return phase === 'checking' ? '正在检查更新……' : '重新检查更新';
  })();

  const primaryAction = () => {
    if (isBusy) return;
    if (!localPack || showUpdate) void runPull();
    else void runCheck(selectedLang);
  };

  const primaryIcon = !localPack || showUpdate ? <IconDownload size={16} /> : <IconSync size={16} />;

  return (
    <Modal onClose={closeDialog} className="sync-modal" labelledBy="sync-title" locked={phase === 'pulling'}>
      <div className="sync-modal__inner">
        <header className="sync-head">
          <div>
            <span className="modal-kicker">TIMELINE CALIBRATION · 时间线校准</span>
            <h2 id="sync-title">档案同步</h2>
            <p>连接上游剧情仓库，检测更新并重新整理为简洁 Markdown。已下载的档案离线可读。</p>
          </div>
          <CloseButton onClick={closeDialog} label="关闭同步面板" />
        </header>

        <div className="sync-body">
          <aside className="sync-langs" aria-label="选择语种">
            <span className="sync-langs__label">语种档案 / LANGUAGES</span>
            <div className="sync-langs__list">
              {LANGS.map((lang) => {
                const pack = packs[lang];
                const info = LANGUAGE_INFO[lang];
                const badgeUpdate = updates[lang]?.hasUpdate;
                return (
                  <button
                    key={lang}
                    className={`sync-lang ${selectedLang === lang ? 'is-active' : ''} ${pack ? '' : 'is-missing'}`}
                    onClick={() => setSelectedLang(lang)}
                    disabled={phase === 'pulling'}
                    type="button"
                  >
                    <span className="sync-lang__main">
                      <b>{info.native}</b>
                      <small>{info.label} · {info.htmlLang}</small>
                    </span>
                    <span className="sync-lang__side">
                      {pack ? (
                        <>
                          <em>{pack.chapters.length} 卷</em>
                          {badgeUpdate && <i className="sync-lang__dot" title="有可用更新" />}
                        </>
                      ) : (
                        <em>{seedIndex?.seeds?.[lang] ? '可拉取 · 有内置' : '未入档'}</em>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="sync-langs__note">
              <IconSparkle size={14} />
              <p>国服与国际服进度不同，每个语种按上游各自的版本基线收录。</p>
            </div>
          </aside>

          <section className="sync-main">
            <div className="sync-main__head">
              <div>
                <span className="sync-main__lang">{languageInfo.htmlLang.toUpperCase()} · {languageInfo.label}</span>
                <h3>{languageInfo.native}</h3>
              </div>
              <span className={`sync-status sync-status--${phase}`}>
                <i />
                {statusPill}
              </span>
            </div>

            <div className="commit-compare">
              <CommitCard
                label="当前档案"
                sublabel="LOCAL"
                commit={localPack ? localPack.commit : null}
                emptyText="这个语种还没有入档。"
                tone="local"
              />
              <span className="commit-compare__arrow" aria-hidden="true">
                <IconArrowRight size={18} />
              </span>
              <CommitCard
                label="上游时间线"
                sublabel="UPSTREAM"
                commit={check?.remoteCommit ?? (phase === 'success' ? localPack?.commit ?? null : null)}
                emptyText={phase === 'checking' ? '正在读取上游时间线……' : localPack ? '尚未校准，点击下方按钮检查更新。' : '拉取后会显示上游提交。'}
                tone="remote"
              />
            </div>

            {phase === 'checking' && (
              <div className="sync-checking" role="status">
                <span className="sync-spinner" aria-hidden="true" />
                <div>
                  <strong>正在校准时间线</strong>
                  <p>读取上游分支最新提交与目录树，请稍候……</p>
                </div>
              </div>
            )}

            {phase === 'error' && error && (
              <div className="sync-error" role="alert">
                <div className="sync-error__mark">!</div>
                <div>
                  <strong>同步没有完成</strong>
                  <p>{error}</p>
                  <small>你仍然可以阅读本地已有档案，也可以改用「从本地源文件夹导入」。</small>
                </div>
              </div>
            )}

            {phase === 'pulling' && (
              <div className="sync-progress" role="status" aria-live="polite">
                <div className="sync-progress__head">
                  <strong>{progress?.label ?? '正在拉取档案'}</strong>
                  <span>
                    {progress?.phase === 'download' && progress.total > 0
                      ? `${progress.current} / ${progress.total}`
                      : progressLabel(progress?.phase ?? 'commit')}
                  </span>
                </div>
                <div className={`sync-progress__track ${progressIndeterminate ? 'is-indeterminate' : ''}`}>
                  <span style={{ width: `${progressPercent}%` }} />
                </div>
                <div className="sync-progress__foot">
                  <span>{progress?.detail ?? '下载后会自动移除导航、重复原文与折叠异文，并重新排版。'}</span>
                  <button className="text-btn text-btn--danger" onClick={() => abortRef.current?.abort()} type="button">
                    取消
                  </button>
                </div>
              </div>
            )}

            {phase === 'checked' && check && !check.hasUpdate && (
              <div className="sync-result sync-result--ok">
                <div className="sync-result__stamp">
                  <IconCheck size={20} />
                </div>
                <div>
                  <span className="sync-result__kicker">IN SYNC</span>
                  <h4>时间线已经对齐</h4>
                  <p>
                    当前档案与上游 <code>{source.branch}</code> 分支的最新提交一致，没有需要拉取的新剧情。
                  </p>
                </div>
              </div>
            )}

            {phase === 'checked' && check?.hasUpdate && (
              <div className="sync-result sync-result--update">
                <div className="sync-result__head">
                  <div>
                    <span className="sync-result__kicker">
                      {changeCount > 0 ? 'NEW FILES DETECTED' : 'TIMELINE DRIFT'}
                    </span>
                    <h4>
                      {check.added.length + check.updated.length + check.removed.length > 0
                        ? '发现可以拉取的新内容'
                        : '时间线可以对齐'}
                    </h4>
                  </div>
                  {changeCount > 0 && (
                    <div className="sync-result__counts">
                      <span className="sync-count sync-count--added">新增 <b>{check.added.length}</b></span>
                      <span className="sync-count sync-count--updated">更新 <b>{check.updated.length}</b></span>
                      <span className="sync-count sync-count--removed">移除 <b>{check.removed.length}</b></span>
                    </div>
                  )}
                </div>
                {(check.added.length > 0 || check.updated.length > 0 || check.removed.length > 0) ? (
                  <div className="change-groups">
                    {check.changeDetails && (
                      <>
                        <ChangeGroup label="新增卷宗" mark="+" items={check.changeDetails.added} tone="added" />
                        <ChangeGroup label="更新卷宗" mark="~" items={check.changeDetails.updated} tone="updated" />
                        <ChangeGroup label="移除卷宗" mark="−" items={check.changeDetails.removed} tone="removed" />
                      </>
                    )}
                    {!check.changeDetails && (
                      <div className="change-fallback">
                        新增 {check.added.length} 章，更新 {check.updated.length} 章，移除 {check.removed.length} 章。
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="sync-result__note">
                    上游有新提交，但这些改动没有触及剧情章节。同步后会更新档案记录与语种元数据。
                  </p>
                )}
                <p className="sync-result__footnote">
                  只会下载发生变化的章节，其余 {Math.max(0, (localPack?.chapters.length ?? 0) - check.updated.length - check.removed.length)} 卷直接复用本地已转换的内容。
                </p>
              </div>
            )}

            {phase === 'idle' && localPack && (
              <div className="sync-idle">
                <p>这个语种已经入档。点击「重新检查更新」查看上游是否发布了新的剧情。</p>
              </div>
            )}

            {phase === 'success' && successInfo && (
              <div className="sync-result sync-result--success">
                <div className="sync-result__stamp sync-result__stamp--big">
                  <IconCheck size={26} />
                </div>
                <div>
                  <span className="sync-result__kicker">ARCHIVED · 已封存</span>
                  <h4>
                    {successInfo.kind === 'seed'
                      ? '内置快照已载入书架'
                      : successInfo.kind === 'local'
                        ? '本地源文件夹已重新建档'
                        : successInfo.firstInstall
                          ? '档案已从 GitHub 拉取入档'
                          : successInfo.added + successInfo.updated > 0
                          ? '更新已拉取并重新排版'
                          : '档案记录已同步'}
                  </h4>
                  <p>
                    {languageInfo.native} 剧情包现在包含 <b>{successInfo.chapters}</b> 卷。
                    {successInfo.added > 0 && ` 新增 ${successInfo.added} 卷，`}
                    {successInfo.updated > 0 && `更新 ${successInfo.updated} 卷，`}
                    {successInfo.removed > 0 && `移除 ${successInfo.removed} 卷，`}
                    所有章节已保存到本机，可以离线阅读。
                  </p>
                  <div className="sync-success__meta">
                    <span>提交 {successInfo.commit === 'local' ? '本地导入' : formatShortSha(successInfo.commit)}</span>
                    <span>·</span>
                    <span>{formatDateTime(new Date())}</span>
                  </div>
                </div>
              </div>
            )}

            <div className="sync-actions">
              {phase !== 'success' && (
                <>
                  <button
                    className="btn btn--primary"
                    onClick={primaryAction}
                    disabled={isBusy}
                    type="button"
                  >
                    {primaryIcon}
                    {primaryLabel}
                  </button>
                  {!localPack && seedEntry && (
                    <button className="btn btn--ghost-dark" onClick={() => void runSeed()} disabled={isBusy} type="button">
                      <IconSparkle size={16} />
                      载入内置快照
                    </button>
                  )}
                  {localPack && phase !== 'checked' && phase !== 'error' && (
                    <button className="btn btn--ghost-dark" onClick={() => void runPull()} disabled={isBusy} type="button">
                      <IconDownload size={16} />
                      完整拉取并重新排版
                    </button>
                  )}
                </>
              )}
              {phase === 'success' && (
                <>
                  <button className="btn btn--primary" onClick={closeDialog} type="button">
                    <IconCheck size={16} />
                    回到书架继续阅读
                  </button>
                </>
              )}
              {localPack && (
                <button className="btn btn--ghost-dark" onClick={() => void exportPack()} disabled={exporting || isBusy} type="button">
                  <IconDownload size={16} />
                  {exporting ? '正在打包……' : '导出 Markdown 压缩包'}
                </button>
              )}
              {phase !== 'success' && (
                <button className="btn btn--ghost-dark" onClick={chooseFolder} disabled={isBusy || exporting} type="button">
                  <IconFolder size={16} />
                  从本地源文件夹导入
                </button>
              )}
              <input ref={folderRef} type="file" multiple hidden onChange={onFolderChange} />
            </div>

            {phase !== 'success' && (
              <div className="sync-local-hint">
                <IconFolder size={15} />
                <p>
                  无法连接 GitHub？也可以选择上游仓库的 <code>{selectedLang}</code> 语言文件夹（或整个仓库根目录），
                  在本机完成转换与建档。此操作会重新生成该语种的本地档案。
                </p>
              </div>
            )}
          </section>
        </div>

        <footer className="sync-foot">
          <div className="sync-foot__source">
            <span className="sync-foot__source-label">数据源</span>
            <a href={`https://github.com/${source.owner}/${source.repo}`} target="_blank" rel="noreferrer noopener">
              {source.owner}/{source.repo}
            </a>
            <span className="sync-foot__branch">{source.branch}</span>
            {source.token.trim() && <span className="sync-foot__token">Token 已启用</span>}
          </div>
          <div className="sync-foot__right">
            <span>GitHub API 未登录限 60 次/小时</span>
            {onOpenPrefs && (
              <button
                className="text-btn"
                onClick={() => {
                  abortRef.current?.abort();
                  onClose();
                  onOpenPrefs();
                }}
                type="button"
              >
                <IconSliders size={15} /> 数据源设置
              </button>
            )}
          </div>
        </footer>
      </div>
    </Modal>
  );
}
