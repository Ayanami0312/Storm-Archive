import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import JSZip from 'jszip';
import {
  getChaptersForLang,
} from '../core/db';
import { installSeed } from '../core/background';
import { chapterKey } from '../core/converter';
import { eraOf } from '../core/eras';
import {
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
  pullLanguagePack,
  type RawLocalFile,
} from '../core/packs';
import type {
  ChangeItem,
  ChapterMeta,
  CheckResult,
  Lang,
  ProgressRecord,
  PullProgress,
} from '../core/types';
import { CATEGORY_IDS, CATEGORY_INFO, LANGS, LANGUAGE_INFO } from '../core/types';
import { useArchive } from '../state/ArchiveContext';
import { useToast } from '../state/ToastContext';
import { CloseButton, Modal } from './Modal';
import { useRain } from './Storm';
import { Ticket } from './Ticket';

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

/** First column of a changed volume: its year, or what kind of story it is. */
function ChangeRow({ item, chapter, progress }: { item: ChangeItem; chapter?: ChapterMeta; progress?: ProgressRecord }) {
  const year = chapter && eraOf(chapter)?.year;
  const reading = progress?.finished
    ? '已读完'
    : progress && progress.percent > 0.002
      ? `读到第 ${progress.episodeIndex + 1} 幕`
      : '未读';
  return (
    <li>
      {year ? <i>{year}</i> : <small>{CATEGORY_INFO[item.category].label.replace('剧情', '')}</small>}
      {item.title}
      {chapter && <span>{reading}</span>}
    </li>
  );
}

