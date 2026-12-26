import { Dop853, integrate } from 'kit/math'

export const dt = 0.005

// Bound catch-up after backgrounding or a slow frame. Only whole fixed
// steps reach the integrator, regardless of the display refresh rate.
export function clock() {
  let remainder = 0
  return {
    reset() {
      remainder = 0
    },
    consume(seconds: number, speed: number) {
      remainder += (Math.min(0.1, seconds) * speed) / dt
      const n = Math.floor(remainder + 1e-10)
      remainder -= n
      return n
    },
  }
}

export function reference(initial: number[], rho: number, time: number) {
  const solver = new Dop853(
    {
      dimension: 3,
      rhs(_t, p, out) {
        const x = p[0]!,
          y = p[1]!,
          z = p[2]!
        out[0] = 10 * (y - x)
        out[1] = x * (rho - z) - y
        out[2] = x * y - (8 * z) / 3
      },
    },
    { atol: 1e-12, rtol: 1e-12 },
  )
  const result = integrate(solver, initial, { from: 0, to: time })
  if (result.status !== 'ok') throw new Error(result.status)
  return result.y
}
