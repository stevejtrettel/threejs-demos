// Mesh edits as immutable states around the repo's in-place Topology.
import { example, edit } from '../../../demos/half-edge/examples.ts'
import { Topology } from '../../../demos/half-edge/topology.ts'
export interface Lab { x:Float64Array; faces:Uint32Array; m:Topology; h:number }
export const load=(shape:number):Lab=>{ const {x,faces}=example(shape), m=new Topology(x.length/3,faces); return {x,faces,m,h:m.first[Math.floor(m.F*.72)]!} }
/** From plain data. The selected edge is stored by its ends, since rebuilding renumbers edges. */
export const rebuild=(d:{x:number[],faces:number[],h:readonly [number,number]}):Lab=>{ const x=Float64Array.from(d.x),faces=Uint32Array.from(d.faces),m=new Topology(x.length/3,faces); return {x,faces,m,h:m.find(...d.h as [number,number])} }
const change=(op:string)=>(s:Lab):Lab=>{ // rebuild first: the original edits in place
  const m=new Topology(s.x.length/3,s.faces), h=m.find(s.m.tail[s.h]!,s.m.head(s.h)), r=edit({x:s.x,faces:s.faces},m,h,op); r.m.validate(); return {x:r.x.slice(),faces:r.m.indices(),m:r.m,h:r.h} }
export const commands={ select:(s:Lab,a:number,b:number):Lab=>({...s,h:s.m.find(a,b)}), flip:change('flip'), split:change('split'), collapse:change('collapse') }
