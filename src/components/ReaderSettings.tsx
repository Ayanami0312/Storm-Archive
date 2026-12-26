import { useEffect, useId, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import {
  CJK_FONTS,
  DEFAULT_READER_SETTINGS,
  LATIN_FONTS,
  READER_THEMES,
  normalizeReaderSettings,
  readerCssVars,
  readerDataAttrs,
  type ReaderSettings as ReaderSettingsType,
} from '../core/preferences';
import { formatShortDate } from '../core/format';
import { ensureReaderFont } from '../core/fontLoader';
import { useArchive } from '../state/ArchiveContext';
import { useToast } from '../state/ToastContext';
import { CloseButton } from './Modal';
import {
  IconBookOpen,
  IconCheck,
  IconDownload,
  IconEye,
  IconFocus,
  IconKeyboard,
  IconLayout,
  IconPaper,
  IconSparkle,
  IconTrash,
  IconType,
  IconUpload,
} from './Icons';

export type SettingsTab = 'type' | 'layout' | 'paper' | 'reading' | 'profiles';

const TABS: Array<{ id: SettingsTab; label: string; en: string; icon: ReactNode }> = [
  { id: 'type', label: '字体', en: 'TYPE', icon: <IconType size={17} /> },
  { id: 'layout', label: '版式', en: 'LAYOUT', icon: <IconLayout size={17} /> },
  { id: 'paper', label: '纸面', en: 'PAPER', icon: <IconPaper size={17} /> },
  { id: 'reading', label: '阅读', en: 'READING', icon: <IconBookOpen size={17} /> },
  { id: 'profiles', label: '方案', en: 'MORE', icon: <IconSparkle size={17} /> },
];

const SHORTCUTS: Array<[string, string]> = [
  ['J / K', '下一幕 / 上一幕'],
  ['← / →', '分幕模式下翻页'],
  ['[ / ]', '减小 / 增大正文字号'],
  ['B', '在当前位置夹入书签'],
  ['T', '收起 / 展开目录'],
  ['S', '打开阅读设置'],
  ['F', '进入 / 退出专注模式'],
  ['Ctrl / ⌘ + K', '全局检索档案'],
  ['Esc', '关闭浮层 / 退出专注'],
];

function SliderControl({
  label,
  hint,
  value,
  display,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  display: string;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div className="setting-row setting-row--slider">
      <div className="setting-row__head">
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id}>{display}</output>
      </div>
      {hint && <p className="setting-row__hint">{hint}</p>}
      <input
        id={id}
        className="ink-range"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}

function ToggleControl({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="setting-row setting-row--toggle">
      <div className="setting-row__text">
        <span className="setting-row__label">{label}</span>
        {hint && <p className="setting-row__hint">{hint}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className={`ink-switch ${checked ? 'is-on' : ''}`}
        onClick={() => onChange(!checked)}
      >
        <span className="ink-switch__thumb" />
      </button>
    </div>
  );
}

function SegmentControl<T extends string>({
  label,
  hint,
  value,
  options,
  onChange,
}: {
  label: string;
  hint?: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
}) {
  return (
    <div className="setting-row">
      <div className="setting-row__head">
        <span className="setting-row__label">{label}</span>
      </div>
      {hint && <p className="setting-row__hint">{hint}</p>}
      <div className="ink-segment" role="group" aria-label={label}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            className={option.value === value ? 'is-active' : ''}
            aria-pressed={option.value === value}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function SectionTitle({ children, note }: { children: ReactNode; note?: string }) {
  return (
    <div className="settings-section-title">
      <span className="settings-section-title__line" />
      <div>
        <h3>{children}</h3>
        {note && <p>{note}</p>}
      </div>
      <span className="settings-section-title__line" />
    </div>
  );
}

function Preview({ settings }: { settings: ReaderSettingsType }) {
  const style = readerCssVars(settings) as React.CSSProperties;
  return (
    <div
      className="settings-preview reader-surface"
      style={style}
      {...readerDataAttrs(settings)}
      data-lang="zh-CN"
    >
      <div className="settings-preview__paper">
        <span className="settings-preview__tag">LIVE PREVIEW · 即时预览</span>
        <p className="block block--dialogue">
          <span className="speaker">维尔汀</span>
          <span className="dialogue-text">暴雨就要来了。在那之前，我们还有一页故事可以读完。</span>
        </p>
        <p className="block block--narration">窗外下着雨。旧唱机里，时间缓缓倒转。</p>
        <div className="block block--option">
          <span className="option__label"><span className="option__diamond" />选项 1</span>
          <span className="option__text">继续翻阅</span>
        </div>
      </div>
      <div className="settings-preview__fx" aria-hidden="true" />
    </div>
  );
}

export function ReaderSettingsDrawer({
  onClose,
  initialTab = 'type',
}: {
  onClose: () => void;
  initialTab?: SettingsTab;
}) {
  const {
    settings,
    updateSettings,
    replaceSettings,
    resetSettings,
    presets,
    savePreset,
    deletePreset,
    applyPreset,
  } = useArchive();
  const { notify } = useToast();
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [presetName, setPresetName] = useState('');
  const [cssDraft, setCssDraft] = useState(settings.customCss);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    ensureReaderFont(settings.cjkFont);
  }, [settings.cjkFont]);

  const set = <K extends keyof ReaderSettingsType>(key: K, value: ReaderSettingsType[K]) => {
    updateSettings({ [key]: value } as Partial<ReaderSettingsType>);
  };

  const exportSettings = () => {
    const blob = new Blob(
      [JSON.stringify({ app: 'storm-archive', version: 1, exportedAt: new Date().toISOString(), settings }, null, 2)],
      { type: 'application/json' },
    );
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `storm-archive-reading-settings-${formatShortDate(new Date()).replace(/\./g, '')}.json`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    notify('阅读设置已导出', 'success');
  };

  const importSettings = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const imported = normalizeReaderSettings(data?.settings ?? data);
      replaceSettings(imported);
      setCssDraft(imported.customCss);
      notify('阅读设置已导入', 'success');
    } catch {
      notify('无法读取这份设置文件', 'error');
    }
  };

  const handleSavePreset = () => {
    const name = presetName.trim() || `我的阅读方案 ${presets.length + 1}`;
    savePreset(name);
    setPresetName('');
    notify(`已保存方案「${name}」`, 'success');
  };

  const selectedTheme = READER_THEMES.find((theme) => theme.id === settings.theme) ?? READER_THEMES[0];

  return (
    <div className="drawer-layer">
      <div className="drawer-layer__backdrop" onClick={onClose} />
      <aside className="settings-drawer reader-surface" role="dialog" aria-modal="true" aria-label="阅读设置">
        <header className="settings-drawer__head">
          <div>
            <span className="settings-drawer__kicker">READING PREFERENCES</span>
            <h2>阅读设置</h2>
          </div>
          <CloseButton onClick={onClose} label="关闭阅读设置" />
        </header>
        <nav className="settings-tabs" aria-label="设置分类">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`settings-tab ${tab === item.id ? 'is-active' : ''}`}
              onClick={() => setTab(item.id)}
              aria-current={tab === item.id ? 'page' : undefined}
            >
              {item.icon}
              <span>{item.label}</span>
              <small>{item.en}</small>
            </button>
          ))}
        </nav>
        <div className="settings-drawer__scroll">
          {tab !== 'profiles' && <Preview settings={settings} />}

          {tab === 'type' && (
            <div className="settings-pane">
              <SectionTitle note="正文使用的中文字体与西文字体搭配">字体</SectionTitle>
              <div className="font-list" role="radiogroup" aria-label="中文正文字体">
                {CJK_FONTS.map((font) => (
                  <button
                    key={font.id}
                    type="button"
                    role="radio"
                    aria-checked={settings.cjkFont === font.id}
                    className={`font-option ${settings.cjkFont === font.id ? 'is-active' : ''}`}
                    onClick={() => set('cjkFont', font.id)}
                  >
                    <span className="font-option__sample" style={{ fontFamily: font.stack }}>永夜 Aa</span>
                    <span className="font-option__meta">
                      <strong>{font.label}</strong>
                      <small>{font.note}</small>
                    </span>
                    <span className="font-option__check">{settings.cjkFont === font.id && <IconCheck size={14} />}</span>
                  </button>
                ))}
              </div>
              <div className="setting-row">
                <div className="setting-row__head">
                  <span className="setting-row__label">西文字体</span>
                </div>
                <div className="latin-fonts" role="radiogroup" aria-label="西文字体">
                  {LATIN_FONTS.map((font) => (
                    <button
                      key={font.id}
                      type="button"
                      role="radio"
                      aria-checked={settings.latinFont === font.id}
                      className={`latin-font ${settings.latinFont === font.id ? 'is-active' : ''}`}
                      style={{ fontFamily: font.stack }}
                      onClick={() => set('latinFont', font.id)}
                    >
                      <span>{font.label}</span>
                      <small>{font.note}</small>
                    </button>
                  ))}
                </div>
              </div>

              <SectionTitle>字号与节奏</SectionTitle>
              <SegmentControl
                label="字重"
                hint="正文字重；个别字体只提供单一字重。"
                value={String(settings.fontWeight) as '300' | '400' | '500' | '600' | '700'}
                options={[
                  { value: '300', label: '300 细' },
                  { value: '400', label: '400 常规' },
                  { value: '500', label: '500 中等' },
                  { value: '600', label: '600 半粗' },
                  { value: '700', label: '700 粗' },
                ]}
                onChange={(value) => set('fontWeight', Number(value))}
              />
              <SliderControl label="正文字号" value={settings.fontSize} display={`${settings.fontSize} px`} min={14} max={34} step={1} onChange={(value) => set('fontSize', value)} />
              <SliderControl label="行距" value={settings.lineHeight} display={settings.lineHeight.toFixed(2)} min={1.4} max={2.6} step={0.05} onChange={(value) => set('lineHeight', Number(value.toFixed(2)))} />
              <SliderControl label="字距" value={settings.letterSpacing} display={`${settings.letterSpacing.toFixed(3)} em`} min={-0.02} max={0.12} step={0.005} onChange={(value) => set('letterSpacing', Number(value.toFixed(3)))} />
              <SliderControl label="段间距" value={settings.paragraphGap} display={`${settings.paragraphGap.toFixed(2)} em`} min={0} max={2.4} step={0.05} onChange={(value) => set('paragraphGap', Number(value.toFixed(2)))} />
              <ToggleControl label="首行缩进" hint="开启后正文段落与对白都会缩进两字。" checked={settings.firstLineIndent} onChange={(value) => set('firstLineIndent', value)} />
              <SegmentControl
                label="对齐方式"
                value={settings.textAlign}
                options={[
                  { value: 'left', label: '左对齐' },
                  { value: 'justify', label: '两端对齐' },
                ]}
                onChange={(value) => set('textAlign', value)}
              />

              <SectionTitle note="选择对白、旁白与选项的呈现方式">语气</SectionTitle>
              <SegmentControl
                label="对白样式"
                hint="行内：说话人与台词同行。剧本：说话人单独成行。极简：只保留台词。"
                value={settings.dialogueStyle}
                options={[
                  { value: 'inline', label: '行内' },
                  { value: 'script', label: '剧本' },
                  { value: 'minimal', label: '极简' },
                ]}
                onChange={(value) => set('dialogueStyle', value)}
              />
              <ToggleControl label="说话人着色" hint="用朱砂色标出说话人，关闭后与正文同色。" checked={settings.speakerColor} onChange={(value) => set('speakerColor', value)} />
              <SegmentControl
                label="旁白样式"
                value={settings.narrationStyle}
                options={[
                  { value: 'normal', label: '常规' },
                  { value: 'italic', label: '斜体' },
                  { value: 'muted', label: '淡化' },
                ]}
                onChange={(value) => set('narrationStyle', value)}
              />
              <SegmentControl
                label="选项样式"
                hint="上游剧情中的对话选项，默认以朱砂标记呈现。"
                value={settings.choiceStyle}
                options={[
                  { value: 'label', label: '笺注标签' },
                  { value: 'minimal', label: '极简标记' },
                ]}
                onChange={(value) => set('choiceStyle', value)}
              />
            </div>
          )}

          {tab === 'layout' && (
            <div className="settings-pane">
              <SectionTitle note="控制书页的宽度与边界">版心</SectionTitle>
              <SliderControl label="版心宽度" hint="正文区域的最大宽度，单位为像素。" value={settings.measure} display={`${settings.measure} px`} min={480} max={1120} step={10} onChange={(value) => set('measure', value)} />
              <SliderControl label="页边留白" hint="正文两侧的内边距。" value={settings.pagePadding} display={`${settings.pagePadding} px`} min={20} max={100} step={2} onChange={(value) => set('pagePadding', value)} />

              <SectionTitle>卷首与章目</SectionTitle>
              <ToggleControl label="显示章题区" hint="在正文卷首显示章节名、提要、幕数与字数。" checked={settings.showChapterHeader} onChange={(value) => set('showChapterHeader', value)} />
              <ToggleControl label="显示幕序号" hint="在每一幕前显示大号序号。" checked={settings.showEpisodeNumbers} onChange={(value) => set('showEpisodeNumbers', value)} />

              <SectionTitle note="上游正文中与本幕相连的小径（Trail）">小径</SectionTitle>
              <SegmentControl
                label="小径呈现方式"
                hint="侧栏：点击幕首的小径徽记，在右侧抽屉中阅读。随文：直接附在该幕正文之后。隐藏：仅保留目录索引。"
                value={settings.trails}
                options={[
                  { value: 'drawer', label: '侧栏' },
                  { value: 'inline', label: '随文' },
                  { value: 'hidden', label: '隐藏' },
                ]}
                onChange={(value) => set('trails', value)}
              />
            </div>
          )}

          {tab === 'paper' && (
            <div className="settings-pane">
              <SectionTitle note="选择一套纸张与墨色，或自己调色">纸面主题</SectionTitle>
              <div className="theme-grid">
                {READER_THEMES.map((theme) => (
                  <button
                    key={theme.id}
                    type="button"
                    className={`theme-card ${settings.theme === theme.id ? 'is-active' : ''}`}
                    onClick={() => set('theme', theme.id)}
                    style={{ background: theme.tokens.bg, color: theme.tokens.ink }}
                  >
                    <span className="theme-card__swatch">
                      <i style={{ background: theme.tokens.accent }} />
                      <i style={{ background: theme.tokens.ink }} />
                      {theme.id === 'custom' ? (
                        <i
                          style={{
                            background: `linear-gradient(135deg, ${settings.customPaper} 0 50%, ${settings.customInk} 50% 75%, ${settings.customAccent} 75%)`,
                          }}
                        />
                      ) : (
                        <i style={{ background: theme.tokens.accent2 }} />
                      )}
                    </span>
                    <span className="theme-card__label">{theme.label}</span>
                    <small>{theme.en}</small>
                    <em>{theme.note}</em>
                    {settings.theme === theme.id && <span className="theme-card__check"><IconCheck size={12} /></span>}
                  </button>
                ))}
              </div>
              {settings.theme === 'custom' && (
                <div className="color-row">
                  <label className="color-field">
                    <span>纸色</span>
                    <input type="color" value={settings.customPaper} onChange={(event) => set('customPaper', event.target.value)} />
                    <code>{settings.customPaper.toUpperCase()}</code>
                  </label>
                  <label className="color-field">
                    <span>墨色</span>
                    <input type="color" value={settings.customInk} onChange={(event) => set('customInk', event.target.value)} />
                    <code>{settings.customInk.toUpperCase()}</code>
                  </label>
                  <label className="color-field">
                    <span>朱砂</span>
                    <input type="color" value={settings.customAccent} onChange={(event) => set('customAccent', event.target.value)} />
                    <code>{settings.customAccent.toUpperCase()}</code>
                  </label>
                </div>
              )}

              <SectionTitle>纸面质感</SectionTitle>
              <SliderControl label="纸面亮度" value={settings.brightness} display={`${settings.brightness}%`} min={80} max={120} step={1} onChange={(value) => set('brightness', value)} />
              <SliderControl label="墨色对比度" value={settings.contrast} display={`${settings.contrast}%`} min={85} max={130} step={1} onChange={(value) => set('contrast', value)} />
              <SliderControl label="纸纹" value={settings.paperTexture} display={`${settings.paperTexture}%`} min={0} max={100} step={1} onChange={(value) => set('paperTexture', value)} />
              <SliderControl label="胶片颗粒" value={settings.grain} display={`${settings.grain}%`} min={0} max={70} step={1} onChange={(value) => set('grain', value)} />
              <SliderControl label="暗角" value={settings.vignette} display={`${settings.vignette}%`} min={0} max={70} step={1} onChange={(value) => set('vignette', value)} />
              <ToggleControl label="书脊暗影" hint="在左侧书脊处压一道暗影，模拟纸页的装订弧面。" checked={settings.spineShadow} onChange={(value) => set('spineShadow', value)} />
              <ToggleControl label="暴雨雨线" hint="在纸面上叠加若隐若现的斜雨纹理。" checked={settings.rainLines} onChange={(value) => set('rainLines', value)} />
              {settings.rainLines && (
                <SliderControl label="雨线浓度" value={settings.rainLineIntensity} display={`${settings.rainLineIntensity}%`} min={0} max={100} step={1} onChange={(value) => set('rainLineIntensity', value)} />
              )}
              <div className="theme-note">
                <span style={{ background: selectedTheme.tokens.accent }} />
                当前：{selectedTheme.label} · {selectedTheme.note}
              </div>
            </div>
          )}

          {tab === 'reading' && (
            <div className="settings-pane">
              <SectionTitle note="连续滚动，或把每一幕当作一页来翻">阅读方式</SectionTitle>
              <SegmentControl
                label="阅读模式"
                hint="分幕翻页会把每一幕作为独立的一页，可使用左右方向键翻页。"
                value={settings.readingMode}
                options={[
                  { value: 'scroll', label: '连续滚动' },
                  { value: 'paged', label: '分幕翻页' },
                ]}
                onChange={(value) => set('readingMode', value)}
              />
              <ToggleControl label="翻页动效" hint="分幕翻页时，让新的一页缓缓浮现。" checked={settings.pageTurnAnimation} onChange={(value) => set('pageTurnAnimation', value)} />
              <SliderControl label="自动滚动速度" hint="点击阅读栏中的播放键开始自动滚动；滚动鼠标滚轮或触碰屏幕会暂停。数值越大越快。" value={settings.autoScrollSpeed} display={`${settings.autoScrollSpeed} / 10`} min={1} max={10} step={1} onChange={(value) => set('autoScrollSpeed', value)} />

              <SectionTitle>阅读引导</SectionTitle>
              <ToggleControl label="聚焦当前段落" hint="在正在阅读的段落左侧点亮一枚黄铜标记。" checked={settings.highlightParagraph} onChange={(value) => set('highlightParagraph', value)} />
              <ToggleControl label="段落渐显" hint="向下滚动时，新出现的段落会轻柔地淡入。" checked={settings.paragraphReveal} onChange={(value) => set('paragraphReveal', value)} />
              <ToggleControl label="目录自动跟随" hint="目录会随滚动自动标出当前所在的一幕。" checked={settings.followToc} onChange={(value) => set('followToc', value)} />

              <SectionTitle note="用 Web Audio 合成的雨声，不会请求网络">雨声</SectionTitle>
              <ToggleControl label="播放雨声" hint="在阅读时播放合成的夜雨白噪；首次开启可能需要点击页面。" checked={settings.rainAudio} onChange={(value) => set('rainAudio', value)} />
              <SliderControl label="雨声音量" value={settings.rainVolume} display={`${settings.rainVolume}%`} min={0} max={100} step={1} onChange={(value) => set('rainVolume', value)} />

              <div className="shortcut-card">
                <div className="shortcut-card__head">
                  <IconKeyboard size={17} />
                  <span>阅读快捷键</span>
                  <small>输入框聚焦时不会触发</small>
                </div>
                <dl>
                  {SHORTCUTS.map(([keys, desc]) => (
                    <div key={keys}>
                      <dt>{keys}</dt>
                      <dd>{desc}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          )}

          {tab === 'profiles' && (
            <div className="settings-pane">
              <SectionTitle note="把整套字体、纸面与阅读习惯保存成一个名字">我的方案</SectionTitle>
              <div className="preset-save">
                <input
                  className="ink-input"
                  value={presetName}
                  onChange={(event) => setPresetName(event.target.value)}
                  placeholder="例如：雨夜手稿、极简夜读……"
                  maxLength={28}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') handleSavePreset();
                  }}
                />
                <button className="btn btn--small btn--primary" onClick={handleSavePreset} type="button">
                  保存当前方案
                </button>
              </div>
              {presets.length === 0 ? (
                <p className="settings-empty">还没有保存过方案。调好喜欢的设置后，在上方为它取个名字吧。</p>
              ) : (
                <ul className="preset-list">
                  {presets.map((preset) => (
                    <li key={preset.id}>
                      <button
                        className="preset-list__apply"
                        onClick={() => {
                          applyPreset(preset.id);
                          notify(`已套用方案「${preset.name}」`, 'success');
                        }}
                        type="button"
                      >
                        <strong>{preset.name}</strong>
                        <small>{formatShortDate(preset.createdAt)} · {READER_THEMES.find((theme) => theme.id === preset.settings.theme)?.label ?? '自定义'} · {preset.settings.fontSize}px</small>
                      </button>
                      <button
                        className="icon-btn"
                        onClick={() => deletePreset(preset.id)}
                        aria-label={`删除方案 ${preset.name}`}
                        title="删除方案"
                        type="button"
                      >
                        <IconTrash size={16} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <SectionTitle note="把设置带往另一台设备">导入与导出</SectionTitle>
              <div className="settings-button-row">
                <button className="btn btn--small btn--ghost-dark" onClick={exportSettings} type="button">
                  <IconDownload size={15} /> 导出设置
                </button>
                <button className="btn btn--small btn--ghost-dark" onClick={() => fileInputRef.current?.click()} type="button">
                  <IconUpload size={15} /> 导入设置
                </button>
                <button
                  className="btn btn--small btn--ghost-dark"
                  onClick={() => {
                    resetSettings();
                    setCssDraft(DEFAULT_READER_SETTINGS.customCss);
                    notify('已恢复默认阅读设置', 'info');
                  }}
                  type="button"
                >
                  恢复默认
                </button>
                <input ref={fileInputRef} type="file" accept="application/json,.json" hidden onChange={importSettings} />
              </div>

              <SectionTitle note="进阶：为阅读区追加自己的 CSS">自定义 CSS</SectionTitle>
              <p className="settings-caption">
                设置会原样注入阅读器。可用变量：<code>--rd-bg</code>、<code>--rd-ink</code>、<code>--rd-accent</code>，也可覆盖
                <code>.block--dialogue .speaker</code>、<code>.reading-canvas</code> 等选择器。
              </p>
              <textarea
                className="ink-textarea"
                value={cssDraft}
                onChange={(event) => setCssDraft(event.target.value)}
                placeholder={'.reading-canvas .block--dialogue .speaker {\n  letter-spacing: 0.12em;\n}'}
                spellCheck={false}
                rows={7}
              />
              <div className="settings-button-row">
                <button
                  className="btn btn--small btn--primary"
                  onClick={() => {
                    updateSettings({ customCss: cssDraft });
                    notify('自定义 CSS 已应用', 'success');
                  }}
                  type="button"
                >
                  应用 CSS
                </button>
                <button
                  className="btn btn--small btn--ghost-dark"
                  onClick={() => {
                    setCssDraft('');
                    updateSettings({ customCss: '' });
                    notify('已清空自定义 CSS', 'info');
                  }}
                  type="button"
                >
                  清空
                </button>
              </div>

              <div className="shortcut-card shortcut-card--compact">
                <div className="shortcut-card__head">
                  <IconFocus size={17} />
                  <span>关于设置</span>
                </div>
                <p>
                  所有阅读设置只保存在这台设备上。主题、字号、版心、质感、对白样式、雨声与环境音都可独立调整；
                  设置改动会立即写入阅读器，无需保存。
                </p>
              </div>
            </div>
          )}
        </div>
        <footer className="settings-drawer__foot">
          <span className="settings-drawer__foot-note"><IconEye size={14} /> 设置会自动保存在本机</span>
          <button className="btn btn--small btn--primary" onClick={onClose} type="button">完成</button>
        </footer>
      </aside>
    </div>
  );
}
