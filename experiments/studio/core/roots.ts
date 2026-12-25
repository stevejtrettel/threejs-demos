import { space } from 'kit/math/functions'
import { complexFamily, type ComplexBranch } from 'kit/math/continuation'
export type C=readonly [number,number]
const cubic=complexFamily(space('root',2),space('parameter',2),(z,w)=>z.pow(3).sub(z.mul(3)).sub(w)) // z³ − 3z = w, branch values ±2
export interface Roots { w:C; at:readonly ComplexBranch[]; trail:readonly C[]; tracks:readonly (readonly C[])[] }
export const start=():Roots=>{ const at=[[0,0],[Math.sqrt(3),0],[-Math.sqrt(3),0]].map(z=>cubic.branch(z as any,[0,0])); return {w:[0,0],at,trail:[[0,0]],tracks:at.map(b=>[[b.value[0]!,b.value[1]!] as const])} }
export const move=(s:Roots,to:C):Roots=>{ if(to[0]===s.w[0]&&to[1]===s.w[1]) return s
  const at=s.at.map(b=>{const t=b.transport([[...s.w],[...to]] as any,{steps:8}); if(!t.complete) throw new RangeError('The path passes too close to a branch value'); return t.arrival as ComplexBranch})
  return {w:to,at,trail:[...s.trail,to],tracks:s.tracks.map((q,i)=>[...q,[at[i]!.value[0]!,at[i]!.value[1]!] as const])} }
/** Where did each root go, when w is back at 0? */
export const permutation=(s:Roots)=>{ const home=start().at; return s.at.map(b=>home.findIndex(h=>Math.hypot(h.value[0]!-b.value[0]!,h.value[1]!-b.value[1]!)<1e-6)) }
