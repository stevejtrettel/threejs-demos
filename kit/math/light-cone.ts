import type { Pair } from './domain.ts'
import { Dop853 } from './integrate/dop853.ts'
import { refine } from './refine.ts'

export interface MPHole {
  readonly center: Pair
  readonly mass: number
}
export interface ConeOptions {
  time: number
  steps: number
  edgeTol: number
  initialRays?: number
  maxRays?: number
  minAngle?: number
  tolerance?: number
  /** Optional disks used only for extra refinement near changes of visibility. */
  markerRadius?: (hole: MPHole) => number
}

const tau = 2 * Math.PI
// Compare rays at common coordinate times AND at common affine distance.
// Linear interpolation here only ranks gaps. Displayed points come directly
// from DOP853 dense output. λ is monotone, so the second scan is linear.
function span(a: Float64Array, b: Float64Array, dt: number) {
  let max2 = 0,
    j = 0
  for (let i = 0; i < a.length; i += 3) {
    const x = a[i]!,
      y = a[i + 1]!,
      lambda = a[i + 2]!
    max2 = Math.max(max2, (x - b[i]!) ** 2 + (y - b[i + 1]!) ** 2)
    while (j + 3 < b.length && b[j + 5]! < lambda) j += 3
    if (j + 3 >= b.length) continue
    const u = (lambda - b[j + 2]!) / (b[j + 5]! - b[j + 2]!)
    const dx = x - b[j]! - u * (b[j + 3]! - b[j]!)
    const dy = y - b[j + 1]! - u * (b[j + 4]! - b[j + 1]!)
    const t = ((i - j) / 3 - u) * dt
    max2 = Math.max(max2, dx * dx + dy * dy + t * t)
  }
  return Math.sqrt(max2)
}

/** Future null cone in an invariant 2+1 slice. Every row is at constant
 * coordinate time t. Data are packed (x,y,λ), row first, then launch angle.
 * E = −p_t = 1 as in Lightfall, so λ measures Euclidean path length. */
export function mpLightCone(holes: readonly MPHole[], event: Pair, options: ConeOptions) {
  const {
    time,
    steps,
    edgeTol,
    initialRays = 160,
    maxRays = 3200,
    minAngle = tau / 2 ** 24,
    tolerance = 1e-10,
    markerRadius,
  } = options
  if (
    !Number.isSafeInteger(steps) ||
    steps < 1 ||
    ![time, edgeTol, tolerance].every(v => v > 0 && Number.isFinite(v))
  )
    throw new RangeError('Invalid cone resolution or duration')
  const [x0, y0] = event
  if (![x0, y0].every(Number.isFinite)) throw new RangeError('Invalid event')
  const disks = holes.map(h => {
    const {
      center: [x, y],
      mass,
    } = h
    const radius = markerRadius?.(h) ?? 0
    if (![x, y, mass, radius].every(Number.isFinite) || mass <= 0 || radius < 0)
      throw new RangeError('Invalid hole')
    if (Math.hypot(x - x0, y - y0) <= radius)
      throw new RangeError('Event inside hole marker or on horizon')
    return { x, y, mass, r2: radius * radius }
  })

  // With index U², dθ/dλ = ∇log(U²) · (−sin θ, cos θ), dλ/dt = U⁻².
  // Using t as independent variable avoids the affine singularity at a horizon.
  const solver = new Dop853(
    {
      dimension: 4,
      rhs(_t, state, out) {
        const x = state[0]!,
          y = state[1]!,
          theta = state[2]!
        const c = Math.cos(theta),
          s = Math.sin(theta)
        let U = 1,
          gx = 0,
          gy = 0
        for (const h of disks) {
          const dx = x - h.x,
            dy = y - h.y
          const rr = dx * dx + dy * dy,
            term = h.mass / Math.sqrt(rr)
          U += term
          gx -= (dx * term) / rr
          gy -= (dy * term) / rr
        }
        const speed = 1 / (U * U)
        out[0] = speed * c
        out[1] = speed * s
        out[2] = (speed * 2 * (c * gy - s * gx)) / U
        out[3] = speed
      },
    },
    { rtol: tolerance, atol: tolerance },
  )
  const state = new Float64Array(4)
  function trace(theta: number) {
    state.set([x0, y0, theta, 0])
    solver.reset(0, state)
    const data = new Float64Array(3 * (steps + 1))
    let hit = -1,
      first = steps + 1
    for (let row = 0; row <= steps; ++row) {
      const t = time * (row / steps)
      while (solver.t < t) {
        const status = solver.step(time)
        if (status !== 'ok' || solver.stats.accepted > 100000)
          throw new Error('Cone integration failed at angle ' + theta + ' (' + status + ')')
      }
      solver.interpolate(t, state)
      const x = state[0]!,
        y = state[1]!,
        k = 3 * row
      data[k] = x
      data[k + 1] = y
      data[k + 2] = state[3]!
      if (!Number.isFinite(x) || !Number.isFinite(y) || (row && !(data[k + 2]! > data[k - 1]!)))
        throw new RangeError('Unresolved null ray at angle ' + theta)
      if (hit < 0)
        for (let i = 0; i < disks.length; ++i) {
          const h = disks[i]!
          if ((x - h.x) ** 2 + (y - h.y) ** 2 < h.r2) {
            hit = i
            first = row
            break
          }
        }
    }
    return { data, hit, first }
  }
  const distance = (a: Float64Array, b: Float64Array) =>
    Math.max(span(a, b, time / steps), span(b, a, time / steps))
  const { samples, unresolved, ...outcome } = refine([0, tau], trace, {
    periodic: true,
    intervals: initialRays,
    maxSamples: maxRays,
    minWidth: minAngle,
    score(a, b) {
      if (a.hit !== b.hit || Math.abs(a.first - b.first) > 3) return Infinity
      return distance(a.data, b.data) / edgeTol
    },
  })

  const rays = samples.length
  const angles = Float64Array.from(samples, s => s.parameter)
  const values = new Float64Array(3 * rays * (steps + 1))
  let worstGap = 0
  for (let i = 0; i < rays; ++i) {
    const a = samples[i]!.value.data
    worstGap = Math.max(worstGap, distance(a, samples[(i + 1) % rays]!.value.data))
    for (let j = 0; j <= steps; ++j) {
      const k = 3 * (j * rays + i)
      values[k] = a[3 * j]!
      values[k + 1] = a[3 * j + 1]!
      values[k + 2] = a[3 * j + 2]!
    }
  }
  return { ...outcome, values, angles, rays, steps, time, worstGap, unresolved }
}
export type LightCone = ReturnType<typeof mpLightCone>
