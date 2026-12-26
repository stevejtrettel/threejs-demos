import { asInterval, type Range } from './domain.ts'

/** Where a continuous function changes sign, to about the last digit.
 *
 *     root(x => Math.cos(x) - x, [0, 1]) // 0.7390851332151607
 *
 * The values at the two ends must have opposite signs. With several roots
 * between them it finds one. It throws at a pole or a jump, where the sign
 * changes and there is no root.
 */
export function root(f: (x: number) => number, range: Range): number {
  const { a, b } = asInterval(range)
  function value(x: number) {
    const y = f(x)
    if (Number.isNaN(y)) throw new RangeError(`The function has no value at ${x}`)
    return y
  }

  // The root lies between `near`, the latest point, and `far`. The point that
  // was dropped last is `old`.
  let near = { x: b, y: value(b) }
  let far = { x: a, y: value(a) }
  if (far.y === 0) return a
  if (near.y === 0) return b
  if (far.y > 0 === near.y > 0) {
    throw new RangeError(
      `Expected opposite signs, received f(${a}) = ${far.y}, f(${b}) = ${near.y}`,
    )
  }
  const largest = Math.max(Math.abs(far.y), Math.abs(near.y))

  let fraction = 1 / 2
  for (;;) {
    const x = near.x + fraction * (far.x - near.x)
    if (x === near.x || x === far.x) break
    const next = { x, y: value(x) }
    if (next.y === 0) return x
    let old = near
    if (next.y > 0 !== near.y > 0) {
      old = far
      far = near
    }
    near = next

    const best = Math.abs(near.y) < Math.abs(far.y) ? near : far
    const smallest =
      (2 * Number.EPSILON * Math.abs(best.x) + Number.MIN_VALUE) / Math.abs(far.x - near.x)
    if (smallest > 1 / 2) break
    fraction = Math.min(Math.max(interpolate(near, far, old), smallest), 1 - smallest)
  }

  const best = Math.abs(near.y) < Math.abs(far.y) ? near : far
  if (Math.abs(best.y) >= largest) {
    throw new RangeError(`The function jumps past 0 near ${best.x}, and has no root there`)
  }
  return best.x
}

interface Sample {
  x: number
  y: number
}

/** How far to go from `near` toward `far`: to the zero of the quadratic x(y)
 * through three points if it can be trusted, and otherwise halfway.
 * Chandrupatla, Advances in Engineering Software 28 (1997). */
function interpolate(near: Sample, far: Sample, old: Sample): number {
  const xi = (near.x - far.x) / (old.x - far.x)
  const phi = (near.y - far.y) / (old.y - far.y)
  if (!(phi * phi < xi && (1 - phi) * (1 - phi) < 1 - xi)) return 1 / 2
  const { x: a, y: fa } = near
  const { x: b, y: fb } = far
  const { x: c, y: fc } = old
  return (
    (fa / (fb - fa)) * (fc / (fb - fc)) + ((c - a) / (b - a)) * (fa / (fc - fa)) * (fb / (fc - fb))
  )
}
