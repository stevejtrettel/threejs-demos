import { Dop853, record } from 'kit/math'
/** The curve with given curvature and torsion, by the Frenet equations. State: position, T, N, B. */
export function reconstruct(k:(s:number)=>number,tau:(s:number)=>number,L:number){
  const y0=[0,0,0, 1,0,0, 0,1,0, 0,0,1]
  const half=(to:number)=>{const r=record(new Dop853({dimension:12,rhs(s,y,o){const a=k(s),b=tau(s);for(let i=0;i<3;i++){const T=y[3+i]!,N=y[6+i]!,B=y[9+i]!;o[i]=T;o[3+i]=a*N;o[6+i]=-a*T+b*B;o[9+i]=-b*N}}},{rtol:1e-9,atol:1e-10}),y0,{from:0,to});if(r.status!=='ok'||!r.trajectory)throw new RangeError('Curve could not be integrated');return r.trajectory}
  const f=half(L),b=half(-L); return (s:number)=>{const y=(s<0?b:f).evaluate(s);const v=(i:number)=>[y[i]!,y[i+1]!,y[i+2]!] as const;return {x:v(0),T:v(3),N:v(6),B:v(9)}} }
