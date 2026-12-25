// Attack the older-answer rule with random latency and random edits.
import { sketch } from '../core/steps.ts'
import { host, type Link, type Tasks } from '../core/tasks.ts'
const nap=(ms:number)=>new Promise<void>(f=>setTimeout(f,ms))
function fake(tasks:Tasks,delay:()=>number,crash=()=>false):()=>Link { return ()=>{ let dead=false
  // Messages keep their order in each direction, as real workers guarantee.
  const lane=()=>{let tail=Promise.resolve();return (f:()=>void)=>{const due=nap(delay());tail=tail.then(()=>due).then(()=>{if(!dead)f()})}}, down=lane(), up=lane()
  const l:Link={post(m){down(()=>{ if(m.name&&crash()){dead=true;l.onerror?.(new Error('crashed'));return} h(m) })},close(){dead=true}}
  const h=host(tasks,m=>{const c=structuredClone(m);up(()=>l.onmessage?.(c))},()=>nap(0),0); return l } }

async function property(trial:number){ let seed=trial*7919+1; const rnd=()=>{seed=(seed*1664525+1013904223)%4294967296;return seed/4294967296}
  let bad=0,seenPairs=0
  const tasks={square:(x:number)=>({x,y:x*x}),slow:function*(x:number){for(let k=1;k<=3;k++)yield {x,k}},sum:(s:{x:number,y:number},z:number)=>({x:s.x,z,t:s.y+z})}
  const open=fake(tasks,()=>rnd()*6,()=>rnd()<.05)
  const k=sketch(f=>setTimeout(f,0)), x=k.input('x',0), z=k.input('z',100), time=k.input('time',0)
  const sq=k.task('square',[x],{open,types:tasks},'square'), sl=k.task('slow',[x],{open,types:tasks},'slow'), chain=k.task('sum',[sq,z],{open,types:tasks},'sum')
  k.step('x with square',[x,sq],(x,s)=>{seenPairs++;if(s.x!==x)bad++})
  k.step('two tasks',[sq,sl],(a,b)=>{seenPairs++;if(a.x!==b.x)bad++})
  k.step('derived with task',[k.step('2x',[x],x=>2*x),sl],(d,s)=>{seenPairs++;if(d!==2*s.x)bad++})
  k.step('chain with root',[x,chain],(x,c)=>{seenPairs++;if(c.x!==x)bad++})
  k.step('chain with middle',[sq,chain],(s,c)=>{seenPairs++;if(c.x!==s.x)bad++})
  k.step('z with chain',[z,chain],(z,c)=>{seenPairs++;if(c.z!==z)bad++})
  let scrub=0; k.step('time with square',[time,sq],()=>{scrub++})
  for(let i=0;i<40;i++){ const r=rnd(); if(r<.5)x.set(Math.floor(rnd()*50)); else if(r<.7)z.set(Math.floor(rnd()*50)); else time.set(i+1); await nap(rnd()*8) }
  for(let i=0;i<40&&!k.nodes.every(n=>n.current);i++){ k.nodes.filter(n=>n.error).forEach(n=>(n as any).retry?.()); await nap(30) }
  const settled=k.nodes.every(n=>n.current)&&sq.value.x===x.value&&chain.value.t===x.value**2+z.value&&sl.value.k===3&&sl.value.x===x.value
  if(!settled&&!(globalThis as any).told){(globalThis as any).told=1;console.log('unsettled',trial,k.nodes.map(n=>[n.label,n.raw,n.behind,n.blocked,[...n.lag].map(t=>t.label),String(n.error??'')]))}
  k.close(); return {bad,seenPairs,settled} }
{ const all=[] as any[]; const from=+(process.argv[2]??0); for(let b=0;b<2;b++) all.push(...await Promise.all(Array.from({length:25},(_,t)=>property(from+b*25+t))))
  console.log('random runs',all.length,'combined readings',all.reduce((a,r)=>a+r.seenPairs,0),'mismatched',all.reduce((a,r)=>a+r.bad,0),'did not settle',all.filter(r=>!r.settled).length) }

