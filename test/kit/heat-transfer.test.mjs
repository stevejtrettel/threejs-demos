import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Raycaster, Vector3 } from 'three-study/webgpu'
import { piecewiseLinear } from 'kit/math/discrete'
import { readMeshFields } from 'kit/mesh-fields'
import { boundary } from 'kit/geometry'
import { fieldSheet } from 'kit/three/field'
import { unitSphere, evolve } from '../../demos/sphere-heat/model.ts'
import { heatCut, liveFields } from '../../demos/sphere-heat-replay/cut.ts'

const surface=unitSphere(2)
const {field,difference}=evolve(surface,.4,16)
const live=liveFields(field,difference)
const file=readMeshFields(readFileSync(new URL('../../demos/sphere-heat-replay/sphere.ktmf',import.meta.url)))
const replay=heatCut(file.field('temperature'),file.field('difference'),.01)
const close=(a,b,tol=1e-14)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)

test('cut both fields once and recover the original finite element readings on every face',()=>{
  const fresh=heatCut(live.temperature,live.difference,.01)
  const temperature=piecewiseLinear().reconstruct(field)
  const discrepancy=piecewiseLinear().reconstruct(difference)
  const mesh=replay.piece.mesh
  assert.equal(mesh.triangles,222)
  const [rim]=replay.piece.rim
  const edges=line=>line.segments.map(({a,b})=>a+':'+b).sort()
  const borders=boundary(mesh)
  assert.equal(borders.length,1)
  assert.deepEqual(edges(rim),edges(borders[0]))
  for(const segment of rim.segments) close(file.field('temperature').evaluate(segment.start),.01)
  for(let i=0;i<mesh.triangles;i++) {
    for(const weights of [[1,0,0],[0,1,0],[0,0,1],[.2,.3,.5]]) {
      const point=mesh.point(i,weights)
      const hit=replay.inspect(point)
      const other=fresh.inspect(fresh.piece.mesh.point(i,weights))
      assert.equal(other.source.face,hit.source.face)
      const original={surface,face:hit.source.face,weights:hit.source.weights}
      close(hit.temperature,temperature.evaluate(original))
      close(hit.difference,discrepancy.evaluate(original))
      close(hit.temperature,hit.sourceTemperature)
      close(hit.difference,hit.sourceDifference)
      close(other.temperature,hit.temperature)
      close(other.difference,hit.difference)
      const xyz=file.mesh.position(hit.source)
      mesh.position(point).forEach((v,j)=>close(v,xyz[j]))
    }
  }
})

test('a Float32 ray hit near the rim agrees with the original Float64 surface location',()=>{
  const draw=fieldSheet(replay.temperature,{range:[-.5,.5],palette:[[0,0,0],[255,255,255]]})
  try {
    draw.updateMatrixWorld()
    const mesh=replay.piece.mesh
    const {x,faces}=mesh.geometry()
    const face=Array.from({length:mesh.triangles},(_,i)=>i).find(i=>{
      const ids=faces.subarray(3*i,3*i+3)
      return ids.every(k=>x[3*k+2]>.5) && ids.some(k=>Math.abs(replay.temperature.at(k)-.01)<1e-14)
    })
    const reference=mesh.point(face,[.2,.3,.5])
    const [a,b]=mesh.position(reference)
    const ray=new Raycaster(new Vector3(a,b,3),new Vector3(0,0,-1))
    const hit=replay.inspect(draw.readHit(ray.intersectObject(draw)[0]))
    const expected=replay.inspect(reference)
    assert.equal(hit.source.face,expected.source.face)
    close(hit.temperature,expected.temperature,1e-7)
    close(hit.difference,expected.difference,1e-9)
    close(hit.difference,hit.sourceDifference)
  } finally { draw.dispose() }
})

test('equal resolutions do not allow mixing assemblies, replay files or picks',()=>{
  const other=evolve(unitSphere(2),.4,16)
  assert.throws(()=>liveFields(field,other.difference),/different surfaces/)
  assert.throws(()=>heatCut(live.temperature,file.field('difference'),.01),/different meshes/)
  assert.throws(()=>replay.inspect(file.mesh.point(0,[1,0,0])),/another mesh/)
})