const CHANGE_LIMIT = 12;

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
    progressMap,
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
    setProgress({ phase: 'commit', current: 0, total: 1, label: '读取上游提交' });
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
    } catch (err) {
      if (controller.signal.aborted || op !== operationRef.current) return;
      setPhase('error');
      setError(describeGithubError(err));
    }
  }, [
    clearUpdateResult,
    isBusy,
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
    setProgress({ phase: 'download', current: 0, total: 1, label: '载入内置快照' });
    try {
      const manifest = await installSeed(selectedLang, {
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
    } catch (err) {
      if (controller.signal.aborted || op !== operationRef.current) return;
      setPhase('error');
      setError(err instanceof Error ? err.message : '内置快照载入失败');
    }
  }, [
    clearUpdateResult,
    isBusy,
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
      setProgress({ phase: 'download', current: 0, total: 1, label: '读取本地文件' });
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
      } catch (err) {
        if (controller.signal.aborted || op !== operationRef.current) return;
        setPhase('error');
        setError(err instanceof Error ? err.message : '本地文件夹导入失败');
      }
    },
    [
      clearUpdateResult,
      isBusy,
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
      notify('已导出 Markdown', 'success');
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

  const cancelPull = () => {
    abortRef.current?.abort();
    operationRef.current += 1;
    setProgress(null);
    setPhase('idle');
  };

  const languageName = selectedLang === 'en' ? `${languageInfo.native} ` : languageInfo.native;
  const localCount = localPack?.chapters.length ?? 0;
  const changeCount = check ? check.added.length + check.updated.length + check.removed.length : 0;
  // A result found in the background counts just like one asked for here.
  const state =
    phase === 'idle' || phase === 'checked'
      ? !localPack
        ? 'missing'
        : check?.hasUpdate
          ? 'update'
          : phase === 'checked'
            ? 'current'
            : 'idle'
      : phase;
  useRain(state === 'update' && changeCount > 0 ? 0.34 : 0);

  const view: { title: string; say: string; label?: string; stub?: string; act?: () => void } = (() => {
    switch (state) {
      case 'missing':
        return {
          title: `${languageName}还没有取回。`,
          say: seedEntry ? '从 GitHub 取回全部剧情，或者先载入随程序附带的快照。' : '从 GitHub 取回之后，离线也能读。',
          label: '取回剧情',
          stub: languageInfo.native,
          act: () => void runPull(),
        };
      case 'checking':
        return { title: '正在检查更新……', say: `本地的 ${localCount} 卷照常能读。` };
      case 'update':
        return changeCount > 0
          ? {
              title: '“暴雨”来过了。',
              say: `上游更新了 ${changeCount} 卷，进度和书签都在原处。`,
              label: '取回更新',
              stub: `${changeCount} 卷`,
              act: () => void runPull(),
            }
          : {
              title: '剧情没有变化。',
              say: '上游有新的提交，但没有改到任何一卷，可以只更新本地的记录。',
              label: '更新记录',
              stub: '很快',
              act: () => void runPull(),
            };
      case 'current':
        return {
          title: '“暴雨”还没有来。',
          say: `已是最新，本地的 ${localCount} 卷和上游一致。`,
          label: '再检查一次',
          stub: '刚刚查过',
          act: () => void runCheck(selectedLang),
        };
      case 'pulling':
        return { title: '正在取回……', say: '只下载有变化的卷，其余沿用本地的内容。' };
      case 'success':
        return {
          title: successInfo?.kind === 'seed' ? '快照已经载入。' : successInfo?.kind === 'local' ? '本地文件已经导入。' : '已经取回。',
          say: [
            successInfo?.added ? `新增 ${successInfo.added} 卷。` : '',
            successInfo?.updated ? `更新 ${successInfo.updated} 卷。` : '',
            successInfo?.removed ? `移除 ${successInfo.removed} 卷。` : '',
            `${languageName}现在有 ${successInfo?.chapters ?? localCount} 卷，离线也能读。`,
          ].join(''),
          label: '回到书架',
          stub: `${successInfo?.chapters ?? localCount} 卷`,
          act: closeDialog,
        };
      case 'error':
        return {
          title: '没有取到更新。',
          say: localPack ? `本地的 ${localCount} 卷照常能读。` : '本地还没有这个语种，可以稍后再试。',
          label: '再试一次',
          stub: languageInfo.native,
          act: () => (localPack && !check?.hasUpdate ? void runCheck(selectedLang) : void runPull()),
        };
      default:
        return {
          title: `本地有 ${localCount} 卷。`,
          say: '可以检查上游有没有更新。',
          label: '检查更新',
          stub: languageInfo.native,
          act: () => void runCheck(selectedLang),
        };
    }
  })();

  const changes = state === 'update' && check?.changeDetails
    ? ([
        ['新增', check.changeDetails.added],
        ['有改动', check.changeDetails.updated],
        ['上游已移除', check.changeDetails.removed],
      ] as const).filter(([, items]) => items.length > 0)
    : [];
  const localChapter = (id: string) => localPack?.chapters.find((chapter) => chapter.id === id);

  return (
    <Modal onClose={closeDialog} className="sheet sync-modal" labelledBy="sync-title" locked={phase === 'pulling'}>
      <div className="sync" data-state={state}>
        <CloseButton onClick={closeDialog} label="关闭同步" />
        <div className="sync__lead">
          <div role="status">
            <h2 id="sync-title">{view.title}</h2>
            <p className="sync__say">{view.say}</p>
          </div>
          {phase === 'error' && error && <p className="sync__error" role="alert">{error}</p>}
          {phase === 'pulling' && (
            <div className="sync__progress">
              <div className={progressIndeterminate ? 'is-indeterminate' : ''}>
                <span style={{ width: `${progressPercent}%` }} />
              </div>
              <p>
                {progress?.label ?? '正在取回'}
                <span>
                  {progress?.phase === 'download' && progress.total > 0
                    ? `${progress.current} / ${progress.total}`
                    : progressLabel(progress?.phase ?? 'commit')}
                </span>
              </p>
            </div>
          )}
          <div className="sync__go">
            {view.act && <Ticket label={view.label} stub={view.stub} onClick={view.act} />}
            {phase === 'pulling' && (
              <button className="plain-btn" onClick={cancelPull} type="button">取消</button>
            )}
            {state === 'update' && (
              <button className="plain-btn" onClick={closeDialog} type="button">以后再说</button>
            )}
            {!localPack && seedEntry && !isBusy && (
              <button className="plain-btn" onClick={() => void runSeed()} type="button">载入内置快照</button>
            )}
          </div>
          {!isBusy && phase !== 'success' && (
            <div className="sync__more">
              {localPack && (
                <button className="plain-btn" onClick={() => void runPull()} type="button">全部重新取回</button>
              )}
              <button
                className="plain-btn"
                onClick={chooseFolder}
                disabled={exporting}
                title={`连不上 GitHub 时，可以选择上游仓库的 ${selectedLang} 文件夹或整个仓库`}
                type="button"
              >
                从本地文件夹导入
              </button>
              {localPack && (
                <button className="plain-btn" onClick={() => void exportPack()} disabled={exporting} type="button">
                  {exporting ? '正在打包……' : '导出 Markdown'}
                </button>
              )}
            </div>
          )}
          <input ref={folderRef} type="file" multiple hidden onChange={onFolderChange} />
        </div>

        <div className="sync__side">
          {changes.map(([label, items]) => (
            <section className="sync__changes" key={label}>
              <h3>{label}</h3>
              <ul>
                {items.slice(0, CHANGE_LIMIT).map((item) => (
                  <ChangeRow
                    key={item.id}
                    item={item}
                    chapter={localChapter(item.id)}
                    progress={progressMap[chapterKey(selectedLang, item.id)]}
                  />
                ))}
              </ul>
              {items.length > CHANGE_LIMIT && <p>还有 {items.length - CHANGE_LIMIT} 卷</p>}
            </section>
          ))}
          <section className="sync__langs">
            <h3>语种</h3>
            {LANGS.map((lang) => {
              const pack = packs[lang];
              return (
                <button
                  key={lang}
                  className={`sync-lang ${selectedLang === lang ? 'is-active' : ''}`}
                  onClick={() => setSelectedLang(lang)}
                  aria-pressed={selectedLang === lang}
                  disabled={phase === 'pulling'}
                  type="button"
                >
                  {LANGUAGE_INFO[lang].native}
                  <span>
                    {!pack
                      ? seedIndex?.seeds?.[lang] ? '有内置快照' : '未取回'
                      : updates[lang]?.hasUpdate ? '有更新' : `${pack.chapters.length} 卷`}
                  </span>
                </button>
              );
            })}
          </section>
        </div>

        <footer className="sync__foot">
          {localPack && (
            <span>
              本地{localPack.commit.sha === 'local' ? '：从文件夹导入' : ` ${formatShortSha(localPack.commit.sha)}，${formatDate(localPack.commit.date, true)}`}
            </span>
          )}
          {check?.remoteCommit && (
            <span>上游 {formatShortSha(check.remoteCommit.sha)}，{formatDate(check.remoteCommit.date, true)}</span>
          )}
          <a href={`https://github.com/${source.owner}/${source.repo}`} target="_blank" rel="noreferrer noopener">
            {source.owner}/{source.repo}（{source.branch}）
          </a>
          <span>{source.token.trim() ? '已使用访问令牌' : '未登录 GitHub，每小时限 60 次请求'}</span>
          {onOpenPrefs && (
            <button
              className="plain-btn"
              onClick={() => {
                closeDialog();
                onOpenPrefs();
              }}
              type="button"
            >
              数据源设置
            </button>
          )}
        </footer>
      </div>
    </Modal>
  );
}
