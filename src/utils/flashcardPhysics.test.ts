import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_VOCAB_SLIDES } from '../data/chineseData';
import {
  buildFlashcardMemoryTip,
  computeStackCardStyle,
  computeSwipeVisualState,
  mapGradeToSwipeSpec,
  resolveSwipeRelease,
  SWIPE_THRESHOLD_PX,
} from './flashcardPhysics';

test('1. 3D Stacked Deck Layout: Index 0, 1, 2 match exact Z-axis depth specs and interpolate smoothly during drag', () => {
  const card0 = computeStackCardStyle(0, 0);
  const card1 = computeStackCardStyle(1, 0);
  const card2 = computeStackCardStyle(2, 0);

  assert.equal(card0.scale, 1);
  assert.equal(card0.translateY, 0);
  assert.equal(card0.opacity, 1);
  assert.equal(card0.zIndex, 30);

  assert.equal(card1.scale, 0.95);
  assert.equal(card1.translateY, 14);
  assert.equal(card1.opacity, 0.75);
  assert.equal(card1.zIndex, 20);

  assert.equal(card2.scale, 0.9);
  assert.equal(card2.translateY, 28);
  assert.equal(card2.opacity, 0.45);
  assert.equal(card2.zIndex, 10);

  // At full drag progress (1.0), Index 1 reaches Index 0's position & scale
  const card1Promoted = computeStackCardStyle(1, 1);
  assert.equal(card1Promoted.scale, 1);
  assert.equal(card1Promoted.translateY, 0);
  assert.equal(card1Promoted.opacity, 1);
});

test('2. Tinder-style Drag Tilt & Dynamic Stamp Overlay: Right (>40px), Left (<-40px), Up (<-50px)', () => {
  // Neutral zone
  const neutral = computeSwipeVisualState(20, -15);
  assert.equal(neutral.direction, null);
  assert.equal(neutral.stampOpacity, 0);
  assert.equal(neutral.rotateZ, 1.2); // 20 * 0.06

  // Drag right > 40px -> Emerald glow & [ĐÃ NHỚ · +3 NGÀY]
  const rightDrag = computeSwipeVisualState(85, 5);
  assert.equal(rightDrag.direction, 'right');
  assert.equal(rightDrag.grade, 'good');
  assert.equal(rightDrag.glowTone, 'emerald');
  assert.equal(rightDrag.stampLabel, 'ĐÃ NHỚ · +3 NGÀY');
  assert.equal(rightDrag.rotateZ, 5.1); // 85 * 0.06
  assert.ok(rightDrag.stampOpacity > 0.4 && rightDrag.stampOpacity <= 1);

  // Drag left < -40px -> Coral glow & [CẦN ÔN LẠI · <10 PHÚT]
  const leftDrag = computeSwipeVisualState(-90, 8);
  assert.equal(leftDrag.direction, 'left');
  assert.equal(leftDrag.grade, 'forgot');
  assert.equal(leftDrag.glowTone, 'coral');
  assert.equal(leftDrag.stampLabel, 'CẦN ÔN LẠI · <10 PHÚT');
  assert.equal(leftDrag.rotateZ, -5.4); // -90 * 0.06
  assert.ok(leftDrag.stampOpacity > 0.5 && leftDrag.stampOpacity <= 1);

  // Drag up < -50px -> Gold glow & [THUỘC LÒNG · +7 NGÀY]
  const upDrag = computeSwipeVisualState(10, -95);
  assert.equal(upDrag.direction, 'up');
  assert.equal(upDrag.grade, 'mastered');
  assert.equal(upDrag.glowTone, 'gold');
  assert.equal(upDrag.stampLabel, 'THUỘC LÒNG · +7 NGÀY');
  assert.ok(upDrag.stampOpacity > 0.5 && upDrag.stampOpacity <= 1);
});

test('3. Swipe Threshold (110px or fast flick velocity) vs Elastic Spring-back', () => {
  assert.equal(SWIPE_THRESHOLD_PX, 110);

  // Below threshold with slow velocity -> spring-back
  const springBack = resolveSwipeRelease(75, -20, 0.2, -0.1);
  assert.equal(springBack.triggered, false);
  assert.equal(springBack.direction, null);

  // Exceeds right threshold (>= 110px) -> triggers right ('good')
  const rightByDist = resolveSwipeRelease(115, 4, 0.1, 0);
  assert.equal(rightByDist.triggered, true);
  assert.equal(rightByDist.direction, 'right');
  assert.equal(rightByDist.grade, 'good');

  // Fast flick left even at 60px -> triggers left ('forgot')
  const leftByFlick = resolveSwipeRelease(-60, 0, -0.85, 0);
  assert.equal(leftByFlick.triggered, true);
  assert.equal(leftByFlick.direction, 'left');
  assert.equal(leftByFlick.grade, 'forgot');

  // Exceeds upward threshold (<= -110px) -> triggers up ('mastered')
  const upByDist = resolveSwipeRelease(12, -118, 0, -0.3);
  assert.equal(upByDist.triggered, true);
  assert.equal(upByDist.direction, 'up');
  assert.equal(upByDist.grade, 'mastered');
});

test('4. Grade Buttons & Shortcuts map to Tinder fly-out trajectories and Memory Tip builder returns rich tip', () => {
  assert.equal(mapGradeToSwipeSpec('forgot').direction, 'left');
  assert.equal(mapGradeToSwipeSpec('hard').direction, 'left');
  assert.equal(mapGradeToSwipeSpec('good').direction, 'right');
  assert.equal(mapGradeToSwipeSpec('mastered').direction, 'up');

  const firstSlide = INITIAL_VOCAB_SLIDES[0];
  const tip = buildFlashcardMemoryTip(firstSlide);
  assert.ok(tip.length > 10, `Expected non-empty memory tip, got: ${tip}`);
});
