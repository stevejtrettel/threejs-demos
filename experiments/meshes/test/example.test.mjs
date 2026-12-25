import test from 'node:test'
import assert from 'node:assert/strict'
import * as a from '../a/example.ts'
import * as b from '../b/example.ts'

test('the same program gives the same answer in both designs', () => {
  for (const { before, after } of [a, b]) assert.ok(Math.abs(after - before) < 1e-13)
  assert.ok(Math.abs(a.after - b.after) < 1e-11)
  const drawnA = a.surface.geometry, drawnB = b.surface.geometry
  assert.equal(drawnA.index.count, drawnB.getAttribute('temperature').count)
})
