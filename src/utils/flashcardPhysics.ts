import type { VocabSlide } from '../data/chineseData';
import { getCharacterInsight, getWordInsight } from './lessonInsights';

export type FlashcardGrade = 'forgot' | 'hard' | 'good' | 'mastered';
export type SwipeDirection = 'left' | 'right' | 'up';
export type SwipeGlowTone = 'emerald' | 'coral' | 'gold';

export const SWIPE_THRESHOLD_PX = 110;
export const SWIPE_VELOCITY_THRESHOLD = 0.65; // px/ms

export interface StackCardGeometry {
  stackIndex: number;
  scale: number;
  translateY: number;
  opacity: number;
  zIndex: number;
  blurPx: number;
  transform: string;
}

/**
 * Computes the 3D Z-axis stack geometry for up to 3 visible cards:
 * - Index 0: scale(1), translateY(0), opacity(1), z-index(30)
 * - Index 1: scale(0.95), translateY(14px), opacity(0.75), z-index(20)
 * - Index 2: scale(0.90), translateY(28px), opacity(0.45), z-index(10)
 * When the top card is dragged (`dragProgress` 0..1), lower cards subtly
 * interpolate toward the next slot up.
 */
export function computeStackCardStyle(
  stackIndex: number,
  dragProgress = 0
): StackCardGeometry {
  const clampedProgress = Math.max(0, Math.min(1, dragProgress));

  if (stackIndex <= 0) {
    return {
      stackIndex: 0,
      scale: 1,
      translateY: 0,
      opacity: 1,
      zIndex: 30,
      blurPx: 0,
      transform: 'translate3d(0, 0px, 0) scale(1)',
    };
  }

  if (stackIndex === 1) {
    const scale = Number((0.95 + 0.05 * clampedProgress).toFixed(4));
    const translateY = Number((14 * (1 - clampedProgress)).toFixed(2));
    const opacity = Number((0.75 + 0.25 * clampedProgress).toFixed(3));
    const blurPx = Number((0.6 * (1 - clampedProgress)).toFixed(2));
    return {
      stackIndex: 1,
      scale,
      translateY,
      opacity,
      zIndex: 20,
      blurPx,
      transform: `translate3d(0, ${translateY}px, -24px) scale(${scale})`,
    };
  }

  const scale = Number((0.9 + 0.05 * clampedProgress).toFixed(4));
  const translateY = Number((28 - 14 * clampedProgress).toFixed(2));
  const opacity = Number((0.45 + 0.3 * clampedProgress).toFixed(3));
  const blurPx = Number((1.2 * (1 - 0.5 * clampedProgress)).toFixed(2));
  return {
    stackIndex: 2,
    scale,
    translateY,
    opacity,
    zIndex: 10,
    blurPx,
    transform: `translate3d(0, ${translateY}px, -48px) scale(${scale})`,
  };
}

export interface SwipeVisualState {
  deltaX: number;
  deltaY: number;
  rotateZ: number;
  dragProgress: number;
  direction: SwipeDirection | null;
  grade: FlashcardGrade | null;
  stampLabel: string;
  stampOpacity: number;
  glowTone: SwipeGlowTone | null;
}

/**
 * Calculates real-time drag tilt (`rotateZ = deltaX * 0.06deg`), active stamp
 * overlay, and edge glow color during pointer/touch drag.
 */
export function computeSwipeVisualState(
  deltaX: number,
  deltaY: number
): SwipeVisualState {
  const rawRot = deltaX * 0.06;
  const rotateZ = Number(Math.max(-22, Math.min(22, rawRot)).toFixed(2));
  const dist = Math.hypot(deltaX, deltaY);
  const dragProgress = Number(Math.min(1, dist / SWIPE_THRESHOLD_PX).toFixed(3));

  // Upward swipe check: deltaY < -50px and primarily vertical
  if (deltaY < -50 && Math.abs(deltaY) >= Math.abs(deltaX) * 0.85) {
    const stampOpacity = Number(
      Math.min(1, Math.max(0.15, (Math.abs(deltaY) - 50) / (SWIPE_THRESHOLD_PX - 40))).toFixed(3)
    );
    return {
      deltaX,
      deltaY,
      rotateZ,
      dragProgress,
      direction: 'up',
      grade: 'mastered',
      stampLabel: 'THUỘC LÒNG · +7 NGÀY',
      stampOpacity,
      glowTone: 'gold',
    };
  }

  // Right swipe check: deltaX > 40px
  if (deltaX > 40) {
    const stampOpacity = Number(
      Math.min(1, Math.max(0.15, (deltaX - 40) / (SWIPE_THRESHOLD_PX - 35))).toFixed(3)
    );
    return {
      deltaX,
      deltaY,
      rotateZ,
      dragProgress,
      direction: 'right',
      grade: 'good',
      stampLabel: 'ĐÃ NHỚ · +3 NGÀY',
      stampOpacity,
      glowTone: 'emerald',
    };
  }

  // Left swipe check: deltaX < -40px
  if (deltaX < -40) {
    const stampOpacity = Number(
      Math.min(1, Math.max(0.15, (Math.abs(deltaX) - 40) / (SWIPE_THRESHOLD_PX - 35))).toFixed(3)
    );
    return {
      deltaX,
      deltaY,
      rotateZ,
      dragProgress,
      direction: 'left',
      grade: 'forgot',
      stampLabel: 'CẦN ÔN LẠI · <10 PHÚT',
      stampOpacity,
      glowTone: 'coral',
    };
  }

  return {
    deltaX,
    deltaY,
    rotateZ,
    dragProgress,
    direction: null,
    grade: null,
    stampLabel: '',
    stampOpacity: 0,
    glowTone: null,
  };
}

