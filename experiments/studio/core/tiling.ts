// Reflection group of a hyperbolic (p,q,r) triangle, as in the triangle-tiling demo.
export type C=readonly [number,number]; type M=readonly [number,number,number,number]
export interface Tile { m:M; odd:boolean; depth:number }
const mul=(a:M,b:M):M=>[a[0]*b[0]+a[1]*b[2],a[0]*b[1]+a[1]*b[3],a[2]*b[0]+a[3]*b[2],a[2]*b[1]+a[3]*b[3]]
export const act=({m:[a,b,c,d],odd}:Tile,[x,y]:C):C=>{ const Y=odd?-y:y,p=a*x+b,q=a*Y,r=c*x+d,s=c*Y,n=r*r+s*s; return [(p*r+q*s)/n,(q*r-p*s)/n] }
export function triangle([p,q,r]:readonly number[]){ const [P,Q,R]=[p!,q!,r!].map(n=>Math.PI/n) as [number,number,number], {sin,cos}=Math
  if(P+Q+R>=Math.PI) throw new RangeError('1/p + 1/q + 1/r must be less than 1')
  const b=Math.acosh((cos(Q)+cos(P)*cos(R))/(sin(P)*sin(R))), c=Math.acosh((cos(R)+cos(P)*cos(Q))/(sin(P)*sin(Q))), B=Math.exp(c), c3=cos(P)/sin(P), r3=1/sin(P), t=2*Math.atan(Math.tan((Math.PI-P)/2)*Math.exp(-b)), K:C=[c3+r3*cos(t),r3*sin(t)], cx=(K[0]**2+K[1]**2-B*B)/(2*K[0]), r2=Math.hypot(cx,B)
  const arc=(x:number,r:number,a:number,b:number,n=10):C[]=>Array.from({length:n},(_,i)=>{const t=a+(b-a)*i/n;return [x+r*cos(t),r*sin(t)]})
  const edge:C[]=[...Array.from({length:10},(_,i):C=>[0,B**(i/10)]),...arc(cx,r2,Math.atan2(B,-cx),Math.atan2(K[1],K[0]-cx)),...arc(c3,r3,t,Math.PI-P)]
  return {vertices:[[0,1],[0,B],K] as C[],edge,mirrors:[[-1,0,0,1],[cos(P),sin(P),sin(P),-cos(P)],[cx/r2,(r2*r2-cx*cx)/r2,1/r2,-cx/r2]] as M[]} }
export function tiles(t:ReturnType<typeof triangle>,limit:number):Tile[]{ const out:Tile[]=[{m:[1,0,0,1],odd:false,depth:0}],seen=new Set<string>(); const key=(x:Tile)=>{const s=x.m.find(v=>Math.abs(v)>1e-7)!<0?-1:1;return x.m.map(v=>Math.round(s*v*1e5)+0).join()+x.odd}
  seen.add(key(out[0]!)); for(let i=0;i<out.length&&out.length<limit;i++) for(const r of t.mirrors){ const n={m:mul(out[i]!.m,r),odd:!out[i]!.odd,depth:out[i]!.depth+1},k=key(n); if(!seen.has(k)&&out.length<limit){seen.add(k);out.push(n)} } return out }
export const disk=([x,y]:C):C=>{ const n=x*x+(y+1)**2; return [(x*x+y*y-1)/n,-2*x/n] }
