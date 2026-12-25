// A mesh, a temperature on it, and edits that move both together.
import { backwardEulerHeat, meshMetric, type MeshMetric } from 'kit/mesh'
import { triangleMesh, type MeshField } from 'kit/mesh-fields'
import { edit } from '../../../demos/half-edge/examples.ts'
import { sphere, torus } from '../../../demos/ddg/mesh.ts'
import { Topology } from '../../../demos/half-edge/topology.ts'
export interface Hot { S:MeshMetric; u:MeshField; x:Float64Array; faces:Uint32Array; m:Topology }
const make=(x:Float64Array,faces:Uint32Array,u:Float64Array):Hot=>{ const S=meshMetric(triangleMesh({x,faces})); return {S,u:S.mesh.field(u),x,faces,m:new Topology(x.length/3,faces)} }
export const start=(shape:number):Hot=>{ const {x,faces}=shape===1?torus(12):sphere(2); return make(x,faces,Float64Array.from({length:x.length/3},(_,i)=>x[3*i]!>.4?1:0)) }
const plans=new WeakMap<MeshMetric,ReturnType<ReturnType<typeof backwardEulerHeat>['prepare']>>()
export const flow=(s:Hot,steps=1):Hot=>{ let p=plans.get(s.S); if(!p) plans.set(s.S,p=backwardEulerHeat({dt:.002,tolerance:1e-11}).prepare(s.S)); const r=p.solve({initial:s.u,steps}); if(r.kind!=='complete') throw new RangeError('Heat step failed: '+r.reason); return {...s,u:r.solution} }
export const warm=(s:Hot,at:readonly number[],r:number,by:number):Hot=>{ const u=s.u.coefficients(); for(let i=0;i<u.length;i++){const d=Math.hypot(s.x[3*i]!-at[0]!,s.x[3*i+1]!-at[1]!,s.x[3*i+2]!-at[2]!)/r;if(d<1)u[i]!+=by*(1-d*d)**2} return {...s,u:s.S.mesh.field(u)} }
/** Vertices that survive keep their place in space, so they can be matched exactly. A new one takes its edge's mean. */
export const change=(s:Hot,op:'flip'|'split'|'collapse',a:number,b:number):Hot=>{ const m=new Topology(s.x.length/3,s.faces),r=edit({x:s.x,faces:s.faces},m,m.find(a,b),op); r.m.validate(); const old=s.u.coefficients(),key=(x:ArrayLike<number>,i:number)=>x[3*i]+','+x[3*i+1]+','+x[3*i+2],where=new Map(old.map((_,i)=>i).reduce<[string,number][]>((l,i)=>(l.push([key(s.x,i),i]),l),[])); const n=3*r.m.V,x=r.x.slice(0,n)
  return make(x,r.m.indices(),Float64Array.from({length:n/3},(_,i)=>{const j=where.get(key(x,i));return j===undefined?(old[a]!+old[b]!)/2:old[j]!})) }