export interface SwipeReleaseOutcome {
  triggered: boolean;
  direction: SwipeDirection | null;
  grade: FlashcardGrade | null;
}

/**
 * Determines whether releasing a dragged card triggers a swipe-out or an
 * elastic spring-back to center.
 * Threshold: 110px displacement OR fast flick velocity (>= 0.65 px/ms with >= 45px travel).
 */
export function resolveSwipeRelease(
  deltaX: number,
  deltaY: number,
  velocityX = 0,
  velocityY = 0
): SwipeReleaseOutcome {
  const isMostlyUp =
    deltaY < 0 && Math.abs(deltaY) >= Math.abs(deltaX) * 0.85;

  if (
    isMostlyUp &&
    (deltaY <= -SWIPE_THRESHOLD_PX ||
      (deltaY <= -50 && velocityY <= -SWIPE_VELOCITY_THRESHOLD))
  ) {
    return {
      triggered: true,
      direction: 'up',
      grade: 'mastered',
    };
  }

  if (
    deltaX >= SWIPE_THRESHOLD_PX ||
    (deltaX >= 45 && velocityX >= SWIPE_VELOCITY_THRESHOLD)
  ) {
    return {
      triggered: true,
      direction: 'right',
      grade: 'good',
    };
  }

  if (
    deltaX <= -SWIPE_THRESHOLD_PX ||
    (deltaX <= -45 && velocityX <= -SWIPE_VELOCITY_THRESHOLD)
  ) {
    return {
      triggered: true,
      direction: 'left',
      grade: 'forgot',
    };
  }

  return {
    triggered: false,
    direction: null,
    grade: null,
  };
}

export interface GradeSwipeSpec {
  grade: FlashcardGrade;
  direction: SwipeDirection;
  stampLabel: string;
  glowTone: SwipeGlowTone;
  exitTransform: string;
}

/**
 * Maps any of the 4 SRS buttons or keyboard shortcuts (1-4 / arrows) to the
 * matching Tinder-style stamp and fly-out trajectory.
 */
export function mapGradeToSwipeSpec(grade: FlashcardGrade): GradeSwipeSpec {
  switch (grade) {
    case 'forgot':
      return {
        grade: 'forgot',
        direction: 'left',
        stampLabel: 'CẦN ÔN LẠI · <10 PHÚT',
        glowTone: 'coral',
        exitTransform: 'translate3d(-120%, 16px, 0) rotate(-22deg)',
      };
    case 'hard':
      return {
        grade: 'hard',
        direction: 'left',
        stampLabel: 'CẦN ÔN LẠI · <10 PHÚT',
        glowTone: 'coral',
        exitTransform: 'translate3d(-120%, 24px, 0) rotate(-18deg)',
      };
    case 'good':
      return {
        grade: 'good',
        direction: 'right',
        stampLabel: 'ĐÃ NHỚ · +3 NGÀY',
        glowTone: 'emerald',
        exitTransform: 'translate3d(120%, 16px, 0) rotate(22deg)',
      };
    case 'mastered':
      return {
        grade: 'mastered',
        direction: 'up',
        stampLabel: 'THUỘC LÒNG · +7 NGÀY',
        glowTone: 'gold',
        exitTransform: 'translate3d(0, -120%, 0) scale(1.04)',
      };
  }
}

/**
 * Builds a concise, high-signal Vietnamese memory tip (Mẹo nhớ nhanh) for the
 * back face of a flashcard using curated word mnemonics or character breakdowns.
 */
export function buildFlashcardMemoryTip(slide: VocabSlide): string {
  const wordInsight = getWordInsight(slide);
  if (wordInsight.mnemonic && wordInsight.mnemonic.trim()) {
    return wordInsight.mnemonic.trim();
  }

  const charTips: string[] = [];
  if (Array.isArray(slide.characters)) {
    for (const ch of slide.characters) {
      const ci = getCharacterInsight(ch);
      if (ci.tip) {
        charTips.push(`${ch.char}: ${ci.tip}`);
      } else if (ci.radicalGlyph && ci.radicalName) {
        charTips.push(`${ch.char} có bộ ${ci.radicalGlyph} (${ci.radicalName})`);
      }
    }
  }

  if (charTips.length > 0) {
    return charTips.slice(0, 2).join(' · ');
  }

  if (slide.hanViet) {
    return `Âm Hán Việt “${slide.hanViet.toUpperCase()}” gắn trực tiếp với nghĩa “${slide.meaning}”.`;
  }

  return `Đặt “${slide.hanzi}” (${slide.pinyin}) vào câu ngắn để nhớ ngữ cảnh nhanh hơn.`;
}
