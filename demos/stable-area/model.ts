import type { Pair } from 'kit/math'
import { formula, prepare as compile, space } from 'kit/math/functions'
import { levelSet } from 'kit/math/continuation'
import { chart, equation, fan, fixedInner } from './fan.ts'

const drivers = formula(chart, space('marked deformation', 2), (_s, a, b) => [a, b])
const pair = (x: number, y: number): Pair => Object.freeze([x, y] as const)
const marking = Object.freeze({ x: pair(1, 0), y: pair(0, 1), z: pair(1, 1) })

/** One marking, and the local sheet through the trace triple (3,3,3). */
export function stableNormBalls() {
  const branch = levelSet(equation, 1e-12, 1e-14).chart(Float64Array.of(0, 0, 0), {
    drivers,
    domain: p => p.every(t => Math.abs(t) <= 0.25),
    accepts: x => Math.abs(x[0]!) <= 0.25,
  })
  const family = Object.freeze({
    marking,
    branch,
    at(point: Pair) {
      if (point.length !== 2 || !point.every(t => Number.isFinite(t) && Math.abs(t) <= 0.25))
        throw new RangeError('Outside the marked chart')
      return Object.freeze({ family, point: pair(...point) })
    },
  })
  return family
}

type Family = ReturnType<typeof stableNormBalls>
type Request = ReturnType<Family['at']>

function vertex(slope: Pair, trace: number) {
  const length = 2 * Math.acosh(trace / 2)
  if (!(length > 0 && Number.isFinite(length))) throw new RangeError('Invalid length')
  return Object.freeze({
    slope: pair(...slope),
    trace,
    length,
    point: pair(slope[0] / length, slope[1] / length),
  })
}

type Vertex = ReturnType<typeof vertex>

// Work in the unimodular basis (u,v). Rows of the support system are
// (l, r-dl) and (l-dr, r). The area contribution counts both antipodes.
function cap(u: Vertex, v: Vertex, z: number) {
  const { length: l, trace: x } = u,
    { length: r, trace: y } = v
  const sx = Math.sqrt(x * x - 4),
    sy = Math.sqrt(y * y - 4)
  const dl = r - 2 * Math.log((z - (2 * y) / (x + sx)) / sx)
  const dr = l - 2 * Math.log((z - (2 * x) / (y + sy)) / sy)
  const det = l * dl + r * dr - dl * dr
  const area = (dl * dr) / (l * r * det)
  // Small differences can round to zero or even have the wrong sign.
  // This guard is a Float64 heuristic. It provides no certification.
  const floor = 32 * Number.EPSILON
  if (!(dl > floor * r && dr > floor * l && det > 0 && area > 0 && Number.isFinite(area)))
    return { kind: 'unresolved' as const }
  const tip = pair(
    (dl * u.slope[0] + dr * v.slope[0]) / det,
    (dl * u.slope[1] + dr * v.slope[1]) / det,
  )
  return { kind: 'estimated' as const, tip, area }
}

export function markedFan(cutoff: number) {
  if (!Number.isInteger(cutoff) || cutoff < 1 || cutoff > 10)
    throw new RangeError('Use cutoffs 1 through 10')
  function prepare(family: Family) {
    const plan = fan(cutoff)
    const innerArea = fixedInner(plan, family.branch.lift)
    const trace = compile(plan.local)
    const table = new Float64Array(3 * plan.gaps.length)

    function solve(request: Request) {
      if (request.family !== family) throw new TypeError('Different marked family')
      const { point } = request
      const { differential, iterations, correction, residual, tolerance } = family.branch.correct(
        Float64Array.from(point),
      )
      const s = differential.value[0]!
      trace(differential.value, table)
      const half = plan.gaps.map(({ u }, i) => vertex(u, table[3 * i]!))
      const opposite = half.map(({ slope: [p, q], trace }) => vertex(pair(-p, -q), trace))
      const polygon = Object.freeze([...half, ...opposite])
      let inner = 0,
        extra = 0,
        unresolved = 0
      const caps = Object.freeze(
        half.map((u, i) => {
          const v = polygon[i + 1]!,
            mediantTrace = table[3 * i + 2]!
          inner += 1 / (u.length * v.length)
          const estimate = cap(u, v, mediantTrace)
          if (estimate.kind === 'estimated') extra += estimate.area
          else unresolved++
          return Object.freeze({ index: i, mediantTrace, ...estimate })
        }),
      )
      const areaEstimate = Object.freeze({
        inner,
        outer: unresolved ? undefined : inner + extra,
        unresolved,
        certified: false as const,
      })
      const report = Object.freeze({
        cutoff,
        point,
        marking: family.marking,
        s,
        iterations,
        correction,
        residual,
        tolerance,
        precision: 'Float64' as const,
        unresolved,
      })
      // The requested finite polygon is complete even when a cap is unresolved.
      const solution = Object.freeze({ polygon, caps, areaEstimate, report })
      return { kind: 'complete' as const, solution, report }
    }
    return { cutoff, innerArea, solve }
  }
  return { prepare }
}
