import React, { useMemo, useRef, useState } from 'react';
import { Check, ImageOff, Link2, RefreshCw, Upload, X } from 'lucide-react';
import { IllustrationCategoryKey } from '../data/chineseData';
import {
  getSavedCustomVocabImage,
  resolveSemanticVisualProfile,
  saveCustomVocabImage,
} from '../utils/vocabVisualEngine';
import { pictureByWord } from '../data/pictureWords';
import { useWordImage } from '../hooks/useWordImage';
import { compressVocabImage, isAllowedImageUrl } from '../utils/vocabImageInput';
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
  const cleanHanzi = hanzi.trim();
  const wikiImage = useWordImage(pictureByWord.has(cleanHanzi) ? '' : cleanHanzi);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [editorWarning, setEditorWarning] = useState('');
  const [photoAngleIdx, setPhotoAngleIdx] = useState(0);
  const [savedCustomUrl, setSavedCustomUrl] = useState<string | undefined>(() => getSavedCustomVocabImage(hanzi));
  const [isCustomUrlEditorOpen, setIsCustomUrlEditorOpen] = useState(false);
  const initialUrl = savedCustomUrl || imageUrl;
  const [customUrlInput, setCustomUrlInput] = useState(
    initialUrl?.startsWith('/') || initialUrl?.startsWith('data:') ? '' : initialUrl || ''
  );
  const [loadedUrl, setLoadedUrl] = useState<string>();
  const [failedUrls, setFailedUrls] = useState<string[]>([]);

  const semanticProfile = useMemo(
    () => resolveSemanticVisualProfile(hanzi, meaning, pinyin, savedCustomUrl || imageUrl, exampleHanzi, exampleMeaning),
    [hanzi, meaning, pinyin, savedCustomUrl, imageUrl, exampleHanzi, exampleMeaning]
  );
  const availablePhotos = useMemo(() => {
    const photos = [...semanticProfile.photoUrls];
    if (wikiImage && !photos.includes(wikiImage.url)) {
      // Personal art comes first, then Wikimedia, then the general category.
      photos.splice(photos.length > 1 ? 1 : 0, 0, wikiImage.url);
    }
    return photos.filter(photo => !failedUrls.includes(photo));
  }, [semanticProfile.photoUrls, wikiImage, failedUrls]);
  const safeAngleIdx = photoAngleIdx % Math.max(1, availablePhotos.length);
  const activePhotoUrl = availablePhotos[safeAngleIdx];
  const imageError = !activePhotoUrl;
  const imageLoaded = !imageError && loadedUrl === activePhotoUrl;

  const handleCyclePhotoAngle = () => {
    if (availablePhotos.length <= 1) return;
    setLoadedUrl(undefined);
    setPhotoAngleIdx((previous) => (previous + 1) % availablePhotos.length);
  };

  const applyImage = (url: string) => {
    if (!saveCustomVocabImage(cleanHanzi, url || null)) {
      setEditorWarning('Không lưu được ảnh. Hãy kiểm tra dung lượng và quyền lưu trữ của trình duyệt.');
      return;
    }
    setSavedCustomUrl(url || undefined);
    setCustomUrlInput(url.startsWith('data:') ? '' : url);
    setPhotoAngleIdx(0);
    setFailedUrls([]);
    setEditorWarning('');
    setIsCustomUrlEditorOpen(false);
    // The parent can sync the deck to a class. Local file data stays on this device.
    if (!url.startsWith('data:')) onUpdateImageUrl?.(url);
  };

  const handleApplyCustomUrl = (event: React.FormEvent) => {
    event.preventDefault();
    if (uploading) return;
    const url = customUrlInput.trim();
    if (!isAllowedImageUrl(url, window.location.origin)) {
      setEditorWarning('Nguồn ảnh bị chặn. Hãy chọn “Tải ảnh” hoặc dùng link từ upload.wikimedia.org.');
      return;
    }
    applyImage(url);
  };

  const handleUploadLocalFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setEditorWarning('');
    setUploading(true);
    try {
      const dataUrl = await compressVocabImage(file);
      if (input.isConnected) applyImage(dataUrl);
    } catch {
      if (input.isConnected) setEditorWarning('Không đọc được ảnh. Hãy thử tệp PNG, JPG hoặc WebP khác.');
    } finally {
      setUploading(false);
    }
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
          onImageLoaded={() => setLoadedUrl(activePhotoUrl)}
          onImageError={() => {
            setFailedUrls(previous => [...previous, activePhotoUrl]);
            setPhotoAngleIdx(0);
          }}
        />
      </div>

      <div className="scene-caption">
        <span className="scene-caption-copy">
          <strong lang="zh-CN" className="font-hanzi scene-caption-hanzi">{label}</strong>
          <span className="scene-caption-translation">{!hideWord && pinyin}{!hideWord && pinyin && meaning ? ' · ' : ''}{meaning}</span>
          {wikiImage && activePhotoUrl === wikiImage.url && (
            <a href={wikiImage.pageUrl} target="_blank" rel="noopener noreferrer"
              className="scene-caption-credit" title={`Nguồn ảnh: ${wikiImage.author} (${wikiImage.license})`}>
              Wikimedia · {wikiImage.author} ({wikiImage.license})
            </a>
          )}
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
        {!hideWord && <button type="button" data-testid="open-custom-image-url-btn" onClick={() => {
          setEditorWarning('');
          setIsCustomUrlEditorOpen(open => !open);
        }} title="Tùy chỉnh hoặc tải ảnh minh họa" aria-label="Tùy chỉnh ảnh minh họa" aria-expanded={isCustomUrlEditorOpen} className="scene-control-button">
          <Link2 size={16} aria-hidden="true" />
        </button>}
      </div>

      {!hideWord && isCustomUrlEditorOpen && (
        <form onSubmit={handleApplyCustomUrl} data-testid="custom-vocab-image-form" className="scene-image-editor"
          onKeyDown={event => { if (event.key === 'Escape') setIsCustomUrlEditorOpen(false); }}
          aria-busy={uploading}>
          <div className="scene-image-editor-heading">
            <span><Link2 size={15} aria-hidden="true" /> Ảnh minh họa cho “{hanzi}”</span>
            <button type="button" onClick={() => setIsCustomUrlEditorOpen(false)} aria-label="Đóng khung cập nhật ảnh"><X size={16} /></button>
          </div>
          <div className="scene-image-editor-actions">
            <input
              type="text" inputMode="url" disabled={uploading}
              value={customUrlInput}
              onChange={event => {
                setCustomUrlInput(event.target.value);
                setEditorWarning('');
              }}
              placeholder="Dán link ảnh Wikimedia"
              aria-label={`Đường dẫn ảnh minh họa tùy chỉnh cho từ ${hanzi}`}
              data-testid="custom-vocab-image-input"
            />
            <button type="submit" disabled={uploading} data-testid="apply-custom-vocab-image-btn">
              <Check size={15} aria-hidden="true" /> Lưu
            </button>
            <button type="button" disabled={uploading} className="scene-image-upload-btn"
              onClick={() => fileInputRef.current?.click()} title="Chọn ảnh từ thiết bị">
              <Upload size={15} aria-hidden="true" /> {uploading ? 'Đang nén…' : 'Tải ảnh'}
            </button>
            <input ref={fileInputRef} type="file" accept="image/*" className="hidden"
              onChange={handleUploadLocalFile} data-testid="custom-vocab-image-file" />
          </div>
          {editorWarning
            ? <p className="scene-image-editor-warning" role="alert">{editorWarning}</p>
            : <p className="scene-image-editor-help">Ảnh từ máy chỉ lưu trên thiết bị này. Để trống rồi bấm Lưu để dùng ảnh mặc định.</p>}
        </form>
      )}
    </div>
  );
};
