/**
 * Compares a hand-drawn stroke with the reference stroke medians of a
 * character (0..100 box). Used by the writing practice to accept a stroke, or
 * explain why it was not accepted: wrong order, reversed direction or shape.
 */

export type StrokeCheckStatus = 'correct' | 'reversed' | 'wrong-order' | 'mismatch' | 'too-short';

export interface StrokeCheckResult {
  status: StrokeCheckStatus;
  /** 0..100, how close the drawing is to the stroke it was judged against. */
  accuracy: number;
  expectedIndex: number;
  /** For "wrong-order": the stroke that was drawn instead. */
  matchedIndex: number | null;
}

type Pt = number[];

const SAMPLES = 16;
const MATCH_DISTANCE = 15;
const MIN_USER_LENGTH = 4;

function pathLength(points: Pt[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  }
  return total;
}

/** Evenly spaced points along the polyline. */
export function resampleStroke(points: Pt[], n = SAMPLES): Pt[] {
  if (points.length === 0) return [];
  if (points.length === 1) return Array.from({ length: n }, () => [points[0][0], points[0][1]]);
  const total = pathLength(points);
  if (total === 0) return Array.from({ length: n }, () => [points[0][0], points[0][1]]);
  const step = total / (n - 1);
  const out: Pt[] = [[points[0][0], points[0][1]]];
  let acc = 0;
  let i = 1;
  let prev = points[0];
  while (out.length < n - 1 && i < points.length) {
    const cur = points[i];
    const seg = Math.hypot(cur[0] - prev[0], cur[1] - prev[1]);
    if (acc + seg >= step && seg > 0) {
      const t = (step - acc) / seg;
      const p = [prev[0] + (cur[0] - prev[0]) * t, prev[1] + (cur[1] - prev[1]) * t];
      out.push(p);
      prev = p;
      acc = 0;
    } else {
      acc += seg;
      prev = cur;
      i++;
    }
  }
  const last = points[points.length - 1];
  while (out.length < n) out.push([last[0], last[1]]);
  return out;
}

function meanDistance(a: Pt[], b: Pt[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.hypot(a[i][0] - b[i][0], a[i][1] - b[i][1]);
  return sum / a.length;
}

export interface StrokeComparison {
  distance: number;
  reversedDistance: number;
  lengthRatio: number;
  targetLength: number;
}

export function compareStroke(user: Pt[], target: Pt[]): StrokeComparison {
  const u = resampleStroke(user);
  const t = resampleStroke(target);
  const targetLength = pathLength(target);
  return {
    distance: meanDistance(u, t),
    reversedDistance: meanDistance([...u].reverse(), t),
    lengthRatio: targetLength > 0 ? pathLength(user) / targetLength : 1,
    targetLength,
  };
}

function isMatch(c: StrokeComparison): boolean {
  // Dots and short ticks: length ratio is meaningless, position is what counts.
  if (c.targetLength < 10) return c.distance <= MATCH_DISTANCE - 2;
  return c.distance <= MATCH_DISTANCE && c.lengthRatio >= 0.35 && c.lengthRatio <= 2.6;
}

function isReversedMatch(c: StrokeComparison): boolean {
  if (c.targetLength < 10) return false;
  return (
    c.reversedDistance <= MATCH_DISTANCE &&
    c.reversedDistance < c.distance * 0.6 &&
    c.lengthRatio >= 0.35 &&
    c.lengthRatio <= 2.6
  );
}

export function accuracyFromDistance(distance: number): number {
  return Math.round(Math.max(0, Math.min(100, 100 - distance * 2.6)));
}

/**
 * Judge `user` as the stroke at `expectedIndex`. Strokes before it are
 * considered written already.
 */
export function checkStroke(user: Pt[], targets: Pt[][], expectedIndex: number): StrokeCheckResult {
  const base = { expectedIndex, matchedIndex: null as number | null };
  if (!user || user.length < 2 || pathLength(user) < MIN_USER_LENGTH) {
    return { ...base, status: 'too-short', accuracy: 0 };
  }
  const target = targets[expectedIndex];
  if (!target || target.length < 2) {
    // No reference data for this stroke: accept any deliberate stroke.
    return { ...base, status: 'correct', accuracy: 90 };
  }

  const expected = compareStroke(user, target);
  if (isMatch(expected)) {
    return { ...base, status: 'correct', accuracy: accuracyFromDistance(expected.distance) };
  }
  if (isReversedMatch(expected)) {
    return { ...base, status: 'reversed', accuracy: accuracyFromDistance(expected.reversedDistance) };
  }

  let best: { index: number; distance: number } | null = null;
  for (let j = expectedIndex + 1; j < targets.length; j++) {
    if (!targets[j] || targets[j].length < 2) continue;
    const c = compareStroke(user, targets[j]);
    if (isMatch(c) && (!best || c.distance < best.distance)) best = { index: j, distance: c.distance };
  }
  if (best) {
    return {
      expectedIndex,
      matchedIndex: best.index,
      status: 'wrong-order',
      accuracy: accuracyFromDistance(expected.distance),
    };
  }
  return { ...base, status: 'mismatch', accuracy: accuracyFromDistance(expected.distance) };
}
