// node demos/moduli-of-tori/check.mjs
import assert from 'node:assert/strict'
import { complex } from 'kit/math/complex'
import { kleinJ, lattice } from 'kit/math/lattices'
import { edge, gridOnCurve, moves, spread, tiles, torusOf } from './model.ts'

// j is real on the edge. It rises to 0 at the corner and to 1728 at i, and comes back.
let last = -Infinity
for (let k = 0; k <= 50; k++) {
  const [left, right] = [edge(k / 100), edge(1 - k / 100)].map(kleinJ)
  assert.ok(Math.abs(left.im) < 1e-9 * (1 + left.abs()))
  assert.ok(left.sub(right).abs() < 1e-9 * (1 + left.abs()))
  assert.ok(left.re > last)
  last = left.re
}
assert.ok(Math.abs(last - 1728) < 1e-9)

// Every tile is a copy of the fundamental domain, so j is real on its edge too.
const found = tiles(60)
assert.equal(found.length, 60)
for (const tile of found) {
  for (const [x, y] of tile.filter((_, k) => k % 7 === 0)) {
    if (y < 0.02 || y > 3) continue
    const j = kleinJ(complex(x, y))
    assert.ok(Math.abs(j.im) < 1e-8 * (1 + j.abs()))
  }
}
// No two tiles agree.
assert.equal(new Set(found.map(tile => tile[20].map(x => x.toFixed(9)).join())).size, 60)

const tau = complex(0.32, 0.55)
for (const name of ['τ + 1', 'τ − 1', '−1/τ', 'reduce']) {
  assert.ok(kleinJ(moves[name](tau)).sub(kleinJ(tau)).abs() < 1e-9 * kleinJ(tau).abs())
}
const E = torusOf(tau)
assert.ok(Math.abs(E.lattice.area - 1) < 1e-14)
assert.ok(E.roots.reduce((s, e) => s.add(e)).abs() < 1e-12)
// The middle lines of the grid meet at the branch points.
const { first, second } = gridOnCurve(E, spread(E))
const [, , e3] = E.roots.map(e => e.div(spread(E)))
for (const line of [first.at(-1), second.at(-1)])
  assert.ok(
    complex(...line[150])
      .sub(e3)
      .abs() < 1e-12,
  )
assert.ok(lattice(1, moves.reduce(tau)).tau.abs() >= 1)
console.log('ok')
