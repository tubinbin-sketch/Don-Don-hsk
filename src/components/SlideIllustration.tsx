import React, { useMemo, useState } from 'react';
import { Check, ImageOff, Link2, RefreshCw, X } from 'lucide-react';
import { IllustrationCategoryKey } from '../data/chineseData';
import {
  getSavedCustomVocabImage,
  resolveSemanticVisualProfile,
  saveCustomVocabImage,
} from '../utils/vocabVisualEngine';
import { SafeImage } from './SafeImage';

interface SlideIllustrationProps {
  illustrationKey: IllustrationCategoryKey;
  hanzi?: string;
  hideWord?: boolean;
  pinyin?: string;
  meaning?: string;
  exampleHanzi?: string;
  exampleMeaning?: string;
  imageUrl?: string;
  className?: string;
  onUpdateImageUrl?: (newUrl: string) => void;
}

export function SlideIllustration(props: SlideIllustrationProps) {
  return <IllustrationFrame key={JSON.stringify([props.hanzi, props.imageUrl])} {...props} />;
}

const IllustrationFrame: React.FC<SlideIllustrationProps> = ({
  illustrationKey,
  hanzi = '',
  hideWord = false,
  pinyin = '',
  meaning = '',
  exampleHanzi = '',
  exampleMeaning = '',
  imageUrl,
  className = 'w-full',
  onUpdateImageUrl,
}) => {
  const label = hideWord ? '？' : hanzi;
  const [photoAngleIdx, setPhotoAngleIdx] = useState(0);
  const [savedCustomUrl, setSavedCustomUrl] = useState<string | undefined>(() => getSavedCustomVocabImage(hanzi));
  const [isCustomUrlEditorOpen, setIsCustomUrlEditorOpen] = useState(false);
  const initialUrl = savedCustomUrl || imageUrl;
  const [customUrlInput, setCustomUrlInput] = useState(initialUrl?.startsWith('/') ? '' : initialUrl || '');
  const [loadedUrl, setLoadedUrl] = useState<string>();
  const [imageError, setImageError] = useState(false);

  const semanticProfile = useMemo(
    () => resolveSemanticVisualProfile(hanzi, meaning, pinyin, savedCustomUrl || imageUrl, exampleHanzi, exampleMeaning),
    [hanzi, meaning, pinyin, savedCustomUrl, imageUrl, exampleHanzi, exampleMeaning]
  );
  const availablePhotos = semanticProfile.photoUrls;
  const safeAngleIdx = photoAngleIdx % Math.max(1, availablePhotos.length);
  const activePhotoUrl = availablePhotos[safeAngleIdx];
  const imageLoaded = loadedUrl === activePhotoUrl;

  const handleCyclePhotoAngle = () => {
    if (availablePhotos.length <= 1) return;
    setLoadedUrl(undefined);
    setImageError(false);
    setPhotoAngleIdx((previous) => (previous + 1) % availablePhotos.length);
  };

  const handleApplyCustomUrl = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = customUrlInput.trim();
    if (!trimmed) {
      saveCustomVocabImage(hanzi, null);
      setSavedCustomUrl(undefined);
      setImageError(false);
      onUpdateImageUrl?.('');
      setPhotoAngleIdx(0);
      setIsCustomUrlEditorOpen(false);
      return;
    }
    saveCustomVocabImage(hanzi, trimmed);
    setSavedCustomUrl(trimmed);
    setPhotoAngleIdx(0);
    setImageError(false);
    setIsCustomUrlEditorOpen(false);
    onUpdateImageUrl?.(trimmed);
  };

  return (
    <div
      className={`vocab-visual-engine-frame relative ${className} group select-none overflow-hidden rounded-2xl`}
      data-testid="vocab-visual-engine-frame"
      data-archetype={semanticProfile.archetype}
      data-hanzi={label}
      data-illustration-key={illustrationKey}
    >
      <div className="scene-art-stage" aria-busy={!imageLoaded && !imageError}>
        {!imageLoaded && !imageError && <div className="scene-image-skeleton" aria-hidden="true" />}
        <SafeImage
          key={activePhotoUrl}
          src={activePhotoUrl}
          alt={hideWord ? `Minh họa cho ${meaning}` : `Minh họa cho ${hanzi} — ${meaning}`}
          hanzi={hanzi}
          pinyin={pinyin}
          meaning={meaning}
          testId="vocab-active-photo-img"
          className="scene-photo"
          fallbackNode={(
            <div className="scene-image-fallback">
              <span lang="zh-CN" className="font-hanzi scene-image-fallback-hanzi">{label || '汉语'}</span>
              {!hideWord && pinyin && <span className="scene-image-fallback-pinyin">{pinyin}</span>}
              {meaning && <span className="scene-image-fallback-meaning">{meaning}</span>}
              <ImageOff size={17} aria-hidden="true" />
            </div>
          )}
          onImageLoaded={() => {
            setLoadedUrl(activePhotoUrl);
            setImageError(false);
          }}
          onImageError={() => {
            if (safeAngleIdx < availablePhotos.length - 1) {
              setPhotoAngleIdx((previous) => previous + 1);
            } else {
              setImageError(true);
            }
          }}
        />
      </div>

      <div className="scene-caption">
        <span className="scene-caption-copy">
          <strong lang="zh-CN" className="font-hanzi scene-caption-hanzi">{label}</strong>
          <span className="scene-caption-translation">{!hideWord && pinyin}{!hideWord && pinyin && meaning ? ' · ' : ''}{meaning}</span>
        </span>
        {availablePhotos.length > 1 && (
          <span data-testid="vocab-photo-angle-badge" className="scene-caption-count">{safeAngleIdx + 1}/{availablePhotos.length}</span>
        )}
      </div>

      <div className="scene-controls">
        {availablePhotos.length > 1 && (
          <button type="button" data-testid="cycle-vocab-image-btn" onClick={handleCyclePhotoAngle} title="Đổi ảnh minh họa" aria-label="Đổi ảnh minh họa" className="scene-control-button">
            <RefreshCw size={16} aria-hidden="true" />
          </button>
        )}
        {!hideWord && <button type="button" data-testid="open-custom-image-url-btn" onClick={() => setIsCustomUrlEditorOpen((open) => !open)} title="Dán link ảnh tùy chọn" aria-label="Tùy chỉnh ảnh minh họa" aria-expanded={isCustomUrlEditorOpen} className="scene-control-button">
          <Link2 size={16} aria-hidden="true" />
        </button>}
      </div>

      {!hideWord && isCustomUrlEditorOpen && (
        <form onSubmit={handleApplyCustomUrl} data-testid="custom-vocab-image-form" className="scene-image-editor">
          <div className="scene-image-editor-heading">
            <span><Link2 size={15} aria-hidden="true" /> Ảnh minh họa cho “{hanzi}”</span>
            <button type="button" onClick={() => setIsCustomUrlEditorOpen(false)} aria-label="Đóng khung cập nhật ảnh"><X size={16} /></button>
          </div>
          <div className="scene-image-editor-actions">
            <input
              type="url"
              value={customUrlInput}
              onChange={(event) => setCustomUrlInput(event.target.value)}
              placeholder="Dán liên kết ảnh, hoặc để trống để dùng ảnh mặc định"
              aria-label={`Đường dẫn ảnh minh họa tùy chỉnh cho từ ${hanzi}`}
              data-testid="custom-vocab-image-input"
            />
            <button type="submit" data-testid="apply-custom-vocab-image-btn"><Check size={15} aria-hidden="true" /> Lưu ảnh</button>
          </div>
        </form>
      )}
    </div>
  );
};
