import { type Surface, type V, sub, shift, distance, dot, tau } from './geometry.ts'
import { branch, discover, junctions, shorter, shooter, type Sample } from './maxwell.ts'

type Seed = { p: V; x: V }
type Meeting = Seed & { gap: number }
const wrap = (a: number) => a - tau * Math.round(a / tau)
// Project an unordered pair onto a lifted continuation, including the seam at zero.
function locate(samples: Sample[], x: V) {
  let error = Infinity,
    at = 0
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1]!.x,
      d = sub(samples[i]!.x, a)
    for (const j of [0, 1]) {
      const r = [wrap(x[j]! - a[0]!), wrap(x[1 - j]! - a[1]!), x[2]! - a[2]!]
      const f = Math.max(0, Math.min(1, dot(r, d) / Math.max(1e-20, dot(d, d))))
      const e = distance(r, shift([0, 0, 0], d, f))
      if (e < error) {
        error = e
        at = i - 1 + f
      }
    }
  }
  return { error, at }
}
function pairs(hit: Meeting) {
  const { x, p } = hit
  return [0, 1, 2].map(i => ({ p, x: [x[(i + 1) % 3]!, x[(i + 2) % 3]!, x[3]!], third: x[i]! }))
}
export function network(s: Surface, p: V, limit: number, count = 96, budget = 32) {
  const { rays, seeds } = discover(s, p, limit, count, 0.012)
  const queue = seeds.map(z => ({ ...z, child: false }))
  const traces: { line: Sample[]; transitions: number[] }[] = [],
    hits: Meeting[] = []
  let failed = 0,
    children = 0,
    attempts = 0
  while (queue.length && attempts < budget) {
    const seed = queue.shift()!
    if (traces.some(({ line }) => locate(line, seed.x).error < (seed.child ? 0.009 : 0.035)))
      continue
    attempts++
    const result = branch(s, p, seed.x, seed.p, limit)
    if (!result || result.samples.length < 2) {
      failed++
      continue
    }
    if (seed.child) children++
    const transitions: number[] = []
    traces.push({ line: result.samples, transitions })
    for (const hit of junctions(s, p, result.samples, rays, limit, transitions)) {
      if (hits.some(h => distance(h.p, hit.p) < 1e-5 && Math.abs(h.x[3]! - hit.x[3]!) < 1e-5))
        continue
      if (!pairs(hit).some(z => locate(result.samples, z.x).error < 0.009)) continue
      if (shorter(s, p, hit.p, hit.x[3]!, rays)) continue
      hits.push(hit)
      queue.unshift(...pairs(hit).map(z => ({ ...z, child: true })))
    }
  }
  const shoot = shooter(s, p)
  const arcs: V[][] = [],
    rejected: V[][] = []
  const degrees = hits.map(() => 0)
  let ends = 0
  for (const { line, transitions } of traces) {
    const cuts = hits.flatMap((hit, id) =>
      pairs(hit).flatMap(z => {
        const { error, at } = locate(line, z.x)
        if (error >= 0.009) return []
        const a = shoot(z.x[0]!, z.x[2]!)!,
          c = shoot(z.third, z.x[2]!)!
        return [{ at, id, p: z.p, gradient: sub(c.v, a.v) }]
      }),
    )
    // Preserve the winning part if the triple correction could not resolve a switch.
    for (const at of transitions) {
      if (at > 0 && at < line.length - 1 && !cuts.some(c => Math.abs(c.at - at) <= 1))
        cuts.push({ at, id: -1, p: line[at]!.p, gradient: [0, 0, 0] })
    }
    cuts.sort((a, b) => a.at - b.at)
    for (let i = 0; i <= cuts.length; i++) {
      const left = cuts[i - 1],
        right = cuts[i]
      const start = left?.at ?? 0,
        end = right?.at ?? line.length - 1
      if (end - start < 1e-5) continue
      const samples = line.slice(Math.floor(start) + 1, Math.ceil(end))
      const points = [left?.p ?? line[0]!.p, ...samples.map(z => z.p), right?.p ?? line.at(-1)!.p]
      // First variation of L_third - L_pair on either side of a junction.
      const loses = (cut: typeof left, near: V) =>
        cut && dot(cut.gradient, sub(near, cut.p)) < -1e-9
      const mid = line[Math.round((start + end) / 2)]!
      if (
        loses(left, points[1]!) ||
        loses(right, points.at(-2)!) ||
        mid.afterFocus ||
        shorter(s, p, mid.p, mid.x[2]!, rays)
      ) {
        rejected.push(points)
        continue
      }
      arcs.push(points)
      for (const cut of [left, right])
        if (cut && cut.id >= 0) degrees[cut.id]!++
        else ends++
    }
  }
  return {
    hits,
    arcs,
    rejected,
    degrees,
    ends,
    failed,
    children,
    remaining: queue.length,
    traces: traces.length,
    seeds: seeds.length,
  }
}
