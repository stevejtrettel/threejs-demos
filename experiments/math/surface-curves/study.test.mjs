import assert from 'node:assert/strict'
import test from 'node:test'
import { chart } from 'kit/math'
import { torusMetric } from './closed.ts'
import { branch, lengths, traces } from './study.ts'

const orbits = branch()
const L = lengths(orbits)

test('each row measures all recorded paths in one metric', () => {
  assert.equal(L.length, 31)
  for (const [i, row] of L.entries()) {
    assert.equal(row.length, 31)
    assert.ok(row.every(x => Number.isFinite(x) && x > 0))
    // v=0 has a=1 for every epsilon, whether or not it is geodesic.
    assert.ok(Math.abs(row[0] - 2*Math.PI) < 1e-10)
    assert.ok(Math.abs(row[i] - orbits[i].length) < 1e-10)
  }
})

test('off-diagonal length agrees with chords of the reference immersion', () => {
  // Use only positions in R³. Richardson extrapolation removes the leading
  // O(h²) chord deficit. No frame angles or metric coefficients enter here.
  const last = traces(orbits).at(-1)
  function polygon(n) {
    let p = last.evaluate(0), sum = 0
    for (let i = 1; i <= n; i++) {
      const q = last.evaluate(2*Math.PI*(i/n))
      sum += Math.hypot(q[0]-p[0], q[1]-p[1], q[2]-p[2])
      p = q
    }
    return sum
  }
  const estimate = (4*polygon(4096)-polygon(2048))/3
  assert.ok(Math.abs(estimate - L[0][30]) < 1e-10)
  assert.ok(L[0][30] > 2*Math.PI && L[30][30] < 2*Math.PI)
})

test('the same bounds do not imply a shared coordinate convention', () => {
  const other = chart([0, 2*Math.PI], [-Math.PI, Math.PI])
  assert.throws(() => torusMetric(other, 0).arcLength(orbits[0].curve), /Different coordinate charts/)
})
