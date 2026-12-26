import { surface } from 'kit/math'; import { insideBall, cut, triangulate } from 'kit/geometry'
const I=[-1.25,1.25] as const,X=surface(I,I,(u,v)=>[u,v,u*v]),patch=triangulate(X,{samples:[129,129]})
const U=patch.sampleField(u=>u),V=patch.sampleField((_,v)=>v), pc=cut(patch.mesh,insideBall(1))
let t=performance.now(); for(let i=0;i<30;i++){pc.restrict(U).coefficients();pc.restrict(V).coefficients()} console.log('restrict u and v as fields',((performance.now()-t)/30).toFixed(2),'ms')
const u=pc.restrict(U),v=pc.restrict(V);let e=0
for(let f=0;f<pc.mesh.triangles;f++)for(const w of [[1,0,0],[0,1,0],[0,0,1]] as const){const p=pc.mesh.point(f,w),[a,b]=patch.coordinates(pc.source(p));e=Math.max(e,Math.abs(a-u.evaluate(p)),Math.abs(b-v.evaluate(p)))}
console.log('largest disagreement with source→coordinates',e)
