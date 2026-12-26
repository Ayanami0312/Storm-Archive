import { Emblem } from './Emblem';

export function WindowTitleBar() {
  const desktop = window.stormDesktop;
  if (!desktop?.isDesktop || !desktop.customTitlebar) return null;
  return (
    <div className={`window-titlebar window-titlebar--${desktop.platform}`} aria-hidden="true">
      <div className="window-titlebar__brand">
        <Emblem size={19} />
        <span>暴雨档案</span>
        <i>STORM ARCHIVE</i>
      </div>
      <div className="window-titlebar__center">REVERSE: 1999 · STORY READER</div>
      <div className="window-titlebar__spacer" />
    </div>
  );
}
