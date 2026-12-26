import { Dop853, integrate } from 'kit/math'
import { trace, type System, type Row } from '../_shared/equations/branch.ts'

export function initial(z: number[]) {
  const q = z[0]!,
    p = z[1]!,
    E = z[2]!
  const v = 2 * E - p * p - q * q + (2 * q ** 3) / 3
  return v > 1e-10 && q < 1 ? [0, q, Math.sqrt(v), p] : null
}
// Physical state followed by any number of variations in the same order.
function rhs(_: number, y: Float64Array, out: Float64Array) {
  const x = y[0]!,
    q = y[1]!
  out[0] = y[2]!
  out[1] = y[3]!
  out[2] = -x * (1 + 2 * q)
  out[3] = -q - x * x + q * q
  for (let i = 4; i < y.length; i += 4) {
    out[i] = y[i + 2]!
    out[i + 1] = y[i + 3]!
    out[i + 2] = -(1 + 2 * q) * y[i]! - 2 * x * y[i + 1]!
    out[i + 3] = -2 * x * y[i]! + (2 * q - 1) * y[i + 1]!
  }
}
const crossing = {
  name: 'section',
  g: (_: number, s: Float64Array) => s[0]!,
  direction: 1 as const,
  terminal: true,
}
function integrator(dimension: number, tol: number) {
  return new Dop853({ dimension, rhs }, { rtol: tol, atol: tol, hmax: 0.19 })
}
export function shoot(z: number[], variations = true, tol = 2e-12) {
  const y = initial(z)
  if (!y) return null
  const q = y[1]!,
    v = y[2]!,
    p = y[3]!
  if (variations) y.push(0, 1, (q * q - q) / v, 0, 0, 0, -p / v, 1, 0, 0, 1 / v, 0)
  const run = integrate(integrator(y.length, tol), y, {
    from: 0,
    to: 30,
    events: [crossing],
    maxSteps: 600,
  })
  const s = run.y
  if (run.status !== 'event' || s[2]! < 1e-6) return null
  const flow = new Float64Array(y.length)
  rhs(0, s, flow)
  // Differentiate x(T(z),z)=0. Every column includes the shift in return time.
  const matrix = [1, 3].map(i =>
    variations ? [4, 8, 12].map(j => s[j + i]! - (flow[i]! * s[j]!) / s[2]!) : [],
  )
  const rows: Row[] = matrix.map((r, i) => [
    s[1 + 2 * i]! - z[i]!,
    r.map((a, j) => a - Number(i === j)),
  ])
  return { rows, matrix, period: run.t }
}
export const shooting: System = z => shoot(z)?.rows ?? null

export const families = [
  { name: 'Loop', seed: [-0.234, 0, 0.05] },
  { name: 'Curved libration', seed: [-0.07, 0, 0.05] },
  { name: 'Straight libration', seed: [0, 0.158, 0.05] },
]
export function family(i: number) {
  const seed = families[i]!.seed
  const leg = (sign: number) =>
    trace(shooting, seed, [0, 0, sign], {
      step: 0.003,
      limit: 200,
      inside: x => x[2]! >= 0.018 && x[2]! <= 0.1663,
    })
  const back = leg(-1),
    forward = leg(1)
  if (
    back.reason !== 'domain limit' ||
    !(forward.reason === 'domain limit' || forward.reason === 'possible rank loss')
  )
    throw Error('Incomplete orbit family')
  return [...back.nodes.slice(1).reverse(), ...forward.nodes].map(node => {
    const { matrix: m, period } = shoot(node.x)!
    const [[a = 0, b = 0] = [], [c = 0, d = 0] = []] = m
    const det = a * d - b * c,
      tr = a + d
    const disc = tr * tr - 4 * det
    return { stop: forward.reason, z: node.x, period, tr, det, disc }
  })
}
export type Orbit = ReturnType<typeof family>[number]
// Separate four-state integration, with no event termination or sensitivities.
export function replay({ z, period }: Orbit) {
  const start = initial(z)!
  const s = integrate(integrator(4, 2e-14), start, {
    from: 0,
    to: period,
    sampleAt: Array.from({ length: 401 }, (_, i) => period * (i / 400)),
  })
  if (s.status !== 'ok') throw Error('Orbit replay failed')
  return { closure: Math.hypot(...start.map((v, i) => v - s.y[i]!)), values: s.values }
}
export function returns(z: number[], duration = 300) {
  const start = initial(z)
  if (!start) return []
  const run = integrate(integrator(4, 1e-9), start, {
    from: 0,
    to: duration,
    events: [{ ...crossing, terminal: false }],
    maxSteps: 4000,
  })
  return run.events.map(e => [e.y[1]!, e.y[3]!] as [number, number])
}
