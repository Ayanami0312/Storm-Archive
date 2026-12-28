import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  getAllPacks,
  getAllProgress,
  progressKey,
} from '../core/db';
import { checkLanguageUpdate, repairTaggedText } from '../core/packs';
import { installSeed } from '../core/background';
import { fetchSeedIndex } from '../core/packs';
import {
  DEFAULT_READER_SETTINGS,
  loadAppPrefs,
  loadReaderPresets,
  loadReaderSettings,
  normalizeReaderSettings,
  saveAppPrefs,
  saveReaderPresets,
  saveReaderSettings,
  type AppPrefs,
  type ReaderPreset,
  type ReaderSettings,
} from '../core/preferences';
import type {
  CheckResult,
  Lang,
  PackManifest,
  ProgressRecord,
  SeedIndex,
} from '../core/types';
import { LANGS } from '../core/types';

const TAGS_REPAIRED_KEY = 'storm-archive.tags-repaired.v1';

interface ArchiveContextValue {
  ready: boolean;
  bootLabel: string;
  bootDetail: string;
  bootError: string | null;
  packs: Partial<Record<Lang, PackManifest>>;
  activeLang: Lang;
  prefs: AppPrefs;
  seedIndex: SeedIndex | null;
  settings: ReaderSettings;
  presets: ReaderPreset[];
  progressMap: Record<string, ProgressRecord>;
  updates: Partial<Record<Lang, CheckResult>>;
  autoChecking: boolean;
  setActiveLang: (lang: Lang) => void;
  updatePrefs: (patch: Partial<AppPrefs>) => void;
  reloadPacks: () => Promise<Partial<Record<Lang, PackManifest>>>;
  setPackManifest: (manifest: PackManifest) => void;
  removePack: (lang: Lang) => void;
  updateSettings: (patch: Partial<ReaderSettings>) => void;
  replaceSettings: (settings: ReaderSettings) => void;
  resetSettings: () => void;
  savePreset: (name: string) => ReaderPreset;
  deletePreset: (id: string) => void;
  applyPreset: (id: string) => void;
  refreshProgress: () => Promise<void>;
  bumpProgress: (record: ProgressRecord) => void;
  setUpdateResult: (result: CheckResult) => void;
  clearUpdateResult: (lang: Lang) => void;
  maybeAutoCheck: (lang: Lang) => Promise<void>;
  retryBootstrap: () => void;
}

const ArchiveContext = createContext<ArchiveContextValue | null>(null);

function packsToMap(packs: PackManifest[]): Partial<Record<Lang, PackManifest>> {
  const map: Partial<Record<Lang, PackManifest>> = {};
  for (const pack of packs) map[pack.language] = pack;
  return map;
}

