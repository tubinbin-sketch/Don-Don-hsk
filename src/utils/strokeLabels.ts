type Position = [number, number];

// A badge has radius 3.9 and a .6 outline in the 100 × 100 writing grid.
const GAP = 9;
const inset = (v: number) => Math.min(95, Math.max(5, v));

/** Anchor labels just before each stroke. Resolve collisions once, so labels don't jump during playback. */
export function strokeLabelPositions(medians: number[][][]): (Position | null)[] {
  const placed: Position[] = [];
  return medians.map(points => {
    if (!points.length) return null;
    const [x, y] = points[0];
    const [nextX, nextY] = points[Math.min(2, points.length - 1)];
    const length = Math.hypot(nextX - x, nextY - y) || 1;
    const preferredX = inset(x - 5 * (nextX - x) / length);
    const preferredY = inset(y - 5 * (nextY - y) / length);
    for (let radius = 0; radius <= 100; radius += 2) {
      const count = radius ? 16 : 1;
      for (let step = 0; step < count; step++) {
        const angle = step * 2 * Math.PI / count;
        const cx = inset(preferredX + radius * Math.cos(angle));
        const cy = inset(preferredY + radius * Math.sin(angle));
        if (placed.some(([px, py]) => Math.hypot(px - cx, py - cy) < GAP)) continue;
        const point: Position = [cx, cy];
        placed.push(point);
        return point;
      }
    }
    return null;
  });
}
