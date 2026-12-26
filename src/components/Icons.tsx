import type { ReactNode, SVGProps } from 'react';

interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'children'> {
  size?: number | string;
}

function Svg({ size = 20, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.45}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  );
}

export function IconArchive(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 4.5h16v15H4z" />
      <path d="M8 4.5v15M12 4.5v15M16 4.5v15" />
      <path d="M3 8.5h18M3 15.5h18" />
    </Svg>
  );
}

export function IconSearch(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5 21 21M8.5 10.5h4M10.5 8.5v4" />
    </Svg>
  );
}

export function IconBookmark(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M6.5 3.5h11v17L12 16.8l-5.5 3.7z" />
      <path d="M9.2 8h5.6" />
    </Svg>
  );
}

export function IconBookmarkFilled(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M6.5 3.5h11v17L12 16.8l-5.5 3.7z" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function IconSync(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M20 8.5A8.5 8.5 0 0 0 5.2 6.7L3.5 8.5" />
      <path d="M3.5 4.8v3.7h3.7" />
      <path d="M4 15.5a8.5 8.5 0 0 0 14.8 1.8l1.7-1.8" />
      <path d="M20.5 19.2v-3.7h-3.7" />
      <path d="M12 8v4.3l2.8 1.8" />
    </Svg>
  );
}

export function IconSliders(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 6h7M15 6h5M4 12h2M10 12h10M4 18h10M18 18h2" />
      <path d="M11 4v4M8 10v4M14 16v4" />
    </Svg>
  );
}

export function IconArrowLeft(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M20 12H4M10 6l-6 6 6 6" />
    </Svg>
  );
}

export function IconArrowRight(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 12h16M14 6l6 6-6 6" />
    </Svg>
  );
}

export function IconArrowUpRight(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M6 18 18 6M8 6h10v10" />
    </Svg>
  );
}

export function IconChevronDown(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="m5 9 7 7 7-7" />
    </Svg>
  );
}

export function IconChevronLeft(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="m15 5-7 7 7 7" />
    </Svg>
  );
}

export function IconChevronRight(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="m9 5 7 7-7 7" />
    </Svg>
  );
}

export function IconClose(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M5 5l14 14M19 5 5 19" />
    </Svg>
  );
}

export function IconMenu(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 6h16M4 12h16M4 18h16" />
      <path d="M7.5 6h.01M7.5 12h.01M7.5 18h.01" />
    </Svg>
  );
}

export function IconPlay(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M8 5.5v13l10-6.5z" />
    </Svg>
  );
}

export function IconPause(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M8 5.5v13M16 5.5v13" />
    </Svg>
  );
}

export function IconFocus(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />
      <path d="M9 12h6" />
    </Svg>
  );
}

export function IconBookOpen(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 6.3C9.9 4.8 6.7 4.3 3.5 4.8v14c3.2-.5 6.4 0 8.5 1.5 2.1-1.5 5.3-2 8.5-1.5v-14c-3.2-.5-6.4 0-8.5 1.5z" />
      <path d="M12 6.3v14M6.2 8.5c1.4 0 2.7.3 3.8.8M6.2 12.3c1.4 0 2.7.3 3.8.8M17.8 8.5c-1.4 0-2.7.3-3.8.8" />
    </Svg>
  );
}

export function IconTrail(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M5 21c4.5-1.2 1.6-5.2 5.3-7.2 3.5-1.9 7.3-2.1 6.5-6.2C16.2 4.4 11 4 8.7 6.7" />
      <circle cx="5" cy="21" r="1" fill="currentColor" stroke="none" />
      <path d="m17.8 14.6 2.7 1.2-1.2 2.7" />
    </Svg>
  );
}

export function IconStar(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="m12 3.5 2.5 5.5 6 .7-4.5 4.1 1.3 5.9L12 16.7l-5.3 3 1.3-5.9L3.5 9.7l6-.7z" />
    </Svg>
  );
}

export function IconStarFilled(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="m12 3.5 2.5 5.5 6 .7-4.5 4.1 1.3 5.9L12 16.7l-5.3 3 1.3-5.9L3.5 9.7l6-.7z" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function IconDownload(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 3.5v11M7.5 10.5 12 15l4.5-4.5M4.5 19.5h15" />
    </Svg>
  );
}

