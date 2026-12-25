import { integrate } from '../../../demos/falling-triangles/compute.ts'
const t:number[]=[]; let seed=5; const rnd=()=>{seed=(seed*1664525+1013904223)%4294967296;return seed/4294967296}; let bytes=0
while(t.length<60){const u=2*rnd()-1,v=2*rnd()-1;if(u*u+v*v>.97)continue;const a=performance.now(),r=integrate({u,v}).next().value;t.push(performance.now()-a);bytes=Math.max(bytes,r.rows.byteLength)}
t.sort((a,b)=>a-b);console.log('first orbit preview ms: median',t[30]!.toFixed(0),'p95',t[56]!.toFixed(0),'max',t[59]!.toFixed(0),'largest result KB',(bytes/1024).toFixed(0))
