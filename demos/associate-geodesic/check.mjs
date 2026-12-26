// node demos/associate-geodesic/check.mjs
// Differentiate the immersion in ambient coordinates independently of Γ.
import { initial, study } from './model.ts'
import { dop853 } from 'kit/math/problems'

function invariants(shot, angle, stretch, t) {
  const {
    point: [u, v],
    velocity: [du, dv],
  } = shot.curve.at(t)
  const a = Math.cos(angle),
    b = Math.sin(angle)
  const r = Math.cosh(v),
    h = Math.sinh(v)
  const x = Math.cos(u),
    y = Math.sin(u)
  const cu = [-r * y, r * x, 0],
    cv = [h * x, h * y, 1]
  const U = cu.map((c, i) => (a * c + b * cv[i]) * (i === 2 ? stretch : 1))
  const V = cv.map((c, i) => (a * c - b * cu[i]) * (i === 2 ? stretch : 1))
  const w = U.map((c, i) => du * c + dv * V[i])
  return [Math.hypot(...w), U.reduce((p, c, i) => p + c * w[i], 0)]
}

function drift(shot, angle, stretch) {
  const [s, p] = invariants(shot, angle, stretch, 0)
  let speed = 0,
    momentum = 0
  for (let i = 1; i <= 100; i++) {
    const [a, b] = invariants(shot, angle, stretch, i / 100)
    speed = Math.max(speed, Math.abs(a - s))
    momentum = Math.max(momentum, Math.abs(b - p))
  }
  return { speed, momentum }
}

const fine = dop853({ rtol: 1e-13, atol: 1e-14, hmax: 0.05 })
const run = study()
const original = run.current.shot
const rows = []
for (const stretch of [1, 1.4])
  for (const degrees of [0, 30, 90]) {
    const angle = (degrees * Math.PI) / 180
    const { shot, inputs } = run.update({ angle, stretch })
    const refined = study(inputs, fine).current
    let difference = 0
    for (let i = 0; i <= 100; i++) {
      const [u, v] = shot.curve.at(i / 100).point
      const [x, y] = refined.shot.curve.at(i / 100).point
      difference = Math.max(difference, Math.hypot(x - u, y - v))
    }
    const [u, v] = shot.curve.at(1).point
    rows.push({
      stretch,
      degrees,
      solves: run.solves,
      u,
      v,
      ...drift(shot, angle, stretch),
      difference,
    })
  }
console.table(rows)
console.log(
  'Reusing the natural curve at 1.4× height and 30° gives drift',
  drift(original, initial.angle, 1.4),
)
