import assert from 'node:assert/strict'
import test from 'node:test'
import { torusMetric } from './closed.ts'
import { branch, D } from './study.ts'
import { multipleShooting } from './multiple.ts'

test('four sections from zero agree with single shooting by continuation', () => {
  const reference = branch().at(-1)
  const g = torusMetric(D, 0.3)
  const result = multipleShooting(g, [[0,0],[0,0],[0,0],[0,0]])
  assert.equal(result.status, 'converged')
  assert.equal(result.evaluation.jacobian.rows, 8)
  const { arcs } = result.evaluation
  assert.ok(Math.abs(arcs.reduce((s,a) => s + a.length, 0) - reference.length) < 1e-10)
  for (const arc of arcs) {
    const { a, b } = arc.trajectory.domain
    for (const u of [a,(a+b)/2,b]) {
      const x = arc.trajectory.evaluate(u)
      const y = reference.trajectory.evaluate(u)
      assert.ok(Math.hypot(x[0]-y[0], x[1]-y[1]) < 1e-10)
    }
  }
})
