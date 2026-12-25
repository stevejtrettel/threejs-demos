// Any bar linkage with point or rod masses. Poses are free joint positions; the bars are constraints.
export type V=Float64Array; export type P2=readonly [number,number]
export interface Bars { pins:readonly (P2|null)[]; bars:readonly (readonly [number,number])[]; lengths:readonly number[]; hinge?:number; rod?:number }
export interface Free { q:V; v:V }
function solveSPD(A:number[][],b:V){ const n=b.length,x=b.slice(); for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(A[r]![c]!)>Math.abs(A[p]![c]!))p=r;[A[c],A[p]]=[A[p]!,A[c]!];[x[c],x[p]]=[x[p]!,x[c]!];if(!(Math.abs(A[c]![c]!)>1e-13))throw new RangeError('The bars are not independent here');for(let r=c+1;r<n;r++){const f=A[r]![c]!/A[c]![c]!;if(f){for(let k=c;k<n;k++)A[r]![k]!-=f*A[c]![k]!;x[r]!-=f*x[c]!}}} for(let r=n-1;r>=0;r--){let s=x[r]!;for(let k=r+1;k<n;k++)s-=A[r]![k]!*x[k]!;x[r]=s/A[r]![r]!} return x }
export function linkage({pins,bars,lengths,hinge=1,rod=0}:Bars){
  let n=0; const at=pins.map(p=>p?-1:(n+=2)-2), m=bars.length
  // Kinetic energy ½ vᵀWv. A uniform rod of mass r gives r/3 at each end and r/6 between them.
  const W=Array.from({length:n/2},()=>new Float64Array(n/2)); at.forEach(i=>{if(i>=0)W[i/2]![i/2]!+=hinge}); for(const [a,b] of bars){const i=at[a]!/2,j=at[b]!/2;if(i>=0)W[i]![i]!+=rod/3;if(j>=0)W[j]![j]!+=rod/3;if(i>=0&&j>=0){W[i]![j]!+=rod/6;W[j]![i]!+=rod/6}}
  const inv=(W:readonly V[])=>{const N=n/2,cols=W.map((_,k)=>{const e=new Float64Array(N);e[k]=1;return solveSPD(W.map(r=>[...r]),e)});return cols}, Wi=inv(W)
  const apply=(M:readonly V[],v:V)=>{const o=new Float64Array(n);for(let i=0;i<n/2;i++)for(let j=0;j<n/2;j++){const w=M[i]![j]!;if(w){o[2*i]!+=w*v[2*j]!;o[2*i+1]!+=w*v[2*j+1]!}}return o}
  const dot=(a:V,b:V)=>{let s=0;for(let i=0;i<a.length;i++)s+=a[i]!*b[i]!;return s}, inner=(a:V,b:V)=>dot(a,apply(W,b))
  const joints=(q:V):P2[]=>pins.map((p,i)=>p??[q[at[i]!]!,q[at[i]!+1]!])
  function jac(q:V){ const x=joints(q), c=new Float64Array(m), J=bars.map(([a,b],e)=>{const r=new Float64Array(n),dx=x[a]![0]-x[b]![0],dy=x[a]![1]-x[b]![1],l=lengths[e]!;c[e]=(dx*dx+dy*dy-l*l)/(2*l);if(at[a]!>=0){r[at[a]!]=dx/l;r[at[a]!+1]=dy/l}if(at[b]!>=0){r[at[b]!]=-dx/l;r[at[b]!+1]=-dy/l}return r}); return {c,J} }
  /** Remove a combination of W⁻¹Jᵀ so that K J·x = rhs. */
  function push(J:V[],K:V[],M:readonly V[],rhs:V){ const R=J.map(r=>apply(M,r)), lam=solveSPD(K.map(k=>R.map(r=>dot(k,r))),rhs), o=new Float64Array(n); R.forEach((r,e)=>{for(let i=0;i<n;i++)o[i]!+=lam[e]!*r[i]!}); return o }
  function onto(q0:V,M:readonly V[]=Wi,along?:V[]){ let q=q0.slice(); for(let k=0;k<40;k++){const {c,J}=jac(q); if(Math.max(...c.map(Math.abs))<1e-13) return q; const d=push(along??J,J,M,c); for(let i=0;i<n;i++)q[i]!-=d[i]!} if(Math.max(...jac(q).c.map(Math.abs))<1e-10) return q; throw new RangeError('No pose near there') }
  const tangent=(q:V,v:V)=>{const {J}=jac(q),d=push(J,J,Wi,Float64Array.from(J,r=>dot(r,v)));return v.map((x,i)=>x-d[i]!)}
  const speed=(v:V)=>Math.sqrt(inner(v,v))
  return {joints,bars,inner,speed,tangent,nearest:(q:V)=>onto(q),residual:(q:V)=>Math.max(...jac(q).c.map(Math.abs)),
    launch(q:V,v:V,s=1):Free{ const w=tangent(q,v),k=speed(w); return {q,v:k>1e-9?w.map(x=>x*s/k):w} },
    /** Free motion. Symmetric: forces act along the constraint normals at the start of each step. */
    free({q,v}:Free,h:number):Free{ const {J}=jac(q); const q1=onto(q.map((x,i)=>x+h*v[i]!),Wi,J), w=tangent(q1,q1.map((x,i)=>(x-q[i]!)/h)), s0=speed(v),s1=speed(w); return {q:q1,v:w.map(x=>x*s0/(s1||1))} },
    /** Bring joint i toward a point by moving through poses. Stops at the edge of its reach. */
    reach(q:V,i:number,to:P2):V{ const k=at[i]!; if(k<0) return q
      const hold=(q0:V,x:number,y:number)=>{ let q=q0.slice(); for(let n=0;n<30;n++){ const {c,J}=jac(q),ex=new Float64Array(q.length),ey=ex.slice(); ex[k]=1;ey[k+1]=1; const C=Float64Array.from([...c,q[k]!-x,q[k+1]!-y]); if(Math.max(...C.map(Math.abs))<1e-12) return q; const K=[...J,ex,ey],d=push(K,K,Wi,C),size=Math.max(...d.map(Math.abs)),f=Math.min(1,.3/size); for(let j=0;j<q.length;j++)q[j]!-=f*d[j]! } throw new RangeError('Out of reach') }
      let now=q, step=.08; for(let s=0;s<120&&step>1e-3;s++){ const dx=to[0]-now[k]!,dy=to[1]-now[k+1]!,d=Math.hypot(dx,dy); if(d<1e-9) break; const f=Math.min(1,step/d); try{ const next=hold(now,now[k]!+f*dx,now[k+1]!+f*dy); if(Math.max(...next.map((x,j)=>Math.abs(x-now[j]!)))>.6) throw new RangeError('Jump'); now=next; step=Math.min(.08,1.5*step) }catch{ step/=2 } } return now } } }
