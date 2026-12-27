export interface Rect {
  x: number; // top-left
  y: number;
  w: number;
  h: number;
}

export interface Collision {
  /** Unit normal pointing from the rect towards the circle centre. */
  nx: number;
  ny: number;
  /** How far the circle penetrates the rect. */
  depth: number;
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const rad = (deg: number) => (deg * Math.PI) / 180;

export function circleRect(cx: number, cy: number, r: number, rect: Rect): Collision | null {
  const px = clamp(cx, rect.x, rect.x + rect.w);
  const py = clamp(cy, rect.y, rect.y + rect.h);
  const dx = cx - px;
  const dy = cy - py;
  const d2 = dx * dx + dy * dy;
  if (d2 > r * r) return null;
  if (d2 > 1e-9) {
    const d = Math.sqrt(d2);
    return { nx: dx / d, ny: dy / d, depth: r - d };
  }
  // Centre is inside the rect: leave through the nearest edge.
  const left = cx - rect.x;
  const right = rect.x + rect.w - cx;
  const top = cy - rect.y;
  const bottom = rect.y + rect.h - cy;
  const m = Math.min(left, right, top, bottom);
  if (m === left) return { nx: -1, ny: 0, depth: r + left };
  if (m === right) return { nx: 1, ny: 0, depth: r + right };
  if (m === top) return { nx: 0, ny: -1, depth: r + top };
  return { nx: 0, ny: 1, depth: r + bottom };
}

/** Mirror a velocity about a surface normal; unchanged if already moving away from the surface. */
export function reflect(vx: number, vy: number, nx: number, ny: number): [number, number] {
  const dot = vx * nx + vy * ny;
  if (dot >= 0) return [vx, vy];
  return [vx - 2 * dot * nx, vy - 2 * dot * ny];
}
