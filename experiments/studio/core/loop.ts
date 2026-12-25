// A closed polygon moving by curvature: x_t = x_ss. Semi-implicit, and points are respaced only when they get uneven,
// since each respacing cuts corners and loses area.
export type Loop=Float64Array
export const area=(x:Loop)=>{let s=0;const n=x.length/2;for(let i=0;i<n;i++){const j=(i+1)%n;s+=x[2*i]!*x[2*j+1]!-x[2*j]!*x[2*i+1]!}return s/2}
export const length=(x:Loop)=>{let s=0;const n=x.length/2;for(let i=0;i<n;i++){const j=(i+1)%n;s+=Math.hypot(x[2*i]!-x[2*j]!,x[2*i+1]!-x[2*j+1]!)}return s}
export function even(x:Loop,m=x.length/2):Loop{ const n=x.length/2,s=[0];for(let i=0;i<n;i++){const j=(i+1)%n;s.push(s[i]!+Math.hypot(x[2*i]!-x[2*j]!,x[2*i+1]!-x[2*j+1]!))} const o=new Float64Array(2*m);let k=0;for(let i=0;i<m;i++){const t=s[n]!*i/m;while(s[k+1]!<t)k++;const f=(t-s[k]!)/(s[k+1]!-s[k]!||1),j=(k+1)%n;o[2*i]=(1-f)*x[2*k]!+f*x[2*j]!;o[2*i+1]=(1-f)*x[2*k+1]!+f*x[2*j+1]!}return o }
export function shorten(x:Loop,dt:number):Loop{ const A=area(x); if(Math.abs(A)<.02) throw new RangeError('The curve has shrunk to a point'); const n=x.length/2,e=Array.from({length:n},(_,i)=>{const j=(i+1)%n;return Math.hypot(x[2*i]!-x[2*j]!,x[2*i+1]!-x[2*j+1]!)}); const lo=new Float64Array(n),di=new Float64Array(n),up=new Float64Array(n);for(let i=0;i<n;i++){const l=e[(i+n-1)%n]!,r=e[i]!,w=2*dt/(l+r);lo[i]=-w/l;up[i]=-w/r;di[i]=1-lo[i]!-up[i]!}
  const solve=(b:Float64Array)=>{ // cyclic Thomas
    const g=-di[0]!,d=di.slice(),u=new Float64Array(n);d[0]!-=g;d[n-1]!-=lo[0]!*up[n-1]!/g;u[0]=g;u[n-1]=up[n-1]!;const tri=(r:Float64Array)=>{const c=new Float64Array(n),y=r.slice();c[0]=up[0]!/d[0]!;y[0]!/=d[0]!;for(let i=1;i<n;i++){const m=d[i]!-lo[i]!*c[i-1]!;c[i]=up[i]!/m;y[i]=(y[i]!-lo[i]!*y[i-1]!)/m}for(let i=n-2;i>=0;i--)y[i]!-=c[i]!*y[i+1]!;return y},y=tri(b),z=tri(u),f=(y[0]!+lo[0]!*y[n-1]!/g)/(1+z[0]!+lo[0]!*z[n-1]!/g);return y.map((v,i)=>v-f*z[i]!) }
  const X=solve(Float64Array.from({length:n},(_,i)=>x[2*i]!)),Y=solve(Float64Array.from({length:n},(_,i)=>x[2*i+1]!)),o=new Float64Array(2*n);for(let i=0;i<n;i++){o[2*i]=X[i]!;o[2*i+1]=Y[i]!}return Math.max(...e)>2*Math.min(...e)?even(o):o }
export const blob=(n=240):Loop=>even(Float64Array.from({length:2*n},(_,i)=>{const t=2*Math.PI*(i>>1)/n,r=1.1+.45*Math.cos(3*t)+.25*Math.sin(5*t);return i%2?r*Math.sin(t):r*Math.cos(t)}))
/** How strongly each point follows the one that was taken hold of. */
export const pull=(x:Loop,at:number,reach:number)=>{const n=x.length/2,h=length(x)/n;return Float64Array.from({length:n},(_,i)=>{const k=Math.abs(i-at),d=h*Math.min(k,n-k)/reach;return d<1?(1-d*d)**2:0})}
