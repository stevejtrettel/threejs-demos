import { asComplex, type Scalar } from './complex.ts'

/**
 * Domain coloring. The hue is arg z, with positive numbers red, then yellow,
 * green, cyan for negative numbers, blue and magenta counterclockwise. The
 * lightness (2/π) atan|z| runs from black at 0 through pure color on |z| = 1
 * to white at ∞.
 *
 * Returns sRGB components in [0, 1].
 */
export function phaseColor(z: Scalar): [number, number, number] {
  const w = asComplex(z)
  const sixth = (3 * w.arg()) / Math.PI
  const lightness = (2 * Math.atan(w.abs())) / Math.PI
  const spread = Math.min(lightness, 1 - lightness)

  // One channel of the fully saturated HSL color, peaking at the given hue.
  function channel(peak: number) {
    const distance = Math.abs(sixth - peak)
    const around = Math.min(distance, 6 - distance)
    const saturated = Math.min(Math.max(2 - around, 0), 1)
    return lightness + spread * (2 * saturated - 1)
  }
  return [channel(0), channel(2), channel(-2)]
}
