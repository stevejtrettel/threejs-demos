import test from 'node:test'
import assert from 'node:assert/strict'
import { fromDemo } from './demo-source.mjs'

const demos = ['m4-geodesic-linkage', 'm4-gaussK', 'm4-jacobi', 'geodesic-metric-compare']

function entries(metric) {
  return Array.isArray(metric)
    ? [metric[0][0], metric[0][1], metric[1][1]]
    : [metric.h_pp, metric.h_pt, metric.h_tt]
}

/** The same metric from fourth-order differences of the hinge positions,
 * which never divide by the vanishing ν. Near t = π/2 rounding leaves ν good
 * to about 1e-8, so a smaller step than this one makes the reference worse. */
function differenced(psi4Position, phi, t, L) {
  const h = 1e-3
  const hinges = (a, b) => {
    const { p1, p2, p3 } = psi4Position(a, b, L)
    return [...p1, ...p2, ...p3]
  }
  const derivative = at => {
    const [back2, back, forward, forward2] = [-2, -1, 1, 2].map(k => at(k * h))
    return back.map((_, i) => (8 * (forward[i] - back[i]) - (forward2[i] - back2[i])) / (12 * h))
  }
  const dot = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0)
  const dPhi = derivative(k => hinges(phi + k, t))
  const dT = derivative(k => hinges(phi, t + k))
  return [dot(dPhi, dPhi), dot(dPhi, dT), dot(dT, dT)]
}

for (const demo of demos) {
  const { psi4Position, metric4 } = fromDemo(demo, ['psi4Position', 'metric4'])

  test(`${demo}: the metric is the pullback of the hinge positions, t = ±π/2 included`, () => {
    let worst = 0
    for (const L of [2.2, 2.8, 3, 3.5])
      for (const phi of [-1.1, 0, 0.4])
        for (const t of [-Math.PI / 2, 0, 0.3, 1, Math.PI / 2 - 1e-7, Math.PI / 2, 2, 4]) {
          const actual = entries(metric4(phi, t, L))
          differenced(psi4Position, phi, t, L).forEach((expected, i) => {
            worst = Math.max(
              worst,
              Math.abs(actual[i] - expected) / Math.max(1, Math.abs(expected)),
            )
          })
        }
    assert.ok(worst < 5e-7, `worst difference ${worst}`)
  })

  test(`${demo}: the metric stays definite and continuous at t = π/2`, () => {
    const [E, F, G] = entries(metric4(0.4, Math.PI / 2, 3))
    assert.ok(Math.abs(G - 0.565968) < 1e-6, `h_tt = ${G}`)
    assert.ok(E * G - F * F > 1)
    for (const offset of [1e-3, 1e-6, 1e-9, 1e-12]) {
      const nearby = entries(metric4(0.4, Math.PI / 2 - offset, 3))
      nearby.forEach((x, i) => assert.ok(Math.abs(x - [E, F, G][i]) < 2 * offset + 1e-14))
    }
  })
}
