/**
 * Linear interpolation between `start` and `end` by factor `t`.
 */
export function lerp(start: number, end: number, t: number): number {
  return start + (end - start) * t;
}

/**
 * Clamp `value` inclusively between `min` and `max`.
 */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Map `value` from `[inMin, inMax]` to `[outMin, outMax]`.
 * Clamps to `[outMin, outMax]` by default.
 */
export function mapRange(
  value: number,
  inMin: number,
  inMax: number,
  outMin: number,
  outMax: number,
  shouldClamp = true
): number {
  if (inMax === inMin) return outMin;
  const normalized = (value - inMin) / (inMax - inMin);
  const mapped = outMin + normalized * (outMax - outMin);
  if (!shouldClamp) return mapped;
  return outMin < outMax
    ? clamp(mapped, outMin, outMax)
    : clamp(mapped, outMax, outMin);
}

/**
 * Constrain a 2D offset `(x, y)` inside an ellipse with radii `(rx, ry)`.
 */
export function ellipticalClamp(
  x: number,
  y: number,
  rx: number,
  ry: number
): { x: number; y: number } {
  if (rx <= 0 || ry <= 0) return { x: 0, y: 0 };
  const nx = x / rx;
  const ny = y / ry;
  const distSq = nx * nx + ny * ny;
  if (distSq <= 1) {
    return { x, y };
  }
  const scale = 1 / Math.sqrt(distSq);
  return {
    x: x * scale,
    y: y * scale,
  };
}
