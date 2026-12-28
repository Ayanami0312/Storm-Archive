import { useEffect, useState } from 'react';
import { useRain } from './Storm';

/** Opening lines of 《此即明日》, shown only while something is really loading. */
export function BootScreen({ label, detail }: { label: string; detail: string }) {
  useRain(0.6);
  // The words come in after a moment; a quick start never needs them, so it does not lay them out.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 350);
    return () => window.clearTimeout(timer);
  }, []);
  if (!slow) return <div className="boot-screen" />;
  return (
    <div className="boot-screen">
      <div className="boot-screen__lines" aria-hidden="true">
        <p>是雨声。</p>
        <p>不，不对。</p>
        <p>是“暴雨”。</p>
      </div>
      <p className="boot-screen__status" role="status">
        {label}
        {detail && <span>{detail}</span>}
      </p>
    </div>
  );
}