export function IconUpload(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 15.5v-11M7.5 8.5 12 4l4.5 4.5M4.5 19.5h15" />
    </Svg>
  );
}

export function IconFolder(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M3.5 6.5h6l2 2h9v10h-17z" />
      <path d="M3.5 10.5h17" />
    </Svg>
  );
}

export function IconCheck(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="m4.5 12.5 5 5 10-11" />
    </Svg>
  );
}

export function IconExternal(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M13 4h7v7M20 4l-9 9M18 13.5v5.5H4.5V5H10" />
    </Svg>
  );
}

export function IconTrash(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4.5 6.5h15M9 6.5V4h6v2.5M6.5 6.5l.8 13h9.4l.8-13M10 10v6M14 10v6" />
    </Svg>
  );
}

export function IconPlus(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 5v14M5 12h14" />
    </Svg>
  );
}

export function IconMinus(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M5 12h14" />
    </Svg>
  );
}

export function IconInfo(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5M12 7.8h.01" />
    </Svg>
  );
}

export function IconRain(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M6.2 7.2C4.3 7.7 3 9.3 3 11.2c0 1.5.9 2.8 2.2 3.3M12 4.2v4M17.8 7.2c1.9.5 3.2 2.1 3.2 4 0 1.5-.9 2.8-2.2 3.3" />
      <path d="m8 17-1.2 3M13 17l-1.2 3M18 17l-1.2 3" />
    </Svg>
  );
}

export function IconVolume(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" />
    </Svg>
  );
}

export function IconVolumeOff(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5" />
    </Svg>
  );
}

export function IconReset(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M5 8.5A8 8 0 1 1 4.3 14M5 4v4.5h4.5" />
    </Svg>
  );
}

export function IconKeyboard(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3" y="6" width="18" height="12" rx="1" />
      <path d="M6.5 9.5h.01M10 9.5h.01M13.5 9.5h.01M17 9.5h.01M6.5 12.5h.01M10 12.5h.01M13.5 12.5h.01M17 12.5h.01M8 15.5h8" />
    </Svg>
  );
}

export function IconLayout(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="4" y="4" width="16" height="16" />
      <path d="M4 9h16M9 9v11" />
    </Svg>
  );
}

export function IconType(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 19 9.5 5h1L16 19M6 14.5h8M15 19l3-7 3 7M16 16.5h4" />
    </Svg>
  );
}

export function IconPaper(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M6 3.5h9l3.5 3.5v13.5H6z" />
      <path d="M15 3.5V7h3.5M9 11h6M9 14.5h6M9 18h3.5" />
    </Svg>
  );
}

export function IconEye(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M2.8 12S6.2 6 12 6s9.2 6 9.2 6-3.4 6-9.2 6-9.2-6-9.2-6z" />
      <circle cx="12" cy="12" r="2.6" />
    </Svg>
  );
}

export function IconFullscreen(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />
    </Svg>
  );
}

export function IconSparkle(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 3.5c.6 4.6 2.4 6.4 7 7-4.6.6-6.4 2.4-7 7-.6-4.6-2.4-6.4-7-7 4.6-.6 6.4-2.4 7-7z" />
      <path d="M19 16.5c.2 1.5.8 2.1 2.3 2.3-1.5.2-2.1.8-2.3 2.3-.2-1.5-.8-2.1-2.3-2.3 1.5-.2 2.1-.8 2.3-2.3z" />
    </Svg>
  );
}

export function IconLibrary(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 5h4v14H4zM10 5h4v14h-4z" />
      <path d="m16.4 5.8 3.7-1L22 18.5l-3.7 1z" />
    </Svg>
  );
}

export function IconHistory(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5L4.5 9" />
      <path d="M4.5 4.5V9H9M12 7.5V12l3 1.8" />
    </Svg>
  );
}

export function IconCompare(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3.5" y="4.5" width="7.5" height="15" />
      <rect x="13" y="4.5" width="7.5" height="15" />
      <path d="M5.7 8.2h3.1M5.7 11.2h3.1M15.2 8.2h3.1M15.2 11.2h3.1" />
    </Svg>
  );
}
