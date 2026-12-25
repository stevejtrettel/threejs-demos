// Attack the older-answer rule with random latency and random edits.
import { sketch } from '../core/steps.ts'
import { host, type Link, type Tasks } from '../core/tasks.ts'
const nap=(ms:number)=>new Promise<void>(f=>setTimeout(f,ms))
function fake(tasks:Tasks,delay:()=>number,crash=()=>false):()=>Link { return ()=>{ let dead=false
  // Messages keep their order in each direction, as real workers guarantee.
  const lane=()=>{let tail=Promise.resolve();return (f:()=>void)=>{const due=nap(delay());tail=tail.then(()=>due).then(()=>{if(!dead)f()})}}, down=lane(), up=lane()
  const l:Link={post(m){down(()=>{ if(m.name&&crash()){dead=true;l.onerror?.(new Error('crashed'));return} h(m) })},close(){dead=true}}
  const h=host(tasks,m=>{const c=structuredClone(m);up(()=>l.onmessage?.(c))},()=>nap(0),0); return l } }

// Continuous drag: an edit every 16 ms for 1.5 s, each solve 40 ms.
{ const busy=(ms:number)=>{const t=performance.now();while(performance.now()-t<ms);}; void busy
  const tasks={solve:async(x:number)=>{await nap(40);return x}}; const k=sketch(f=>setTimeout(f,0)),x=k.input('x',0),s=k.task('solve',[x],{open:fake(tasks,()=>0),types:tasks},'solve'); let shown=0;let worst=0
  k.step('draw',[s],v=>{shown++;worst=Math.max(worst,x0()-v)}); const x0=()=>(x as any).raw
  for(let i=1;i<=94;i++){x.set(i);await nap(16)} const during=shown; await nap(120); console.log('drag: pictures while moving',during,'furthest behind',worst,'edits, final',s.value,'of',x.value); k.close() }
// Orbit client from the repo under the same drag.
{ const {orbitClient}=await import('../../../demos/falling-triangles/orbit-client.ts'); let shown=0
  const create=()=>{const w:any={terminate(){},postMessage(m:any){setTimeout(()=>w.onmessage?.({data:{id:m.id,reason:'diverged'}}),40)}};return w}
  const c=orbitClient(create,()=>{shown++},()=>{}); for(let i=1;i<=94;i++){c.start({u:i,v:0});await nap(16)} const d=shown; await nap(120); console.log('repo orbit client: pictures while moving',d,'after stopping',shown-d); c.dispose() }
