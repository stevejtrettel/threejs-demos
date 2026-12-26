import type { Triple } from '../domain.ts'
import { add, cross, scale } from '../lie/triple.ts'
import { unit } from './ray.ts'

/** Independent numbers, uniform in [0, 1). */
export type Random = () => number

/** A stream of random numbers fixed by its seed, an integer. Nearby seeds give
 * unrelated streams. This is Chris Doty-Humphrey's sfc32, from PractRand. */
export function seeded(seed: number): Random {
  if (!Number.isSafeInteger(seed))
    throw new RangeError(`Expected an integer seed, received ${seed}`)
  let a = seed | 0
  let b = Math.floor(seed / 2 ** 32) | 0
  let c = 0
  let counter = 1
  function next() {
    const out = (a + b + counter) | 0
    counter = (counter + 1) | 0
    a = b ^ (b >>> 9)
    b = (c + (c << 3)) | 0
    c = (((c << 21) | (c >>> 11)) + out) | 0
    return (out >>> 0) / 2 ** 32
  }
  // The first outputs still resemble the seed.
  for (let i = 0; i < 15; i++) next()
  return next
}

/** A unit vector at a given angle from a unit axis, turned about it at random. */
export function aroundAxis(axis: Triple, cosine: number, random: Random): Triple {
  const [x, y, z] = axis
  const e = unit(Math.abs(x) < 0.6 ? [0, z, -y] : [-z, 0, x])
  const f = cross(axis, e)
  const turn = 2 * Math.PI * random()
  const sine = Math.sqrt(Math.max(0, 1 - cosine * cosine))
  const sideways = add(scale(sine * Math.cos(turn), e), scale(sine * Math.sin(turn), f))
  return unit(add(scale(cosine, axis), sideways))
}
