import { planarThreeBody, RegularizedStepper, record, refine, type Trajectory } from 'kit/math'

export const start = [1, 3, -2, -1, 1, -1, 0, 0, 0, 0, 0, 0] as const
export const problem = planarThreeBody([3, 4, 5])
export const end = 20
export const pairs = [
  [0, 1],
  [0, 2],
  [1, 2],
] as const
export type Pair = (typeof pairs)[number]

export function distance(q: Float64Array, [i, j]: Pair) {
  return Math.hypot(q[i * 2]! - q[j * 2]!, q[i * 2 + 1]! - q[j * 2 + 1]!)
}
export function closest(q: Float64Array) {
  return pairs.reduce((a, b) => (distance(q, a) <= distance(q, b) ? a : b))
}

// A rising zero of half the derivative of squared distance is a local minimum.
export const approaches = pairs.map(([i, j], k) => ({
  name: String(k),
  direction: 1 as const,
  g: (_t: number, q: Float64Array) =>
    (q[2 * i]! - q[2 * j]!) * (q[2 * i + 6]! - q[2 * j + 6]!) +
    (q[2 * i + 1]! - q[2 * j + 1]!) * (q[2 * i + 7]! - q[2 * j + 7]!),
}))

type Pass = { t: number; pair: Pair; d: number }

// The local gravitational timescale shrinks as d^(3/2). Give the immediate
// turn extra screen time (atan) and ease into and out of it (asinh).
function playback(passes: Pass[]) {
  const windows = passes.map(({ t, pair: [i, j], d }) => {
    const tau = Math.sqrt(d ** 3 / (problem.masses[i] + problem.masses[j]))
    return { t, tau, weight: 1 / Math.asinh(1 / tau) }
  })
  function elapsed(t: number) {
    let seconds = t * 1.35
    for (const w of windows) {
      const x = (t - w.t) / w.tau
      seconds += 0.45 * Math.atan(x) + w.weight * Math.asinh(x)
    }
    return seconds
  }
  const zero = elapsed(0),
    duration = elapsed(end) - zero
  const at = (t: number) => elapsed(t) - zero
  function physical(seconds: number) {
    if (seconds <= 0) return 0
    if (seconds >= duration) return end
    let a = 0,
      b = end
    for (let i = 0; i < 56; i++) {
      const m = (a + b) / 2
      if (m === a || m === b) break
      if (at(m) < seconds) a = m
      else b = m
    }
    return seconds - at(a) < at(b) - seconds ? a : b
  }
  return { at, physical, duration }
}

// Pin the extrema, then bound both travel and chord error. The relative
// tolerance also resolves the turn in the magnified, co-moving frame.
function trails(path: Trajectory, passes: Pass[]) {
  const stops = [0, ...passes.map(p => p.t), end]
  const samples = [{ parameter: 0, value: path.evaluate(0) }]
  const mid = new Float64Array(12)
  for (let k = 1; k < stops.length; k++) {
    const a = stops[k - 1]!,
      b = stops[k]!
    const result = refine([a, b], t => path.evaluate(t), {
      intervals: Math.ceil((b - a) * 12),
      maxSamples: 4096,
      score(left, right, l, r) {
        path.evaluateInto(mid, (l + r) / 2)
        const d = Math.min(1, distance(mid, closest(mid)))
        let score = 0
        for (let i = 0; i < 6; i += 2) {
          const dx = right[i]! - left[i]!,
            dy = right[i + 1]! - left[i + 1]!
          const err = Math.hypot(left[i]! + dx / 2 - mid[i]!, left[i + 1]! + dy / 2 - mid[i + 1]!)
          score = Math.max(
            score,
            Math.hypot(dx, dy) / Math.min(0.045, 0.085 * d),
            err / (0.001 * d),
          )
        }
        return score
      },
    })
    if (!result.converged) throw new Error('Trail refinement exhausted its budget')
    samples.push(...result.samples.slice(1))
  }
  return samples
}

export function fall(tolerance = 1e-13) {
  const solver = new RegularizedStepper(problem, { rtol: tolerance, atol: tolerance })
  const legs: { from: number; to: number; pair: typeof solver.lastChart }[] = []
  const run = record(solver, start, {
    from: 0,
    to: end,
    events: approaches,
    onStep(from, to) {
      // The next chart can differ from the one that actually took the step.
      const pair = solver.lastChart,
        last = legs.at(-1)
      if (last && last.pair === pair) last.to = to
      else legs.push({ from, to, pair })
    },
  })
  // Same convention as trajectory queries at an exact step boundary.
  const chartAt = (t: number) => legs.find(l => l.to >= t)?.pair ?? null
  if (run.status !== 'ok' || !run.trajectory) throw new Error('Integration stopped at ' + run.t)
  const passes = run.events
    .map(({ name, t, y }) => {
      const pair = pairs[Number(name)]!
      return { t, pair, d: distance(y, pair) }
    })
    .filter(p => p.d < 0.3)
  const motion = run.trajectory
  const clock = playback(passes)
  const samples = trails(motion, passes).map(({ parameter: t, value: q }) => ({
    t,
    q,
    seconds: clock.at(t),
  }))
  return { passes, motion, clock, samples, legs, chartAt, switches: solver.switches }
}
export type Fall = ReturnType<typeof fall>

export function cursor(samples: Fall['samples'], t: number) {
  let a = 0,
    b = samples.length
  while (a + 1 < b) {
    const m = (a + b) >>> 1
    if (samples[m]!.t <= t) a = m
    else b = m
  }
  return a
}
