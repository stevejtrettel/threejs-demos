// node demos/curvature-torsion/check.mjs
import assert from 'node:assert/strict'
import { spaceCurve } from './model.ts'

// Constant κ and τ give a helix. With c² = κ² + τ² its radius is κ/c², and
// X = (κ²/c² sin(cs)/c + τ²/c² s,  κ/c² (1 - cos cs),  κτ/c² (s - sin(cs)/c)).
const [k, t] = [1, 1]
const c = Math.hypot(k, t)
const helix = spaceCurve(
  () => k,
  () => t,
  10,
)
let miss = 0
for (let s = -10; s <= 10; s += 0.25) {
  const { X } = helix.frame(s)
  const exact = [
    (((k * k) / c ** 2) * Math.sin(c * s)) / c + ((t * t) / c ** 2) * s,
    (k / c ** 2) * (1 - Math.cos(c * s)),
    ((k * t) / c ** 2) * (s - Math.sin(c * s) / c),
  ]
  miss = Math.max(miss, Math.hypot(...X.map((x, i) => x - exact[i])))
}
console.log('distance from the exact helix', miss)
assert.ok(miss < 1e-8)

// If κ and τ are even, a half turn about N(0) takes the curve to itself.
// World's version gives a mirror image instead.
const even = spaceCurve(
  s => 1 + 0.3 * Math.cos(s),
  s => Math.cos(2 * s),
  10,
)
let turn = 0
for (let s = 0; s <= 10; s += 0.25) {
  const [x, y, z] = even.frame(s).X
  const [u, v, w] = even.frame(-s).X
  turn = Math.max(turn, Math.hypot(x + u, y - v, z + w))
}
console.log('distance from its own half turn', turn)
assert.ok(turn < 1e-8)
