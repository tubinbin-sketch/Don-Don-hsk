import React from 'react';
import { ProgressiveImage } from '../ProgressiveImage';

/** 汉萌羊 brand mark (the sheep). Decorative by default; pass `alt` to expose it. */
export function SheepLogo({ className = 'h-9 w-9', alt = '' }: { className?: string; alt?: string }) {
  return (
    <ProgressiveImage
      src="/brand/sheep-logo-96.png"
      srcSet="/brand/sheep-logo-96.png 1x, /brand/sheep-logo.png 3x"
      alt={alt}
      loading="eager"
      fetchPriority="high"
      aria-hidden={alt ? undefined : true}
      width={96}
      height={96}
      decoding="async"
      draggable={false}
      className={`${className} select-none object-contain`}
    />
  );
}
