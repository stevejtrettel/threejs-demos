import assert from 'node:assert/strict'
import test from 'node:test'
import { chart, chartCurve, grid, lift, sample, surface } from 'kit/math'
import { point, extent } from '../../demos/associate-family/model.ts'

const { PI, cos, sin, hypot } = Math
const D = chart([-PI, PI], [-extent, extent])
const waist = chartCurve(D.u, D, u => [u, 0])
const plan = grid(D, { samples: [17, 9] })
const distance = (a, b) => hypot(a.x - b.x, a.y - b.y, a.z - b.z)

function chordSum(c, n) {
  let last = c.evaluate(-PI)
  let total = 0
  for (let i = 1; i <= n; i++) {
    const next = c.evaluate(-PI + (2 * PI * i) / n)
    total += distance(last, next)
    last = next
  }
  return total
}

for (const theta of [0, PI / 4, PI / 2]) {
  test(`associate family at ${theta} radians keeps the cut and the waist length`, () => {
    const X = surface(D, (u, v) => point(u, v, theta))
    const c = lift(X, waist)
    const sheet = sample(X, plan)
    assert.equal(sheet.valid.length, 17 * 9)
    assert.equal(sheet.issues.size, 0)
    for (const u of [-PI, -0.42, 0, 1.4, PI]) {
      const p = c.evaluate(u)
      const expected = { x: cos(theta) * cos(u), y: cos(theta) * sin(u), z: u * sin(theta) }
      assert.ok(distance(p, expected) < 1e-14)
    }
    const gap = distance(c.evaluate(-PI), c.evaluate(PI))
    assert.ok(Math.abs(gap - 2 * PI * sin(theta)) < 1e-14)
    const error = n => Math.abs(chordSum(c, n) - 2 * PI)
    if (theta === PI / 2) {
      assert.ok(error(64) < 1e-13)
    } else {
      // Halving the chord spacing should reduce the length error fourfold.
      assert.ok(Math.abs(error(32) / error(64) - 4) < 0.02)
      assert.ok(error(512) < 4e-5)
    }
  })
}
