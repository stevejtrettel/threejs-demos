// H = p²/2 − cos q. Leapfrog.
export interface Swing { q:number; p:number }
export const energy=(q:number,p:number)=>p*p/2-Math.cos(q)
const wrap=(d:number)=>Math.atan2(Math.sin(d),Math.cos(d))
export const step=({q,p}:Swing,dt:number):Swing=>{ const n=Math.ceil(dt*240),d=dt/n; for(let i=0;i<n;i++){const h=p-d/2*Math.sin(q);q+=d*h;p=h-d/2*Math.sin(q)} return {q,p} }
export const swing=(s:Swing,q:number):Swing=>({q:s.q+wrap(q-s.q),p:0})
/** Let go with the speed of the hand. */
export const release=(track:readonly {time:number,state:Swing}[]):Swing=>{ const a=track[0]!,b=track.at(-1)!; return {q:b.state.q,p:b.time>a.time&&b.state.p===0?(b.state.q-a.state.q)/(b.time-a.time):b.state.p} }
