import { parseSyllable, type VowelKey } from '../lib/lyrics';
import { clamp } from '../lib/music';

interface SingingMouthProps {
  isPlaying: boolean;
  lyric: string;
  /** Progress through the active note, from 0 to 1. */
  progress: number;
}

interface MouthShape {
  open: number;
  wide: number;
  round: number;
}

const VOWEL_SHAPES: Record<VowelKey, MouthShape> = {
  a: { open: 0.94, wide: 0.9, round: 0 },
  e: { open: 0.56, wide: 1.02, round: 0 },
  i: { open: 0.3, wide: 1.1, round: 0 },
  o: { open: 0.76, wide: 0.68, round: 0.7 },
  u: { open: 0.36, wide: 0.5, round: 1 },
  uh: { open: 0.56, wide: 0.84, round: 0.1 },
  schwa: { open: 0.48, wide: 0.8, round: 0.1 },
};

function mouthShape(lyric: string, isPlaying: boolean, progress: number): MouthShape {
  if (!isPlaying || !lyric) {
    const breath = isPlaying ? 0.16 + 0.05 * Math.sin(progress * Math.PI * 2) : 0.08;
    return { open: breath, wide: 0.98, round: 0.08 };
  }

  const plan = parseSyllable(lyric);
  const main = VOWEL_SHAPES[plan.vowel];
  const glide = plan.glide ? VOWEL_SHAPES[plan.glide] : null;
  const p = clamp(progress, 0, 1);
  const blend = glide ? clamp((p - 0.25) / 0.6, 0, 1) : 0;
  const openShape = glide
    ? main.open + (glide.open - main.open) * blend
    : main.open;
  const wideShape = glide
    ? main.wide + (glide.wide - main.wide) * blend
    : main.wide;
  const roundShape = glide
    ? main.round + (glide.round - main.round) * blend
    : main.round;

  // Close the lips at the start and end of the syllable, like a singer.
  const envelope = 0.28 + 0.72 * Math.sin(Math.PI * clamp(p, 0, 1)) ** 0.55;
  const flutter = 1 + 0.055 * Math.sin(p * Math.PI * 2 * 5.2);
  return {
    open: clamp(openShape * envelope * flutter, 0.05, 1),
    wide: wideShape,
    round: roundShape,
  };
}

