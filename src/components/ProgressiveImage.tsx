import React, { useState } from 'react';
import { ImageOff } from 'lucide-react';

interface ProgressiveImageProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src' | 'alt' | 'loading' | 'onLoad' | 'onError'> {
  src?: string;
  alt: string;
  loading?: 'eager' | 'lazy';
  fallback?: React.ReactNode;
  onImageLoaded?: () => void;
  onImageError?: () => void;
}

/** Keeps image space stable, fades the image in after decode, and gives errors a tidy fallback. */
export function ProgressiveImage({
  src,
  alt,
  loading = 'lazy',
  fallback,
  className = '',
  style,
  onImageLoaded,
  onImageError,
  ...imageProps
}: ProgressiveImageProps) {
  const [imageState, setImageState] = useState<{ src?: string; status: 'loaded' | 'failed' }>({ status: 'loaded' });
  const loaded = imageState.src === src && imageState.status === 'loaded';
  const failed = imageState.src === src && imageState.status === 'failed';

  if (!src || failed) {
    return (
      <div
        role={alt ? 'img' : undefined}
        aria-label={alt || undefined}
        aria-hidden={alt ? undefined : true}
        className={`progressive-image-fallback ${className}`}
        style={style}
      >
        {fallback || <ImageOff size={20} aria-hidden="true" />}
      </div>
    );
  }

  return (
    <img
      {...imageProps}
      src={src}
      alt={alt}
      loading={loading}
      decoding="async"
      className={`progressive-image ${loaded ? 'is-loaded' : ''} ${className}`.trim()}
      style={style}
      onLoad={async ({ currentTarget: image }) => {
        const loadedSrc = image.currentSrc;
        // A new card, source breakpoint or navigation can supersede the decode.
        await image.decode?.().catch(() => undefined);
        if (!image.isConnected || image.currentSrc !== loadedSrc || !image.naturalWidth) return;
        setImageState({ src, status: 'loaded' });
        onImageLoaded?.();
      }}
      onError={() => {
        setImageState({ src, status: 'failed' });
        onImageError?.();
      }}
    />
  );
}
