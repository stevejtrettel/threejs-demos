import { surface } from 'kit/math'
import { hopfTorus } from '../../../kit/math/lie/hopf-torus.ts'
import { project } from '../../../demos/pinkall/model.ts'
/** A closed curve on the sphere through latitudes at equally spaced longitudes. */
export function curveThrough(lat:readonly number[]) { const n=lat.length, m=(n-1)/2, tau=2*Math.PI // odd n: trigonometric interpolation
  const A=Array.from({length:m+1},(_,k)=>2/n*lat.reduce((s,y,j)=>s+y*Math.cos(tau*k*j/n),0)), B=A.map((_,k)=>2/n*lat.reduce((s,y,j)=>s+y*Math.sin(tau*k*j/n),0))
  return (t:number)=>{ const a=tau*t; let b=A[0]!/2,db=0; for(let k=1;k<=m;k++){const c=Math.cos(k*a),s=Math.sin(k*a);b+=A[k]!*c+B[k]!*s;db+=tau*k*(B[k]!*c-A[k]!*s)}
    const x=Math.cos(a),y=Math.sin(a),r=Math.cos(b),z=Math.sin(b); return {point:[r*x,r*y,z] as const,velocity:[-z*db*x-r*tau*y,-z*db*y+r*tau*x,r*db] as const,latitude:b} } }
export function torusOver(lat:readonly number[]) { const loop=curveThrough(lat), t=hopfTorus(loop as any,Math.PI); let v0=NaN, row:ReturnType<typeof t.fiber>
  return {loop,modulus:t.modulus,X:surface([0,1],[0,1],(u,v)=>{ if(v!==v0){row=t.fiber(v);v0=v} return project(row.lift(4*Math.PI*u),Math.PI/2) })} }
