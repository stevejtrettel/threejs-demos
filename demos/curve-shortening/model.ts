// Counterclockwise periodic samples, packed as x0,y0,x1,y1,...
export type Loop = Float64Array
export const shapes = ['Trefoil bloom', 'Peanut', 'Angenent oval', 'Circle'] as const
export type Shape = (typeof shapes)[number]
export const tau = 2 * Math.PI

// Each seed has a known smooth extinction time A(0)/(2π).
export function extinction(shape: Shape) {
  if (shape === 'Angenent oval') return 3
  const amplitude = shape === 'Peanut' ? 0.53 : shape === 'Trefoil bloom' ? 0.35 : 0
  return (1 + amplitude ** 2 / 2) / 2
}

function parametric(
  shape: Shape,
  n: number,
  skew: number,
  time: number,
  angles?: Float64Array,
): Loop {
  if (!Number.isInteger(n) || n < 4 || !(Math.abs(skew) < 1)) throw Error('Invalid sampling')
  const left = extinction(shape) - time
  if (!(left > 0) || time < 0) throw Error('Outside the smooth time interval')
  if (time && shape !== 'Circle' && shape !== 'Angenent oval') throw Error('No exact evolution')
  const x = new Float64Array(2 * n)
  for (let i = 0; i < n; i++) {
    const u = (tau * i) / n
    const a = angles?.[i] ?? u + skew * Math.sin(u)
    if (shape === 'Angenent oval') {
      // sin² x + exp(-2s) sinh² y = 1 - exp(-2s), s = time remaining.
      x[2 * i] = Math.asin(Math.sqrt(-Math.expm1(-2 * left)) * Math.cos(a))
      x[2 * i + 1] = Math.asinh(Math.sqrt(Math.expm1(2 * left)) * Math.sin(a))
    } else {
      const r =
        shape === 'Circle'
          ? Math.sqrt(2 * left)
          : shape === 'Peanut'
            ? 1 + 0.53 * Math.cos(2 * a)
            : 1 + 0.35 * Math.sin(3 * a)
      x[2 * i] = r * Math.cos(a)
      x[2 * i + 1] = r * Math.sin(a)
    }
  }
  return x
}

// Invert a fine chord-length table, then evaluate on the smooth seed.
// Arc-length spacing avoids clustering caused by the oval parameterization.
export function sample(shape: Shape, n: number, skew = 0, time = 0) {
  if (skew || shape === 'Circle') return parametric(shape, n, skew, time)
  const count = n * 16
  const { arc, length } = measure(parametric(shape, count, 0, time))
  const angles = new Float64Array(n)
  let j = 0
  for (let i = 0; i < n; i++) {
    const target = (i * length) / n
    while (arc[j + 1]! < target) j++
    angles[i] = (tau * (j + (target - arc[j]!) / (arc[j + 1]! - arc[j]!))) / count
  }
  return parametric(shape, n, 0, time, angles)
}

// X_t = X_uu / |X_u|² has curvature as its normal velocity.
// Freeze the metric over one step. The cyclic matrix is tridiagonal
// except for the last row and column. Eliminate that vertex last,
// sharing each pivot between the two coordinates and the border.
export function advance(x: Loop, dt: number): Loop {
  const n = x.length / 2
  if (!Number.isInteger(n) || n < 4 || !(dt > 0 && Number.isFinite(dt))) throw Error('Invalid step')
  const d = new Float64Array(n)
  const y = new Float64Array(x.length)
  for (let i = 0; i < n; i++) {
    const j = 2 * i,
      a = (j + x.length - 2) % x.length,
      b = (j + 2) % x.length
    const m =
      ((x[b]! - x[j]!) ** 2 +
        (x[b + 1]! - x[j + 1]!) ** 2 +
        (x[a]! - x[j]!) ** 2 +
        (x[a + 1]! - x[j + 1]!) ** 2) /
      2
    if (!(m > 0 && Number.isFinite(m))) throw Error('Singular curve parameterization')
    d[i] = m + 2 * dt
    y[j] = m * x[j]!
    y[j + 1] = m * x[j + 1]!
  }
  return solveCycle(d, y, dt)
}

// In-place solve for two right hand sides with periodic off-diagonals −dt.
export function solveCycle(d: Float64Array, y: Loop, dt: number) {
  const last = d.length - 1
  const border = new Float64Array(d.length)
  border[0] = border[last - 1] = -dt
  for (let i = 0; i < last; i++) {
    const f = border[i]! / d[i]!
    d[last] = d[last]! - f * border[i]!
    for (let k = 0; k < 2; k++) y[2 * last + k] = y[2 * last + k]! - f * y[2 * i + k]!
    if (i + 1 === last) break
    const g = -dt / d[i]!
    d[i + 1] = d[i + 1]! + dt * g
    border[i + 1] = border[i + 1]! + dt * f
    for (let k = 0; k < 2; k++) y[2 * i + 2 + k] = y[2 * i + 2 + k]! - g * y[2 * i + k]!
  }
  for (let i = last; i >= 0; i--) {
    for (let k = 0; k < 2; k++) {
      const tail = i === last ? 0 : border[i]! * y[2 * last + k]!
      const next = i + 1 < last ? dt * y[2 * i + 2 + k]! : 0
      y[2 * i + k] = (y[2 * i + k]! - tail + next) / d[i]!
    }
  }
  return y
}

export function measure(x: Loop) {
  let area = 0,
    length = 0,
    shortest = Infinity,
    longest = 0
  const curvature = new Float64Array(x.length / 2)
  const arc = new Float64Array(curvature.length + 1)
  for (let i = 0; i < x.length; i += 2) {
    const a = (i + x.length - 2) % x.length,
      b = (i + 2) % x.length
    const u = x[i]! - x[a]!,
      v = x[i + 1]! - x[a + 1]!
    const p = x[b]! - x[i]!,
      q = x[b + 1]! - x[i + 1]!
    const edge = Math.hypot(p, q)
    length += edge
    arc[i / 2 + 1] = length
    shortest = Math.min(shortest, edge)
    longest = Math.max(longest, edge)
    area += (x[i]! * q - x[i + 1]! * p) / 2
    // Signed reciprocal circumradius for three consecutive vertices.
    curvature[i / 2] = (2 * (u * q - v * p)) / (Math.hypot(u, v) * edge * Math.hypot(u + p, v + q))
  }
  return {
    x,
    area,
    length,
    arc,
    curvature,
    spacing: longest / shortest,
    roundness: (2 * tau * area) / length ** 2,
  }
}

export function evolve(shape: Shape, n: number, skew = 0, steps = 480) {
  if (!Number.isInteger(steps) || steps < 1) throw Error('Invalid step count')
  let x = sample(shape, n, skew)
  const frames = []
  const T = extinction(shape)
  let time = 0
  for (let i = 0; i <= steps; i++) {
    const next = T * (1 - 0.04 ** ((i / steps) ** 1.5))
    if (i) {
      const dt = next - time
      const coarse = advance(x, dt)
      const fine = advance(advance(x, dt / 2), dt / 2)
      x = fine.map((v, j) => 2 * v - coarse[j]!)
    }
    time = next
    const stats = measure(x)
    frames.push({ ...stats, time, areaError: stats.area - tau * (T - time) })
  }
  return frames
}
