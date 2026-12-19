import { chart, lift, type Chart, type Interval, type Range } from 'kit/math'
import { geometry, immersion, path, type Immersion, type Path, type Rule } from './geometry.ts'

type Bounds = readonly [Range, Range]

// A. The bounds limit evaluation. A coordinate path has no owner.
export function patch(bounds: Bounds, X: Immersion) {
  return immersion(chart(...bounds), X)
}
export { path as coordinates, geometry as induced }

// B and C both check a single reference before integrating. The difference
// is who creates the reference and how many immersions can share it.
function checked(X: ReturnType<typeof immersion>) {
  const g = geometry(X)
  function requirePath(c: Path) {
    if (c.chart !== X.domain) throw new TypeError('Wrong coordinate domain')
    return c
  }
  return {
    transport: (c: Path) => g.transport(requirePath(c)),
    geodesicCurvature: (c: Path, t: number) => g.geodesicCurvature(requirePath(c), t),
    geodesic: g.geodesic,
    lift: (c: Path) => lift(X, requirePath(c)),
  }
}

// B. Each surface owns a fresh chart and its induced geometry.
export function surface(bounds: Bounds, X: Immersion) {
  const D = chart(...bounds)
  const patch = immersion(D, X)
  return {
    patch,
    curve: (I: Interval, rule: Rule) => path(I, rule, D),
    ...checked(patch),
  }
}

// C. The author supplies a common parameter domain with no preferred metric.
export function chartPath(D: Chart, I: Interval, rule: Rule) {
  return path(I, rule, D)
}
export { immersion }
export function metric(X: ReturnType<typeof immersion>) {
  const { transport, geodesicCurvature, geodesic } = checked(X)
  return { transport, geodesicCurvature, geodesic }
}
