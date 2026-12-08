import React, { useEffect, useMemo, useState } from 'react';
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
  pinyin?: string;
  meaning?: string;
  exampleHanzi?: string;
  exampleMeaning?: string;
  imageUrl?: string;
  className?: string;
  onUpdateImageUrl?: (newUrl: string) => void;
}

export const VOCAB_PHOTO_MAP: Record<string, string> = {
  家庭: '/illustrations/family_home.webp', 家: '/illustrations/family_home.webp', 父母: '/illustrations/family_home.webp', 幸福: '/illustrations/family_home.webp',
  咱们: '/illustrations/friends_community.webp', 换: '/illustrations/action_exchange.webp', 空调: '/illustrations/appliance_ac.webp', 洗衣机: '/illustrations/appliance_washer.webp',
  花园: '/illustrations/nature_garden.webp', 挺: '/illustrations/nature_garden.webp', 初中: '/illustrations/school_study.webp', 刻: '/illustrations/time_quarter_clock.webp',
  愿意: '/illustrations/state_willing_heart.webp', 龙: '/illustrations/mythic_dragon.webp', 温暖: '/illustrations/warm-sun.webp', 狗: '/illustrations/animal_dog_cat.webp',
  猫: '/illustrations/animal_dog_cat.webp', 熊猫: '/illustrations/animal_panda_bamboo.webp', 咖啡: '/illustrations/food_coffee_tea.webp', 茶: '/illustrations/food_coffee_tea.webp',
  苹果: '/illustrations/food_cuisine_fruit.webp', 水果: '/illustrations/food_cuisine_fruit.webp', 美食: '/illustrations/food_cuisine_fruit.webp', 菜: '/illustrations/food_cuisine_fruit.webp', 饭: '/illustrations/food_cuisine_fruit.webp',
  交通: '/illustrations/transport_city.webp', 医院: '/illustrations/medical_hospital.webp', 电脑: '/illustrations/tech_device.webp', 手机: '/illustrations/tech_device.webp',
  努力: '/illustrations/work_effort.webp', 坚持: '/illustrations/work_effort.webp', 包容: '/illustrations/friends_community.webp', 融会贯通: '/illustrations/learning-connections.webp',
  冰箱: '/illustrations/appliance_fridge.webp', 卫生间: '/illustrations/appliance_lamp_bath.webp', 灯: '/illustrations/appliance_lamp_bath.webp', 学校: '/illustrations/school_study.webp', 老师: '/illustrations/school_study.webp',
  朋友: '/illustrations/friends_community.webp', 明天: '/illustrations/time_quarter_clock.webp', 照顾: '/illustrations/family_home.webp', 考试: '/illustrations/school_study.webp', 旅行: '/brand/study-landscape.webp',
};

export const SlideIllustration: React.FC<SlideIllustrationProps> = ({
  illustrationKey,
  hanzi = '',
  pinyin = '',
  meaning = '',
  exampleHanzi = '',
  exampleMeaning = '',
  imageUrl,
  className = 'w-full h-full',
  onUpdateImageUrl,
}) => {
  const [photoAngleIdx, setPhotoAngleIdx] = useState(0);
  const [savedCustomUrl, setSavedCustomUrl] = useState<string | undefined>(() => getSavedCustomVocabImage(hanzi));
  const [isCustomUrlEditorOpen, setIsCustomUrlEditorOpen] = useState(false);
  const [customUrlInput, setCustomUrlInput] = useState('');
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    const customFromStorage = getSavedCustomVocabImage(hanzi);
    setSavedCustomUrl(customFromStorage);
    setCustomUrlInput(customFromStorage || imageUrl || '');
    setPhotoAngleIdx(0);
    setImageLoaded(false);
    setImageError(false);
    setIsCustomUrlEditorOpen(false);
  }, [hanzi, imageUrl]);

  const semanticProfile = useMemo(
    () => resolveSemanticVisualProfile(hanzi, meaning, pinyin, savedCustomUrl || imageUrl, exampleHanzi, exampleMeaning),
    [hanzi, meaning, pinyin, savedCustomUrl, imageUrl, exampleHanzi, exampleMeaning]
  );
  const availablePhotos = semanticProfile.photoUrls;
  const safeAngleIdx = photoAngleIdx % Math.max(1, availablePhotos.length);
  const activePhotoUrl = availablePhotos[safeAngleIdx];

  const handleCyclePhotoAngle = () => {
    if (availablePhotos.length <= 1) return;
    setImageError(false);
    setImageLoaded(false);
    setPhotoAngleIdx((previous) => (previous + 1) % availablePhotos.length);
  };

  const handleApplyCustomUrl = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = customUrlInput.trim();
    if (!trimmed) {
      saveCustomVocabImage(hanzi, null);
      setSavedCustomUrl(undefined);
      onUpdateImageUrl?.('');
      setPhotoAngleIdx(0);
      setIsCustomUrlEditorOpen(false);
      return;
    }
    saveCustomVocabImage(hanzi, trimmed);
    setSavedCustomUrl(trimmed);
    setPhotoAngleIdx(0);
    setImageLoaded(false);
    setImageError(false);
    setIsCustomUrlEditorOpen(false);
    onUpdateImageUrl?.(trimmed);
  };

  return (
    <div
      className={`vocab-visual-engine-frame relative ${className} group select-none overflow-hidden rounded-2xl`}
      data-testid="vocab-visual-engine-frame"
      data-archetype={semanticProfile.archetype}
      data-hanzi={hanzi}
      data-illustration-key={illustrationKey}
    >
      <div className="scene-art-stage" aria-busy={!imageLoaded && !imageError}>
        {!imageLoaded && !imageError && <div className="scene-image-skeleton" aria-hidden="true" />}
        <SafeImage
          key={activePhotoUrl}
          src={activePhotoUrl}
          alt={`Minh họa ${semanticProfile.categoryGroupLabel.toLowerCase()} cho từ ${hanzi} (${pinyin}) — ${meaning}${exampleHanzi ? ` · Ví dụ: ${exampleHanzi}` : ''}`}
          hanzi={hanzi}
          pinyin={pinyin}
          meaning={meaning}
          testId="vocab-active-photo-img"
          className="scene-photo"
          fallbackNode={(
            <div className="scene-image-fallback">
              <span lang="zh-CN" className="font-hanzi scene-image-fallback-hanzi">{hanzi || '汉语'}</span>
              {pinyin && <span className="scene-image-fallback-pinyin">{pinyin}</span>}
              {meaning && <span className="scene-image-fallback-meaning">{meaning}</span>}
              <ImageOff size={17} aria-hidden="true" />
            </div>
          )}
          onImageLoaded={() => {
            setImageLoaded(true);
            setImageError(false);
          }}
          onImageError={() => {
            setImageLoaded(false);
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
          <strong lang="zh-CN" className="font-hanzi scene-caption-hanzi">{hanzi}</strong>
          <span className="scene-caption-translation">{pinyin}{pinyin && meaning ? ' · ' : ''}{meaning}</span>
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
        <button type="button" data-testid="open-custom-image-url-btn" onClick={() => setIsCustomUrlEditorOpen((open) => !open)} title="Dán link ảnh tùy chọn" aria-label="Tùy chỉnh ảnh minh họa" aria-expanded={isCustomUrlEditorOpen} className="scene-control-button">
          <Link2 size={16} aria-hidden="true" />
        </button>
      </div>

      {isCustomUrlEditorOpen && (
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
