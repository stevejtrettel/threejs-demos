import { sketch } from '../core/steps.ts'
import { host, type Link } from '../core/tasks.ts'
const nap=(ms:number)=>new Promise<void>(f=>setTimeout(f,ms))
{ let n=0,dropped=0; const k=sketch(()=>{}),N=k.input('N',20),g=k.input('g',1); const items=k.step('items',[N],N=>Array.from({length:N},(_,i)=>i))
  const f=k.each('family',items,[g],(i,g)=>{n++;return {i,v:i*g}},{drop:()=>dropped++}); const say=(t:string,go:()=>void)=>{n=dropped=0;go();k.refresh();console.log(t.padEnd(26),'solves',n,'dropped',dropped,'size',f.value.length)}
  say('sync 20→21',()=>N.set(21));say('sync 21→18',()=>N.set(18));say('sync shared input',()=>g.set(2)) }
const tasks={mul:(i:number,g:number)=>({i,g,v:i*g})}
async function trial(t:number){ let seed=t*104729+7; const rnd=()=>{seed=(seed*1664525+1013904223)%4294967296;return seed/4294967296}
  const open=():Link=>{let dead=false;const lane=()=>{let tail=Promise.resolve();return(f:()=>void)=>{const d=nap(rnd()*5);tail=tail.then(()=>d).then(()=>{if(!dead)f()})}},down=lane(),up=lane()
    const l:Link={post:m=>down(()=>h(m)),close(){dead=true}},h=host(tasks,m=>up(()=>l.onmessage?.(m)),()=>nap(0));return l}
  let bad=0; const k=sketch(f=>setTimeout(f,0)),N=k.input('N',10),g=k.input('g',1),items=k.step('items',[N],N=>Array.from({length:N},(_,i)=>i)),f=k.eachTask('fam',items,[g],{open,types:tasks},'mul')
  k.step('check',[g,f],(g,f)=>{for(const m of f)if(m.value.g!==g||m.value.i!==m.item)bad++}); k.step('size',[N,f],(N,f)=>{if(f.length>N)bad++})
  for(let i=0;i<30;i++){if(rnd()<.6)N.set(Math.floor(rnd()*30));else g.set(Math.floor(rnd()*4));await nap(rnd()*10)}
  await nap(5) // let the last edit reach the family
  for(let i=0;i<40&&!(f as any).done;i++)await nap(15); await nap(5)
  const ok=f.value.length===N.value&&f.value.every((m,i)=>m.value.v===i*g.value)
  const a=(f as any).solves,size=N.value; N.set(size+1); await nap(5); for(let i=0;i<40&&!(f as any).done;i++)await nap(15); const grow=(f as any).solves-a; k.close(); return {bad,ok,grow} }
const r=await Promise.all(Array.from({length:60},(_,t)=>trial(t))); console.log('worker family trials',r.length,'mismatched',r.reduce((a,x)=>a+x.bad,0),'wrong final',r.filter(x=>!x.ok).length,'solves for one more member',[...new Set(r.map(x=>x.grow))])
