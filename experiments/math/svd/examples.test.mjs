import assert from 'node:assert/strict'
import test from 'node:test'
import { Matrix, Vector, matrix } from 'kit/math'
import { systemFromFormula } from 'kit/math/functions'
import { linkage } from '../linkages/graph.ts'
import { web, coupled } from '../linkages/examples.ts'
import { flex } from '../least-squares/examples.ts'
import { stress, observability, registration, rigidRotation } from './examples.ts'

test('self-stress work recovers the QR second-order residual independently of basis signs',()=>{
  for(const kind of ['bricard','locked','generic']) {
    const {J,rank,stresses,modes}=stress(kind)
    const reference=flex(kind)
    assert.equal(rank,reference.rank)
    assert.equal(modes.length,reference.modes.length)
    for (const s of stresses) assert.ok(J.transpose().mul(s).norm()<1e-12)
    for (const {w,obstruction} of modes) {
      assert.ok(J.mul(w).norm()<1e-12)
      assert.ok(Math.abs(obstruction-reference.modes[0].obstruction)<1e-11)
    }
  }
})

test('hinged web and eight coupled octahedra agree on the infinitesimal motion space',()=>{
  for(const graph of [web(),coupled()]) {
    const model=linkage(graph)
    const {jacobian:J}=systemFromFormula(model.constraints)(model.seed)
    const F=J.svd({rtol:1e-10})
    const {rank,basis}=model.inspect(model.seed)
    assert.equal(F.rank,rank)
    for(const w of F.kernel()) {
      const squared=basis.reduce((sum,v)=>sum+w.dot(v)**2,0)
      assert.ok(Math.abs(1-squared)<1e-10)
    }
    for(const s of F.leftKernel()) assert.ok(J.transpose().mul(s).norm()<1e-11)
  }
})

test('weakest displacement is vertical near the anchor plane',()=>{
  const {J,weak,sigma,ranks}=observability(1e-9)
  assert.deepEqual(ranks,[2,3])
  assert.ok(Math.abs(weak.get(2))>0.999999)
  assert.ok(Math.abs(J.mul(weak).norm()-sigma)<1e-18)
  assert.equal(observability(0).sigma,0)
  assert.deepEqual(observability(1).ranks,[3,3])
})

test('proper registration recovers a known rotation and rejects mirror alignment',()=>{
  const {source,measured,exact,rotation}=registration()
  const norm=A=>Vector.view(A.data).norm()
  assert.ok(norm(rotation.transpose().mul(rotation).sub(Matrix.identity(3)))<1e-12)
  assert.ok(norm(rigidRotation(source,source.mul(exact)).sub(exact))<1e-12)
  assert.ok(norm(source.mul(rotation).sub(measured))<norm(source.mul(exact).sub(measured)))
  const reflection=matrix([[-1,0,0],[0,1,0],[0,0,1]])
  const mirrored=source.mul(reflection)
  const fit=rigidRotation(source,mirrored)
  assert.ok(Math.abs(fit.det()-1)<1e-12)
  // A proper rotation can absorb the flip by also flipping the shortest axis.
  assert.ok(Math.abs(norm(source.mul(fit).sub(mirrored))-1.2*Math.SQRT2)<1e-12)
})
