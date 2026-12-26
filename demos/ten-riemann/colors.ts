import { attribute } from 'three-study/tsl'
import type { Triple } from 'kit/math'
import { paint } from 'kit/page'

const LIGHTNESS = 0.74
const CHROMA = 0.125

/** A color for the direction of w, as linear red, green and blue. It runs once around a circle in
 * the OKLab space, so all directions look equally light. Zero has no direction and gets the gray
 * at the center. */
export function tint(u: number, v: number): Triple {
  const size = Math.hypot(u, v)
  const [a, b] = size === 0 ? [0, 0] : [(CHROMA * u) / size, (CHROMA * v) / size]
  const l = (LIGHTNESS + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (LIGHTNESS - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (LIGHTNESS - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
}

/** The same color for a chart, which takes sRGB. */
export const flatTint = (u: number, v: number) => tint(u, v).map(toScreen) as unknown as Triple

const toScreen = (x: number) =>
  x <= 0.0031308 ? 12.92 * Math.max(x, 0) : 1.055 * x ** (1 / 2.4) - 0.055

/** Reads the values named "tint" at the vertices of a mesh. */
export const tinted = paint('white', { bothSides: true, roughness: 0.5 })
const color = attribute<'vec3'>('tint', 'vec3')
tinted.colorNode = color.mul(0.8)
// A little light of its own, so that a color can still be read on a side in shadow.
tinted.emissiveNode = color.mul(0.3)
tinted.clearcoat = 0