/** A translucent animated mouth that sits behind the piano roll grid. */
export function SingingMouth({ isPlaying, lyric, progress }: SingingMouthProps) {
  const shape = mouthShape(lyric, isPlaying, progress);
  const openness = shape.open;
  const width = 112 * shape.wide;
  const height = 7 + openness * 86;
  const cx = 210;
  const cy = 156;
  const upper = cy - height * 0.42;
  const lower = cy + height * 0.58;
  const lip = 5 + openness * 5;

  const upperLip = `M ${cx - width} ${cy}
    C ${cx - width * 0.72} ${upper - lip * 0.9}, ${cx - width * 0.28} ${upper - lip * 0.55}, ${cx} ${upper - lip * 0.2}
    C ${cx + width * 0.28} ${upper - lip * 0.55}, ${cx + width * 0.72} ${upper - lip * 0.9}, ${cx + width} ${cy}
    C ${cx + width * 0.55} ${upper - lip * 0.2}, ${cx + width * 0.25} ${upper + 1}, ${cx} ${upper + 2}
    C ${cx - width * 0.25} ${upper + 1}, ${cx - width * 0.55} ${upper - lip * 0.2}, ${cx - width} ${cy} Z`;

  const lowerLip = `M ${cx - width} ${cy}
    C ${cx - width * 0.78} ${lower + lip * 0.85}, ${cx - width * 0.3} ${lower + lip}, ${cx} ${lower + lip * 0.95}
    C ${cx + width * 0.3} ${lower + lip}, ${cx + width * 0.78} ${lower + lip * 0.85}, ${cx + width} ${cy}
    C ${cx + width * 0.62} ${lower - lip * 0.1}, ${cx + width * 0.25} ${lower - lip * 0.35}, ${cx} ${lower - lip * 0.3}
    C ${cx - width * 0.25} ${lower - lip * 0.35}, ${cx - width * 0.62} ${lower - lip * 0.1}, ${cx - width} ${cy} Z`;

  const mouthRx = (width - 9) * (1 - shape.round * 0.18);
  const mouthRy = Math.max(2.5, height * 0.5);
  const mouthCy = cy + height * 0.06;
  const tongueVisible = openness > 0.2;

  return (
    <div
      className={`singing-mouth${isPlaying ? ' is-singing' : ''}`}
      aria-hidden="true"
      style={{ opacity: isPlaying ? undefined : 0.28 }}
    >
      <svg viewBox="0 0 420 300" role="presentation">
        <defs>
          <radialGradient id="mouth-glow" cx="50%" cy="48%" r="52%">
            <stop offset="0%" stopColor="var(--voice)" stopOpacity="0.22" />
            <stop offset="70%" stopColor="var(--voice)" stopOpacity="0.04" />
            <stop offset="100%" stopColor="var(--voice)" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="mouth-lip" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--voice)" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#ffb7c8" stopOpacity="0.72" />
          </linearGradient>
          <clipPath id="mouth-clip">
            <ellipse cx={cx} cy={mouthCy} rx={mouthRx} ry={mouthRy} />
          </clipPath>
        </defs>

        <ellipse cx={cx} cy={cy - 18} rx={176} ry={128} fill="url(#mouth-glow)" />
        <ellipse
          cx={cx}
          cy={cy - 10}
          rx={158}
          ry={108}
          fill="none"
          stroke="var(--voice)"
          strokeOpacity="0.13"
          strokeWidth="1.6"
          strokeDasharray="5 11"
        />

        {/* soft nose hint above the lips */}
        <path
          d={`M ${cx - 24} 62 Q ${cx - 10} 80 ${cx} 74 Q ${cx + 10} 80 ${cx + 24} 62`}
          fill="none"
          stroke="var(--voice)"
          strokeOpacity="0.22"
          strokeWidth="2.4"
          strokeLinecap="round"
        />

        <path d={lowerLip} fill="url(#mouth-lip)" fillOpacity="0.5" />
        <ellipse
          cx={cx}
          cy={mouthCy}
          rx={mouthRx}
          ry={mouthRy}
          fill="#090c15"
          fillOpacity="0.9"
          stroke="rgba(255,255,255,0.2)"
          strokeWidth="1.2"
        />

        <g clipPath="url(#mouth-clip)">
          {openness > 0.22 && (
            <rect
              x={cx - mouthRx * 0.76}
              y={mouthCy - mouthRy - 3}
              width={mouthRx * 1.52}
              height={Math.max(3, mouthRy * 0.34)}
              rx={3}
              fill="#fff7ee"
              fillOpacity="0.86"
            />
          )}
          {tongueVisible && (
            <ellipse
              cx={cx}
              cy={mouthCy + mouthRy * 0.72}
              rx={mouthRx * 0.66}
              ry={mouthRy * 0.5}
              fill="var(--voice)"
              fillOpacity="0.72"
            />
          )}
        </g>

        <path d={upperLip} fill="url(#mouth-lip)" fillOpacity="0.86" />

        {/* sound rings that move out from the mouth while singing */}
        {isPlaying && (
          <>
            <path
              className="mouth-wave mouth-wave-1"
              d={`M ${cx - width - 26} ${cy - 26} Q ${cx - width - 54} ${cy} ${cx - width - 26} ${cy + 26}`}
              fill="none"
              stroke="var(--voice)"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <path
              className="mouth-wave mouth-wave-2"
              d={`M ${cx - width - 48} ${cy - 40} Q ${cx - width - 86} ${cy} ${cx - width - 48} ${cy + 40}`}
              fill="none"
              stroke="var(--voice)"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path
              className="mouth-wave mouth-wave-1"
              d={`M ${cx + width + 26} ${cy - 26} Q ${cx + width + 54} ${cy} ${cx + width + 26} ${cy + 26}`}
              fill="none"
              stroke="var(--voice)"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <path
              className="mouth-wave mouth-wave-2"
              d={`M ${cx + width + 48} ${cy - 40} Q ${cx + width + 86} ${cy} ${cx + width + 48} ${cy + 40}`}
              fill="none"
              stroke="var(--voice)"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </>
        )}

        <g className="mouth-notes" fill="var(--voice)" fillOpacity="0.5">
          <circle cx="62" cy="96" r="5" />
          <rect x="65" y="70" width="2.4" height="27" rx="1" />
          <circle cx="354" cy="82" r="5" />
          <rect x="357" y="56" width="2.4" height="27" rx="1" />
          <path d="M 357 56 Q 371 59 369 73" fill="none" stroke="var(--voice)" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      </svg>
    </div>
  );
}
