import React from 'react';
import { ImageOff } from 'lucide-react';
import { ProgressiveImage } from './ProgressiveImage';

export interface SafeImageProps {
  src?: string;
  alt: string;
  hanzi?: string;
  pinyin?: string;
  meaning?: string;
  className?: string;
  loading?: 'lazy' | 'eager';
  fallbackNode?: React.ReactNode;
  onImageLoaded?: () => void;
  onImageError?: () => void;
  testId?: string;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  hanzi = '漢',
  pinyin = '',
  meaning = '',
  className = 'w-full h-full object-cover',
  loading = 'lazy',
  fallbackNode,
  onImageLoaded,
  onImageError,
  testId = 'vocab-active-photo-img',
}) => (
  <ProgressiveImage
    src={src}
    alt={alt || `Minh họa từ ${hanzi}${pinyin ? ` (${pinyin})` : ''}${meaning ? ` — ${meaning}` : ''}`}
    loading={loading}
    data-testid={testId}
    referrerPolicy="no-referrer"
    className={className}
    fallback={fallbackNode || (
      <div className="safe-image-fallback-copy">
        <span lang="zh-CN" className="font-hanzi safe-image-fallback-hanzi">{hanzi}</span>
        {pinyin && <span className="safe-image-fallback-pinyin">{pinyin}</span>}
        {meaning && <span className="safe-image-fallback-meaning">{meaning}</span>}
        {!meaning && <ImageOff size={19} aria-hidden="true" />}
      </div>
    )}
    onImageLoaded={onImageLoaded}
    onImageError={onImageError}
  />
);
