import assert from 'node:assert/strict'
import test from 'node:test'
import { inverse, land } from '../../../demos/ray-map/model.ts'
import { ranging } from '../least-squares/examples.ts'
import { rays, ranges, ellipse } from './examples.ts'

test('near a fold, count rejected trials as well as accepted Newton steps', () => {
  const { full, damped } = rays()
  assert.equal(full.reason,'limit')
  assert.equal(damped.kind, 'complete')
  assert.ok(damped.x.sub([-.99,0]).norm() < 1e-10)
  assert.ok(damped.rejected > 0)
  assert.equal(damped.evaluations,damped.iterations+1+damped.rejected)
  assert.equal(rays([-.9999,0],[-1,0]).damped.reason,'singular')
})

test('backtracking can change which preimage we find', () => {
  const { full, damped } = rays([-.9999,.001],[-.9,.5])
  const roots = inverse({x:-.9999,y:.001},1)
  assert.equal(roots.length,4)
  for (const run of [full,damped]) {
    assert.equal(run.kind, 'complete')
    const [x,y] = run.x
    const screen = land({x,y},1)
    assert.ok(Math.hypot(screen.x+.9999,screen.y-.001)<1e-10)
    assert.ok(roots.some(p=>Math.hypot(p.x-x,p.y-y)<1e-8))
  }
  assert.ok(full.x.sub(damped.x).norm()>2)
})

test('near the anchor plane damping recovers both reflected fits', () => {
  const ref = ranging().locate([.5,0,1])
  const {lm,gaussNewton} = ranges()
  assert.deepEqual([lm.kind, lm.exact], ['complete', false])
  assert.ok(lm.gradientNorm < 1e-10)
  assert.ok(lm.x.sub(ref.point).norm()<1e-9)
  assert.ok(Math.abs(lm.error-ref.residual)<1e-12)
  assert.ok(lm.rejected > 0)
  assert.ok(gaussNewton.error>1)
  const [x,y,z] = lm.x
  assert.ok(ranges([1,0,-1e-6]).lm.x.sub([x,y,-z]).norm() < 1e-9)
  const planar = ranges([1,0,0]).lm
  assert.equal(planar.rank,2)
  assert.equal(planar.x.get(2),0)
  assert.ok(planar.error>1)
})

test('ellipse correction is feasible but usually misses the nearest point', () => {
  const {nearest,corrected,distance,minimum} = ellipse()
  assert.equal(corrected.kind, 'complete')
  for (const [x,y] of [nearest,corrected.x]) assert.ok(Math.abs(x*x/9+y*y-1)<1e-12)
  const [x,y] = nearest
  assert.ok(Math.abs((4-x)*y-(2-y)*x/9)<1e-12)
  assert.ok(distance-minimum>.19)
  const axial = ellipse([4,0])
  assert.ok(axial.nearest.sub(axial.corrected.x).norm()<1e-12)
})