export function ArchiveProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [bootLabel, setBootLabel] = useState('正在打开书架');
  const [bootDetail, setBootDetail] = useState('');
  const [bootError, setBootError] = useState<string | null>(null);
  const [packs, setPacks] = useState<Partial<Record<Lang, PackManifest>>>({});
  const [prefs, setPrefs] = useState<AppPrefs>(() => loadAppPrefs());
  const [seedIndex, setSeedIndex] = useState<SeedIndex | null>(null);
  const [settings, setSettings] = useState<ReaderSettings>(() => loadReaderSettings());
  const [presets, setPresets] = useState<ReaderPreset[]>(() => loadReaderPresets());
  const [progressMap, setProgressMap] = useState<Record<string, ProgressRecord>>({});
  const [updates, setUpdates] = useState<Partial<Record<Lang, CheckResult>>>({});
  const [autoChecking, setAutoChecking] = useState(false);
  const [bootNonce, setBootNonce] = useState(0);

  const prefsRef = useRef(prefs);
  const packsRef = useRef(packs);
  const checkingRef = useRef<Set<Lang>>(new Set());
  prefsRef.current = prefs;
  packsRef.current = packs;

  useEffect(() => {
    saveReaderSettings(settings);
  }, [settings]);
  useEffect(() => {
    saveReaderPresets(presets);
  }, [presets]);
  useEffect(() => {
    saveAppPrefs(prefs);
  }, [prefs]);

  const activeLang: Lang = useMemo(() => {
    if (packs[prefs.activeLang]) return prefs.activeLang;
    if (packs['zh-CN']) return 'zh-CN';
    const first = LANGS.find((lang) => packs[lang]);
    return first ?? prefs.activeLang;
  }, [packs, prefs.activeLang]);

  const refreshProgress = useCallback(async () => {
    const records = await getAllProgress();
    const map: Record<string, ProgressRecord> = {};
    for (const record of records) map[progressKey(record.lang, record.chapterId)] = record;
    setProgressMap(map);
  }, []);

  const reloadPacks = useCallback(async () => {
    const list = await getAllPacks();
    const map = packsToMap(list);
    packsRef.current = map;
    setPacks(map);
    return map;
  }, []);

  const bootstrap = useCallback(async (signal: AbortSignal) => {
    setReady(false);
    setBootError(null);
    setBootLabel('正在打开书架');
    setBootDetail('');
    try {
      // The bundled index is optional for an existing shelf. A slow host must
      // not delay offline reading; only an empty database needs it to install.
      const indexPromise = fetchSeedIndex({ signal }).then((index) => {
        if (!signal.aborted) setSeedIndex(index);
        return index;
      });
      const [installed] = await Promise.all([getAllPacks(), refreshProgress()]);
      if (signal.aborted) return;
      const map = packsToMap(installed);
      if (!installed.length) {
        const index = await indexPromise;
        if (signal.aborted) return;
        const preferred = prefsRef.current.activeLang;
        const target = index?.seeds?.[preferred] ? preferred : index?.seeds?.['zh-CN'] ? 'zh-CN' : LANGS.find((lang) => index?.seeds?.[lang]);
        if (target) {
          setBootLabel('正在载入内置快照');
          setBootDetail('只有第一次打开需要等这一会儿');
          const manifest = await installSeed(target, {
            index,
            signal,
            force: true,
            onProgress: (progress) => {
              setBootLabel(progress.label);
            },
          });
          if (signal.aborted) return;
          if (manifest) {
            map[manifest.language] = manifest;
            setPrefs((current) => ({ ...current, activeLang: target }));
          }
        }
      }
      setPacks(map);
      packsRef.current = map;
    } catch (error) {
      if (!signal.aborted) setBootError(error instanceof Error ? error.message : '初始化失败');
    } finally {
      if (!signal.aborted) setReady(true);
    }
  }, [refreshProgress]);

  useEffect(() => {
    const controller = new AbortController();
    void bootstrap(controller.signal);
    return () => controller.abort();
  }, [bootNonce, bootstrap]);

  useEffect(() => {
    if (!ready || localStorage.getItem(TAGS_REPAIRED_KEY)) return;
    void (async () => {
      for (const lang of LANGS) {
        const manifest = await repairTaggedText(lang);
        if (manifest) setPacks((current) => ({ ...current, [lang]: manifest }));
      }
      localStorage.setItem(TAGS_REPAIRED_KEY, '1');
    })().catch(() => { /* reading works without it; the next start tries again */ });
  }, [ready]);

  const setActiveLang = useCallback((lang: Lang) => {
    setPrefs((current) => {
      if (current.activeLang === lang) return current;
      // Keep the two-language pair intact when the primary language switches
      // to the current comparison language.
      if (current.compareEnabled && current.compareLang === lang) {
        return { ...current, activeLang: lang, compareLang: current.activeLang };
      }
      return { ...current, activeLang: lang };
    });
  }, []);

  const updatePrefs = useCallback((patch: Partial<AppPrefs>) => {
    setPrefs((current) => ({ ...current, ...patch }));
  }, []);

  const setPackManifest = useCallback((manifest: PackManifest) => {
    setPacks((current) => {
      const next = { ...current, [manifest.language]: manifest };
      packsRef.current = next;
      return next;
    });
    setPrefs((current) => ({ ...current, activeLang: manifest.language }));
  }, []);

  const removePack = useCallback((lang: Lang) => {
    setPacks((current) => {
      const next = { ...current };
      delete next[lang];
      packsRef.current = next;
      return next;
    });
    setPrefs((current) => {
      const next = { ...current };
      if (next.activeLang === lang) {
        next.activeLang = LANGS.find((item) => item !== lang && packsRef.current[item]) ?? 'zh-CN';
      }
      if (next.compareLang === lang) {
        next.compareLang = null;
        next.compareEnabled = false;
      }
      return next;
    });
    setUpdates((current) => {
      const next = { ...current };
      delete next[lang];
      return next;
    });
  }, []);

  const updateSettings = useCallback((patch: Partial<ReaderSettings>) => {
    setSettings((current) => normalizeReaderSettings({ ...current, ...patch }));
  }, []);

  const replaceSettings = useCallback((next: ReaderSettings) => {
    setSettings(normalizeReaderSettings(next));
  }, []);

  const resetSettings = useCallback(() => {
    setSettings({ ...DEFAULT_READER_SETTINGS });
  }, []);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const savePreset = useCallback(
    (name: string) => {
      const preset: ReaderPreset = {
        id: `preset-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: name.trim() || '未命名方案',
        createdAt: Date.now(),
        settings: { ...settingsRef.current },
      };
      setPresets((current) => [...current, preset]);
      return preset;
    },
    [],
  );

  const deletePreset = useCallback((id: string) => {
    setPresets((current) => current.filter((preset) => preset.id !== id));
  }, []);

  const applyPreset = useCallback((id: string) => {
    setPresets((current) => {
      const found = current.find((preset) => preset.id === id);
      if (found) setSettings(normalizeReaderSettings(found.settings));
      return current;
    });
  }, []);

  const bumpProgress = useCallback((record: ProgressRecord) => {
    setProgressMap((current) => ({ ...current, [record.key]: record }));
  }, []);

  const setUpdateResult = useCallback((result: CheckResult) => {
    setPrefs((current) => ({
      ...current,
      lastChecks: { ...current.lastChecks, [result.lang]: result.checkedAt },
    }));
    setUpdates((current) => {
      if (result.hasUpdate) return { ...current, [result.lang]: result };
      const next = { ...current };
      delete next[result.lang];
      return next;
    });
  }, []);

  const clearUpdateResult = useCallback((lang: Lang) => {
    setUpdates((current) => {
      const next = { ...current };
      delete next[lang];
      return next;
    });
  }, []);

  const maybeAutoCheck = useCallback(
    async (lang: Lang) => {
      const currentPrefs = prefsRef.current;
      if (!currentPrefs.source.autoCheck) return;
      const last = currentPrefs.lastChecks[lang] ?? 0;
      const interval = Math.max(5, currentPrefs.source.checkIntervalMinutes || 30) * 60_000;
      if (Date.now() - last < interval) return;
      if (checkingRef.current.has(lang)) return;
      const pack = packsRef.current[lang];
      if (!pack) return;
      checkingRef.current.add(lang);
      setAutoChecking(true);
      try {
        const result = await checkLanguageUpdate(lang, currentPrefs.source, pack);
        setPrefs((current) => ({
          ...current,
          lastChecks: { ...current.lastChecks, [lang]: result.checkedAt },
        }));
        if (result.hasUpdate) {
          setUpdates((current) => ({ ...current, [lang]: result }));
        } else {
          setUpdates((current) => {
            if (!current[lang]) return current;
            const next = { ...current };
            delete next[lang];
            return next;
          });
        }
      } catch {
        // Offline, rate-limited or GitHub unreachable: the local archive keeps working.
      } finally {
        checkingRef.current.delete(lang);
        setAutoChecking(checkingRef.current.size > 0);
      }
    },
    [],
  );

  useEffect(() => {
    if (!ready) return;
    const timeout = window.setTimeout(() => {
      void maybeAutoCheck(activeLang);
    }, 900);
    return () => window.clearTimeout(timeout);
  }, [ready, activeLang, maybeAutoCheck]);

  const retryBootstrap = useCallback(() => setBootNonce((value) => value + 1), []);

  const value = useMemo<ArchiveContextValue>(
    () => ({
      ready,
      bootLabel,
      bootDetail,
      bootError,
      packs,
      activeLang,
      prefs,
      seedIndex,
      settings,
      presets,
      progressMap,
      updates,
      autoChecking,
      setActiveLang,
      updatePrefs,
      reloadPacks,
      setPackManifest,
      removePack,
      updateSettings,
      replaceSettings,
      resetSettings,
      savePreset,
      deletePreset,
      applyPreset,
      refreshProgress,
      bumpProgress,
      setUpdateResult,
      clearUpdateResult,
      maybeAutoCheck,
      retryBootstrap,
    }),
    [
      ready,
      bootLabel,
      bootDetail,
      bootError,
      packs,
      activeLang,
      prefs,
      seedIndex,
      settings,
      presets,
      progressMap,
      updates,
      autoChecking,
      setActiveLang,
      updatePrefs,
      reloadPacks,
      setPackManifest,
      removePack,
      updateSettings,
      replaceSettings,
      resetSettings,
      savePreset,
      deletePreset,
      applyPreset,
      refreshProgress,
      bumpProgress,
      setUpdateResult,
      clearUpdateResult,
      maybeAutoCheck,
      retryBootstrap,
    ],
  );

  return <ArchiveContext.Provider value={value}>{children}</ArchiveContext.Provider>;
}

export function useArchive(): ArchiveContextValue {
  const value = useContext(ArchiveContext);
  if (!value) throw new Error('useArchive must be used inside ArchiveProvider');
  return value;
}
