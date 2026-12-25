import { triangle, tiles, act, disk } from '../core/tiling.ts'
for(const k of [[2,3,7],[2,4,5],[3,3,4]]){ const t=triangle(k),T=tiles(t,1500),b=new Map<string,any>(); let n=0,shown=0
  for(const x of T){const z=act(x,[.12,1.15]),key=z.map(v=>v.toPrecision(9)).join();const y=b.get(key);if(y){n++;if(shown++<2)console.log(k.join(),y.odd,x.odd,y.m.map((v:number)=>v.toFixed(7)).join(' '),'|',x.m.map(v=>v.toFixed(7)).join(' '))}else b.set(key,x)}
  console.log(k.join(),'repeated in half-plane coordinates',n) }
// The original demo's own functions, extracted read-only
