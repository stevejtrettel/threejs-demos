import {
  add,
  dot,
  norm,
  trace,
  correct,
  type Pair,
  type V,
  type Surface,
} from '../intersection/trace.ts'
import type { Face } from '../atlas/mesh.ts'

const origin: V = [0, 0, 0]
export const extent = 0.62
export function spherePair(field: Surface, center: V, r: number): Pair {
  const a = field(center)[0]
  return [
    (p) => {
      const [f, g] = field(add(center, p))
      return [f - a, g]
    },
    (p) => [dot(p, p) - r * r, add(origin, p, 2)],
  ]
}

// Sample latitude and meridian edges, correcting sign changes on the
// sphere. Trace uncovered roots. Small loops can escape a finite search.
export function link(field: Surface, center: V, r: number, n = 16) {
  const pair = spherePair(field, center, r)
  const loops: V[][] = []
  let failures = 0
  const at = (i: number, j: number): V => {
    const a = (i * Math.PI) / n,
      b = (j * Math.PI) / n
    return [r * Math.sin(a) * Math.cos(b), r * Math.sin(a) * Math.sin(b), r * Math.cos(a)]
  }
  function check(p: V, q: V) {
    const f = pair[0](p)[0],
      g = pair[0](q)[0]
    if (f < 0 === g < 0) return
    const delta = add(q, p, -1)
    const guess = add(p, delta, f / (f - g))
    const [a, b, c] = pair[0](guess)[1],
      [x, y, z] = guess
    const tangent: V = [b * z - c * y, c * x - a * z, a * y - b * x]
    const hit = correct(pair, guess, add(origin, tangent, 1 / norm(tangent)))
    if (!hit || norm(add(hit.p, guess, -1)) > 0.25 * r) {
      failures++
      return
    }
    if (loops.some((loop) => loop.some((x) => norm(add(x, hit.p, -1)) < 0.052 * r))) return
    const path = trace(pair, hit.p, { step: 0.08 * r })
    if (path.ends[0] !== 'closed') {
      failures++
      return
    }
    loops.push(path.samples.slice(0, -1).map((s) => s.p))
  }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < 2 * n; j++) {
      const p = at(i, j)
      check(p, at(i + 1, j))
      check(p, at(i, j + 1))
    }
  return { loops, failures }
}
// Continue each link vertex in radius using the old link tangent as
// the normal to the correction plane. Never stitch separate loops.
export function reconstruct(field: Surface, center: V, r: number, fill: boolean) {
  const { loops, failures } = link(field, center, r)
  const points: V[] = fill ? [origin] : [],
    faces: Face[] = []
  const radii: number[] = fill ? [0] : []
  const local = spherePair(field, center, r)[0]
  let stopped = 0
  for (const loop of loops) {
    const n = loop.length
    const base = points.length
    points.push(...loop)
    radii.push(...loop.map(() => r))
    for (const direction of fill ? [1, -1] : [1]) {
      let prev = base
      const steps = 12
      for (let k = 1; k <= steps; k++) {
        const radius = direction > 0 ? r + ((extent - r) * k) / steps : r * (1 - k / steps)
        const pair = spherePair(field, center, radius)
        const row: V[] = []
        if (radius > 0)
          for (let i = 0; i < n; i++) {
            const p = points[prev + i]!
            const [a, b, c] = local(p)[1],
              [x, y, z] = p
            const t: V = [b * z - c * y, c * x - a * z, a * y - b * x]
            const guess = add(origin, p, radius / norm(p))
            const result = correct(pair, guess, add(origin, t, 1 / norm(t)))
            if (!result || norm(add(result.p, guess, -1)) > 0.4 * radius) break
            row.push(result.p)
          }
        if (radius > 0 && row.length !== n) {
          stopped++
          break
        }
        const offset = points.length
        points.push(...row)
        radii.push(...row.map(() => radius))
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n
          if (radius === 0) faces.push([0, prev + i, prev + j])
          else if (direction === 1)
            faces.push([prev + i, offset + i, offset + j], [prev + i, offset + j, prev + j])
          else faces.push([prev + i, offset + j, offset + i], [prev + i, prev + j, offset + j])
        }
        prev = offset
      }
    }
  }
  return { points, faces, loops, radii, failures, stopped }
}
