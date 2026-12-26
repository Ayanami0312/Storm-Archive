import type { ReactNode } from 'react';

export function DecoDivider({
  label,
  className = '',
}: {
  label?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`deco-divider ${className}`} role="separator">
      <span className="deco-divider__line" />
      <span className="deco-divider__mark" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.2">
          <path d="M12 2.5 14 10l7.5 2-7.5 2-2 7.5-2-7.5L2.5 12 10 10Z" />
        </svg>
      </span>
      {label ? <span className="deco-divider__label">{label}</span> : null}
      <span className="deco-divider__mark deco-divider__mark--small" aria-hidden="true">
        <svg viewBox="0 0 12 12" width="7" height="7" fill="currentColor">
          <path d="M6 0 7.6 4.4 12 6 7.6 7.6 6 12 4.4 7.6 0 6l4.4-1.6Z" />
        </svg>
      </span>
      <span className="deco-divider__line" />
    </div>
  );
}

export function Stamp({
  children,
  tone = 'accent',
  className = '',
}: {
  children: ReactNode;
  tone?: 'accent' | 'ink' | 'gold';
  className?: string;
}) {
  return <span className={`stamp stamp--${tone} ${className}`}>{children}</span>;
}

export function Kicker({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return <span className={`kicker ${className}`}>{children}</span>;
}
