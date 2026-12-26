// Trigonometry in curvature k. With r = √|k|, sn(s) is sin(rs)/r, s or sinh(rs)/r,
// and cs(s) is cos(rs), 1 or cosh(rs). A circle of radius s has length 2π sn(s),
// and cs² + k sn² = 1 for every k.

export function sn(k: number, s: number): number {
  const r = Math.sqrt(Math.abs(k))
  return k > 0 ? Math.sin(r * s) / r : k < 0 ? Math.sinh(r * s) / r : s
}

export function cs(k: number, s: number): number {
  const r = Math.sqrt(Math.abs(k))
  return k > 0 ? Math.cos(r * s) : k < 0 ? Math.cosh(r * s) : 1
}

/** The s closest to 0 with sn(s) = x. */
export function arcsn(k: number, x: number): number {
  const r = Math.sqrt(Math.abs(k))
  if (k > 0) return Math.asin(Math.min(1, Math.max(-1, r * x))) / r
  return k < 0 ? Math.asinh(r * x) / r : x
}
