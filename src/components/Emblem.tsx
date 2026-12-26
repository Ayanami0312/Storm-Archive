interface EmblemProps {
  size?: number;
  className?: string;
  title?: string;
}

/** Art-deco storm-eye emblem: clock, eye, sun rays and rain. */
export function Emblem({ size = 46, className, title }: EmblemProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.15"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <circle cx="32" cy="32" r="30" />
      <circle cx="32" cy="32" r="26" strokeOpacity="0.55" />
      <path d="M9 32c6.2-8.8 13.8-13.2 23-13.2S48.8 23.2 55 32c-6.2 8.8-13.8 13.2-23 13.2S15.2 40.8 9 32Z" />
      <circle cx="32" cy="32" r="8" />
      <path d="M32 25.5V32l5 3" strokeWidth="1.5" />
      <path d="M32 4.8v4.1M20.5 7.2l1.8 3.7M43.5 7.2l-1.8 3.7M11.2 13.2l2.7 2.9M52.8 13.2l-2.7 2.9" strokeOpacity="0.8" />
      <path d="m20.2 51.6-2.1 5M28 51.9l-2.1 5M36 51.9l-2.1 5M43.8 51.6l-2.1 5" strokeOpacity="0.72" />
      <path d="M32 49.4 33.7 52 32 54.6 30.3 52Z" fill="currentColor" stroke="none" />
      <circle cx="9" cy="32" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="55" cy="32" r="1.1" fill="currentColor" stroke="none" />
    </svg>
  );
}