export type Linkage=ReturnType<typeof linkage>
export const chain=(rods:number,L:number,mass:{hinge?:number,rod?:number}={})=>linkage({pins:[[0,0],...Array(rods-1).fill(null),[L,0]],bars:Array.from({length:rods},(_,i)=>[i,i+1] as const),lengths:Array(rods).fill(1),...mass})

/** Four rods, 2 < L < 4: poses form a sphere, with the (φ,t) coordinates of the linkage papers. */
export function sphere4(L:number,mass:{hinge?:number,rod?:number}={}){ const link=chain(4,L,mass), {acos,asin,atan2,sin,cos,hypot,sqrt}=Math, alpha=acos((L*L-8)/(2*L))
  function pose(phi:number,t:number):V{ const th=alpha*sin(phi),x3=L-cos(th),y3=-sin(th),d=hypot(x3,y3),ai=acos((d*d-3)/(2*d)),ti=ai*sin(t),R=atan2(y3,x3)+ti,x2=x3-cos(R),y2=y3-sin(R),r=hypot(x2,y2),nu=(cos(t)<0?-2:2)*sqrt(Math.max(0,d*sin((ai+ti)/2)*sin((ai-ti)/2))),k=nu/(2*r); return Float64Array.of(x2/2-k*y2,y2/2+k*x2,x2,y2,x3,y3) }
  function angles(q:V):P2{ const [x1,y1,x2,y2,x3,y3]=q as unknown as number[],cl=(x:number)=>Math.max(-1,Math.min(1,x)),phi=asin(cl(atan2(-y3!,L-x3!)/alpha)),d=hypot(x3!,y3!),ai=acos((d*d-3)/(2*d)); let ti=atan2(y3!-y2!,x3!-x2!)-atan2(y3!,x3!); ti=atan2(sin(ti),cos(ti)); const s=cl(ti/ai),side=x2!*y1!-y2!*x1!; return [phi,side>=0?asin(s):Math.PI-asin(s)] }
  /** First and second fundamental forms in joint space with the kinetic metric. */
  function shape(phi:number,t:number){ const e=2e-4,Q=(a:number,b:number)=>pose(phi+a*e,t+b*e),o=Q(0,0),A=Q(1,0),B=Q(-1,0),C=Q(0,1),D=Q(0,-1),pp=Q(1,1),pm=Q(1,-1),mp=Q(-1,1),mm=Q(-1,-1),{inner}=link
    const u=o.map((_,i)=>(A[i]!-B[i]!)/(2*e)),v=o.map((_,i)=>(C[i]!-D[i]!)/(2*e)),uu=o.map((x,i)=>(A[i]!-2*x+B[i]!)/e**2),vv=o.map((x,i)=>(C[i]!-2*x+D[i]!)/e**2),uv=o.map((_,i)=>(pp[i]!-pm[i]!-mp[i]!+mm[i]!)/(4*e*e))
    const E=inner(u,u),F=inner(u,v),G=inner(v,v),area=sqrt(E*G-F*F); const nor=(w:V)=>{const a=inner(w,u),b=inner(w,v),x=(G*a-F*b)/(E*G-F*F),y=(E*b-F*a)/(E*G-F*F);return w.map((z,i)=>z-x*u[i]!-y*v[i]!)}
    const L11=nor(uu),L12=nor(uv),L22=nor(vv),K=(inner(L11,L22)-inner(L12,L12))/area**2
    const a=1/sqrt(E),b=-F/(sqrt(E)*area),c=sqrt(E)/area, I11=L11.map(x=>x*a*a),I12=o.map((_,i)=>a*(b*L11[i]!+c*L12[i]!)),I22=o.map((_,i)=>b*b*L11[i]!+2*b*c*L12[i]!+c*c*L22[i]!)
    return {K,bending:inner(I11,I11)+2*inner(I12,I12)+inner(I22,I22),area} }
  /** Directions within half an angle of the given one, at equal speed. */
  function fan({q,v}:Free,n:number,half:number):Free[]{ if(n<2) return [{q,v}]; const s=link.speed(v),[a,t]=angles(q),e=1e-5,A=pose(a,t+e),B=pose(a,t-e),C=pose(a+e,t),D=pose(a-e,t); let best=q,m=-1; for(const [x,y] of [[A,B],[C,D]] as const){const w=x.map((z,i)=>(z-y[i]!)/(2*e)),k=link.inner(w,v)/(s*s),u=w.map((z,i)=>z-k*v[i]!),l=link.speed(u);if(l>m){m=l;best=u.map(z=>z*s/l)}} return Array.from({length:n},(_,i)=>{const h=-half+2*half*i/(n-1);return {q,v:v.map((z,j)=>z*cos(h)+best[j]!*sin(h))}}) }
  return {...link,L,pose,angles,shape,fan} }
export type Sphere4=ReturnType<typeof sphere4>
