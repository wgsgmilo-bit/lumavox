import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 18, children, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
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

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="lv-logo-gradient" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff9279" />
          <stop offset="1" stopColor="#55e0d1" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="13" fill="url(#lv-logo-gradient)" />
      <path
        d="M8.8 23.6c2.5-8.4 5-8.4 7.5 0s5 8.4 7.5 0 5-8.4 7.5 0"
        fill="none"
        stroke="#09121a"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <circle cx="31.2" cy="10.2" r="2" fill="#09121a" />
    </svg>
  );
}

export function PlayIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M8.2 5.4v13.2L19 12 8.2 5.4Z" fill="currentColor" />
    </svg>
  );
}

export function PauseIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" />
      <rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" />
    </svg>
  );
}

export function SkipBackIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M18.5 6.2 9.5 12l9 5.8V6.2Z" fill="currentColor" stroke="none" />
      <path d="M6 6v12" />
    </Svg>
  );
}

export function LoopIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="m17 2.5 3.2 3.2L17 8.9" />
      <path d="M4 11.2V9.8a4.1 4.1 0 0 1 4.1-4.1h12.1" />
      <path d="m7 21.5-3.2-3.2L7 15.1" />
      <path d="M20 12.8v1.4a4.1 4.1 0 0 1-4.1 4.1H3.8" />
    </Svg>
  );
}

export function DownloadIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 3.5v11.2" />
      <path d="m7.6 10.4 4.4 4.4 4.4-4.4" />
      <path d="M5 20h14" />
    </Svg>
  );
}

export function UploadIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 20.5V9.3" />
      <path d="m7.6 13.6 4.4-4.4 4.4 4.4" />
      <path d="M5 4h14" />
    </Svg>
  );
}

export function TrashIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4.5 7h15" />
      <path d="M9.5 7V4.8h5V7" />
      <path d="m6.5 7 .8 12.2h9.4L17.5 7" />
      <path d="M10.2 10.5v5.5M13.8 10.5v5.5" />
    </Svg>
  );
}

export function PencilIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="m4.2 19.8.9-4.2L16.3 4.4a2.1 2.1 0 0 1 3 3L8.1 18.6l-3.9 1.2Z" />
      <path d="m14.8 5.9 3 3" />
    </Svg>
  );
}

export function LockIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="4.5" y="10.5" width="15" height="10" rx="2.4" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
      <circle cx="12" cy="15.5" r="1.1" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function SlidersIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 7h5M15 7h5M4 17h9M19 17h1" />
      <circle cx="12" cy="7" r="2.4" />
      <circle cx="16" cy="17" r="2.4" />
    </Svg>
  );
}

export function SparkleIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 3.5c.6 4.5 2.5 6.4 7 7-4.5.6-6.4 2.5-7 7-.6-4.5-2.5-6.4-7-7 4.5-.6 6.4-2.5 7-7Z" />
      <path d="M19 16.5c.2 1.6.9 2.3 2.5 2.5-1.6.2-2.3.9-2.5 2.5-.2-1.6-.9-2.3-2.5-2.5 1.6-.2 2.3-.9 2.5-2.5Z" />
    </Svg>
  );
}

export function MusicNoteIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M9.5 17.5V5.8L19 4v11.7" />
      <ellipse cx="6.8" cy="17.6" rx="2.8" ry="2.2" transform="rotate(-12 6.8 17.6)" />
      <ellipse cx="16.3" cy="15.8" rx="2.8" ry="2.2" transform="rotate(-12 16.3 15.8)" />
    </Svg>
  );
}

export function ResetIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M20 12a8 8 0 1 1-2.4-5.7" />
      <path d="M20 4.5v4h-4" />
    </Svg>
  );
}

export function MinusIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M6 12h12" />
    </Svg>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 6v12M6 12h12" />
    </Svg>
  );
}

export function ArrowRightIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </Svg>
  );
}

export function SearchIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="10.8" cy="10.8" r="6.3" />
      <path d="m15.5 15.5 4.2 4.2" />
    </Svg>
  );
}

export function ExternalLinkIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M13.5 4.5h6v6" />
      <path d="m19.5 4.5-8.2 8.2" />
      <path d="M18 13.8v4.7a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6h4.7" />
    </Svg>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="m6 6 12 12M18 6 6 18" />
    </Svg>
  );
}

export function ChevronDownIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="m6 9 6 6 6-6" />
    </Svg>
  );
}
