import { surface } from 'kit/math'; import { insideBall, cut, triangulate } from 'kit/geometry'
const I=[-1.25,1.25] as const,X=surface(I,I,(u,v)=>[u,v,u*v]),patch=triangulate(X,{samples:[129,129]})
const pc=cut(patch.mesh,insideBall(1)); const N=pc.mesh.triangles
const time=(l:string,f:()=>void)=>{for(let i=0;i<20;i++)f();const t=performance.now();for(let i=0;i<30;i++)f();console.log(l.padEnd(44),((performance.now()-t)/30).toFixed(2),'ms')}
console.log('triangles',N)
time('cut',()=>cut(patch.mesh,insideBall(1)))
time('mesh.point × 3 per triangle',()=>{for(let f=0;f<N;f++)for(const w of [[1,0,0],[0,1,0],[0,0,1]] as const)pc.mesh.point(f,w)})
time('…then piece.source',()=>{for(let f=0;f<N;f++)for(const w of [[1,0,0],[0,1,0],[0,0,1]] as const)pc.source(pc.mesh.point(f,w))})
time('…then patch.coordinates',()=>{for(let f=0;f<N;f++)for(const w of [[1,0,0],[0,1,0],[0,0,1]] as const)patch.coordinates(pc.source(pc.mesh.point(f,w)))})
