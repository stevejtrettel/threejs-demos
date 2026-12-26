import assert from 'node:assert/strict'
import test from 'node:test'
import { flex, ranging } from './examples.ts'
import { coupled, octa, web } from '../linkages/examples.ts'
import { linkage } from '../linkages/graph.ts'
import { systemFromFormula } from 'kit/math/functions'

test('same infinitesimal nullity, different second-order obstruction', () => {
  for (const kind of ['bricard', 'locked', 'generic']) {
    const {rank, modes} = flex(kind)
    assert.equal(rank,kind==='generic' ? 9 : 8)
    assert.equal(modes.length,9-rank)
    for (const mode of modes) {
      assert.ok(mode.tangency < 1e-12)
      assert.ok(mode.stationarity < 1e-12)
      assert.ok(Math.abs(mode.w.dot(mode.acceleration)) < 1e-12)
      if (kind==='locked') assert.ok(mode.obstruction > 1)
      else assert.ok(mode.obstruction < 1e-12)
    }
  }
})

test('column QR and existing independent-row solver agree on linkage null spaces', () => {
  for (const graph of [octa(), web(), coupled()]) {
    const model = linkage(graph)
    const { jacobian: J } = systemFromFormula(model.constraints)(model.seed)
    const F = J.qr({rtol:1e-10})
    const old = model.inspect(model.seed)
    assert.equal(F.rank,old.rank)
    for (const w of F.kernel()) {
      const projectionSquared = old.basis.reduce((s,v) => s+w.dot(v)**2, 0)
      assert.ok(Math.abs(projectionSquared-1)<1e-10)
      assert.ok(J.mul(w).norm()<1e-10)
    }
  }
})

test('six inconsistent ranges have two reflected fits and a stationary nonzero residual', () => {
  const {truth, system, locate} = ranging()
  const upper = locate([.5,0,1]), lower = locate([.5,0,-1])
  assert.ok(upper.point.sub(truth).norm() < .002)
  assert.ok(upper.residual > .009 && upper.residual < .01)
  assert.ok(upper.stationarity < 1e-11)
  assert.ok(upper.residual < system(truth).mismatch.norm())
  const [x,y,z] = upper.point
  assert.ok(lower.point.sub([x,y,-z]).norm() < 1e-10)
  assert.ok(Math.abs(upper.residual-lower.residual)<1e-12)
})

test('height becomes unobservable in the anchor plane and threshold-sensitive near it', () => {
  const {system, locate} = ranging()
  const J = z => system(Float64Array.of(1,0,z)).jacobian
  assert.equal(J(1).rank(),3)
  assert.equal(J(1e-9).rank({rtol:1e-8}),2)
  assert.equal(J(1e-9).rank({rtol:1e-12}),3)
  assert.equal(J(0).rank(),2)
  assert.equal(Math.abs(J(0).kernel()[0].get(2)),1)
  assert.throws(() => locate([1,0,0]),/Unobservable/)
})
