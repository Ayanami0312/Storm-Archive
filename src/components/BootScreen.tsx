import { Emblem } from './Emblem';

export function BootScreen({ label, detail }: { label: string; detail: string }) {
  return (
    <div className="boot-screen">
      <div className="boot-screen__rain" aria-hidden="true" />
      <div className="boot-screen__inner">
        <div className="boot-screen__frame">
          <span className="boot-screen__corner boot-screen__corner--tl" />
          <span className="boot-screen__corner boot-screen__corner--tr" />
          <span className="boot-screen__corner boot-screen__corner--bl" />
          <span className="boot-screen__corner boot-screen__corner--br" />
          <Emblem size={74} className="boot-screen__emblem" />
          <div className="boot-screen__kicker">REVERSE: 1999 · STORY READER</div>
          <h1 className="boot-screen__title">暴雨档案</h1>
          <div className="boot-screen__latin">STORM ARCHIVE</div>
          <div className="boot-screen__rule">
            <span />
            <i />
            <span />
          </div>
          <div className="boot-screen__label">{label}</div>
          <div className="boot-screen__detail">{detail}</div>
          <div className="boot-screen__loader" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
            <span />
          </div>
        </div>
      </div>
      <div className="boot-screen__foot">ST. PAVLOV FOUNDATION · ARCHIVE ROOM · 1999</div>
    </div>
  );
}
