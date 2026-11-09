/** The 米字格 practice grid: outer frame plus dashed centre and diagonal lines. */
export function MiZiGeBackdrop({
  className = 'text-primary/35',
  frame = true,
  lineWidth = 0.6,
}: {
  className?: string;
  /** Square outer frame; off inside rounded tiles that draw their own edge. */
  frame?: boolean;
  lineWidth?: number;
}) {
  return (
    <svg
      viewBox="0 0 100 100"
      className={`absolute inset-0 w-full h-full pointer-events-none ${className}`}
      aria-hidden="true"
      preserveAspectRatio="none"
    >
      {frame && <rect x="1" y="1" width="98" height="98" fill="none" stroke="currentColor" strokeWidth="1.2" />}
      <g stroke="currentColor" strokeWidth={lineWidth} strokeDasharray="3 3" fill="none">
        <line x1="50" y1="0" x2="50" y2="100" />
        <line x1="0" y1="50" x2="100" y2="50" />
        <line x1="0" y1="0" x2="100" y2="100" />
        <line x1="100" y1="0" x2="0" y2="100" />
      </g>
    </svg>
  );
}

/** Animated equalizer bars shown on an audio button while it is playing. */
export function EqualizerBars({ className = '' }: { className?: string }) {
  return (
    <span className={`eq-bars ${className}`} aria-hidden="true">
      <span />
      <span />
      <span />
      <span />
    </span>
  );
}
