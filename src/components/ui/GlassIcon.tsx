import React from 'react';
import type { LucideIcon } from 'lucide-react';

export type GlassIconTone = 'primary' | 'gold' | 'success' | 'accent' | 'ink' | 'solid';

const SIZES = {
  xs: { box: 'w-6 h-6 rounded-lg', icon: 'w-3.5 h-3.5' },
  sm: { box: 'w-8 h-8 rounded-[10px]', icon: 'w-4 h-4' },
  md: { box: 'w-10 h-10', icon: 'w-5 h-5' },
  lg: { box: 'w-12 h-12 rounded-2xl', icon: 'w-6 h-6' },
} as const;

/**
 * An icon inside a small liquid-glass tile (soft tint gradient + 1px inner
 * highlight). Use instead of emoji so icons stay crisp and on-theme.
 */
export function GlassIcon({
  icon: Icon,
  tone = 'primary',
  size = 'md',
  className = '',
  filled = false,
}: {
  icon: LucideIcon;
  tone?: GlassIconTone;
  size?: keyof typeof SIZES;
  className?: string;
  /** Fill the glyph (e.g. a lit flame for an active streak). */
  filled?: boolean;
}) {
  const s = SIZES[size];
  return (
    <span className={`glass-icon ${s.box} ${className}`} data-tone={tone} aria-hidden="true">
      <Icon className={`${s.icon} ${filled ? 'fill-current' : ''}`} strokeWidth={2} />
    </span>
  );
}
