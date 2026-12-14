// Mathematical sketches from existing demos. Compile only, with the adjacent tsconfig.
import {
  chart, chartCurve, differential, euclideanMetric, geodesic, gradient, graph, grid,
  inducedMetric, integralCurve, lift, metric, partials, scalarField,
  surface, traceIntegralCurve, vectorField, type Pair
} from 'kit/math'
import * as live from 'kit/math/live'

const { sin, cos, PI } = Math
const tau = 2*PI

// 1. World/worlds/vcalc/parametricSurfaceAnimation
// Use the mathematical z axis for height. This version intentionally cuts the seam.
const D = chart([0, tau], [-6.75, 3.75])
const waves = live.surfaceFamily(D, { amplitude: 1 }, ({ amplitude }) =>
  surface(D, (u, v) => {
    const r = 2 + amplitude*sin(v)
    return [r*cos(u), r*sin(u), v]
  }))

const u0 = PI, v0 = -1.5
const ring = chartCurve(D.u, D, u => [u, v0])
const meridian = chartCurve(D.v, D, v => [u0, v])
const circle = live.lift(waves, ring)
const profile = live.lift(waves, meridian)

waves.params.set('amplitude', 0.5)
const a = circle.evaluate(u0)
const b = profile.evaluate(v0)
const probe = partials(waves.current(), u0, v0) // a = b = probe.point

// 2. demos/vector-field-dual-view. One frozen instant of the animated field.
const square = chart([0, tau], [0, tau])
const plane = surface(square, (u,v) => [u, v, -4])

function landscape(phase: number, omega: number) {
  const f = scalarField(square, (u,v) => cos(u + phase) + cos(omega*v), {
    differential: (u,v) => [-sin(u + phase), -omega*sin(omega*v)]
  })
  const hill = graph(f)
  const descent = gradient(f, euclideanMetric(square)).scale(-1)

  function pair(start: Pair) {
    const run = traceIntegralCurve(descent, { start, from: 0, to: 12, step: 0.02 })
    const path = run.status === 'complete' ? run.path : run.partial
    return {
      run,
      views: path && { floor: lift(plane, path), hill: lift(hill, path) }
    }
  }
  return { f, hill, descent, pair }
}
const scene = landscape(0, 1)
const pairs = Array.from({ length: 25 }, (_, i) =>
  scene.pair([tau*(1 + i%5)/6, tau*(1 + Math.floor(i/5))/6]))

// One launch, two different clocks. The graph and the plane are drawn as above.
const launch = { start: [PI/2, PI/2], from: 0, to: 1, step: 0.02 } as const
const alongPlane = integralCurve(scene.descent, launch)
const alongHill = integralCurve(gradient(scene.f, inducedMetric(scene.hill)).scale(-1), launch)
const direct = integralCurve(vectorField(square, (u,v) => [sin(u), sin(v)]), launch)

// 3. demos/torus-geodesics-compare. Both paths live in continuous angular coordinates.
const angles = chart([0, tau], [0, tau], { periodic: [true, true] })
const torus = surface(angles, (phi, psi) => {
  const rho = 3 + cos(psi)
  return [rho*cos(phi), rho*sin(phi), sin(psi)]
})
const g = metric(angles, (_, psi) => [(3 + cos(psi))**2, 0, 1])
const alpha = 0.7
const initial = {
  start: [0, 0], velocity: [cos(alpha)/4, sin(alpha)],
  from: 0, to: 44, step: 0.05
} as const
const straight = geodesic(euclideanMetric(angles), initial)
const bent = geodesic(g, initial)
const rolled = lift(torus, straight)
const intrinsic = lift(torus, bent)
const unwrapped = straight.evaluate(44)
const marker = angles.representative(unwrapped.x, unwrapped.y)
const joined = grid(angles, { samples: [96, 48], periodic: [true, true] })
const cut = grid(angles, { samples: [97, 49] })

// Mistakes a change of question can introduce.
// @ts-expect-error A field fixes the velocity, even if the options came from a variable.
integralCurve(scene.descent, initial)
// @ts-expect-error Geodesic initial data need a velocity.
geodesic(g, launch)
// @ts-expect-error A differential takes a velocity, it does not supply one.
integralCurve(differential(scene.f), launch)
// @ts-expect-error A scalar field is required to make a height graph.
graph(scene.descent)
// @ts-expect-error A chart has two axes.
chart([0, tau], [0, tau], { periodic: [true] })
