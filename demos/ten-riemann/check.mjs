// node demos/ten-riemann/check.mjs
// The model against three things it does not use: a period of y² = x³ − x that Gauss knew, the
// Riemann–Hurwitz formula, and the library's own path tracker, which solves w² = f(z) by Newton.
import assert from 'node:assert/strict'
import { complexFamily } from 'kit/math/continuation'
import { complex } from 'kit/math/complex'
import { space } from 'kit/math/functions'
import { connectivity } from 'kit/mesh'
import {
  exchanged,
  follow,
  loopAround,
  moveTo,
  onLoop,
  over,
  pathAt,
  principal,
  surfaceMesh,
} from './model.ts'

const lemniscate = 2.622057554292119
const real = [
  [-1, 0],
  [0, 0],
  [1, 0],
]
const roots = [
  [-0.8, -0.45],
  [0.75, -0.6],
  [0.1, 0.8],
]

/** ∮ dz/w around −1 and 0, carrying w. It should be 2ϖ = 5.2441… */
function period(steps) {
  const at = k => {
    const angle = (2 * Math.PI * k) / steps
    return [-0.5 + Math.cos(angle), Math.sin(angle)]
  }
  let lift = principal(real, at(0))
  let sum = complex(0)
  for (let k = 0; k < steps; k++) {
    const [x, y, u, v] = lift
    sum = sum.add(complex(-y, x + 0.5).div(complex(u, v)))
    lift = follow(lift, at(k + 1), real)
  }
  return sum.mul((2 * Math.PI) / steps).abs()
}
for (const steps of [16, 32, 64, 128]) {
  console.log(
    `period, ${steps} steps: error ${Math.abs(period(steps) - 2 * lemniscate).toExponential(1)}`,
  )
}
assert(Math.abs(period(128) - 2 * lemniscate) < 1e-12)

for (const place of [real, roots]) {
  const { mesh, w } = surfaceMesh(place, 1)
  const C = connectivity(mesh)
  console.log(
    `surface: Euler number ${C.euler}, rims ${C.loops().length}, triangles ${C.triangles}`,
  )
  assert.equal(C.euler, 2 * 1 - 3)
  assert.equal(C.loops().length, 1)
  const turn = largestTurn(mesh, w)
  console.log(`largest turn of w along an edge: ${turn.toFixed(1)}°`)
  assert(turn < 60)
}

function largestTurn(mesh, w) {
  const { faces } = mesh.geometry()
  let most = 0
  for (let k = 0; k < faces.length; k++) {
    const [i, j] = [faces[k], faces[k % 3 === 2 ? k - 2 : k + 1]]
    const cross = w[2 * i] * w[2 * j + 1] - w[2 * i + 1] * w[2 * j]
    const dot = w[2 * i] * w[2 * j] + w[2 * i + 1] * w[2 * j + 1]
    if (Math.hypot(cross, dot) > 0) most = Math.max(most, Math.abs(Math.atan2(cross, dot)))
  }
  return (most * 180) / Math.PI
}

const home = [0.05, -0.2]
const family = complexFamily(space('w', 2), space('z', 2), (w, z) =>
  roots.reduce((product, [p, q]) => z.sub(complex(p, q)).mul(product), complex(1)).sub(w.pow(2)),
)
const loop = (path, k) => {
  const drop = loopAround(roots, k, home)
  for (let i = 1; i < 200; i++) path = moveTo(path, onLoop(drop, (2 * Math.PI * i) / 200), roots)
  return moveTo(path, home, roots)
}
const start = pathAt(principal(roots, home))
const seed = family.branch(start.now.slice(2), home)
let word = start
for (const k of roots.keys()) {
  const once = loop(start, k)
  const trip = seed.transport([...once.trail, once.now].map(over))
  const gap = Math.hypot(trip.arrival.value[0] - once.now[2], trip.arrival.value[1] - once.now[3])
  word = loop(word, k)
  console.log(
    `around ${'abc'[k]}: exchanged ${exchanged(once)}, tracker differs by ${gap.toExponential(1)};` +
      ` after ${k + 1} loops in a row: exchanged ${exchanged(word)}, turns ${word.turns.map(t => t.toFixed(3))}`,
  )
  assert(exchanged(once) && gap < 1e-8)
  assert.equal(exchanged(word), k % 2 === 0)
}
