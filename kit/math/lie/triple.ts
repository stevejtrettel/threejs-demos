import type { Triple } from '../domain.ts'

/** v = length · direction. The zero vector gets direction zero. */
export function polar(v: Triple) {
  const length = Math.hypot(...v)
  if (!Number.isFinite(length)) throw new RangeError(`Expected a finite vector, received (${v})`)
  const direction: Triple = length === 0 ? [0, 0, 0] : [v[0] / length, v[1] / length, v[2] / length]
  return { length, direction }
}

/** sin(x)/x. Dividing is accurate for every nonzero x, however small. */
export function sinc(x: number): number {
  return x === 0 ? 1 : Math.sin(x) / x
}
