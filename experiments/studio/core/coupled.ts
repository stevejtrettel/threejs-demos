// V = ½ω₁²x² + ½ω₂²y² + εx²y, as in oscillator-coupled-motion. Leapfrog.
export interface Pt { x:number; y:number; vx:number; vy:number }
export const law=(eps:number,w1=1,w2=1.4)=>({V:(x:number,y:number)=>.5*w1*w1*x*x+.5*w2*w2*y*y+eps*x*x*y,F:(x:number,y:number)=>[-w1*w1*x-2*eps*x*y,-w2*w2*y-eps*x*x] as const})
export type Law=ReturnType<typeof law>
export function step(s:Pt,dt:number,{F}:Law):Pt{ const n=Math.ceil(dt*400),h=dt/n;let {x,y,vx,vy}=s,[a,b]=F(x,y);for(let i=0;i<n;i++){vx+=h/2*a;vy+=h/2*b;x+=h*vx;y+=h*vy;[a,b]=F(x,y);vx+=h/2*a;vy+=h/2*b} if(Math.hypot(x,y)>6) throw new RangeError('It escaped over the edge of the well'); return {x,y,vx,vy} }
export const energy=(s:Pt,l:Law)=>.5*(s.vx**2+s.vy**2)+l.V(s.x,s.y)
