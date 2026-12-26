// A hundred Riemann sums side by side, after World/worlds/calculus/riemannSumSequencePlotter.
import { partition, riemannSum, samplePoint, type Pair, type SampleRule } from 'kit/math'
import type { Box } from 'kit/three'

export const RANGE: Pair = [-5, 5]
export const MOST = 1000

export interface Example {
  f: (t: number) => (x: number) => number
  integral: (t: number) => number
}

/** Where the corner and the jump are at time t. */
export const moving = (t: number) => 2 * Math.sin(t)

export const examples = {
  /** World's function, traveling. */
  Smooth: { f: t => x => Math.cos(x - t), integral: t => 2 * Math.sin(5) * Math.cos(t) },
  Corner: { f: t => x => Math.abs(x - moving(t)) - 2, integral: t => 5 + moving(t) ** 2 },
  Jump: { f: t => x => (x < moving(t) ? 1.5 : -1), integral: t => 2.5 * moving(t) + 2.5 },
} satisfies Record<string, Example>

/** Numbers of bars from 1 to MOST. Each is a fixed multiple of the one before,
 * up to rounding, so the first few repeat. */
export function counts(sums: number) {
  return Array.from({ length: sums }, (_, i) => Math.round(MOST ** (i / (sums - 1))))
}

/** Every bar of one sum, standing on y = 0 between two values of z. */
export function bars(f: (x: number) => number, n: number, rule: SampleRule, [front, back]: Pair) {
  const parts = partition(RANGE, n)
  return {
    boxes: parts.map((part): Box => [
      [part[0], 0, front],
      [part[1], f(samplePoint(part, rule)), back],
    ]),
    sum: riemannSum(f, parts, rule),
  }
}
