// Steps, background tasks and families. File order is update order.
import { runner, type Link, type Tasks } from './tasks.ts'
export interface Cell<T> { readonly label:string; readonly value:T; readonly rev:number; readonly ready:boolean; readonly current:boolean }
export type Values<I extends readonly Cell<any>[]> = { [K in keyof I]: I[K] extends Cell<infer T> ? T : never }
type Out<F>=F extends (...a:any[])=>Generator<infer Y,infer R,any>?Y|Exclude<R,void>:F extends (...a:any[])=>infer R?Awaited<R>:never
export interface Input<T> extends Cell<T>{ set(v:T):void; onSet(f:(v:T)=>void):void }
type Tail<F>=F extends (s:any,...a:infer A)=>any?A:never
export type Track<S>=readonly {time:number,state:S}[]
/** onChange hears every state in order, and whether a new run begins. */
export interface State<S,C={}> extends Cell<S>{ held:boolean; playing:boolean; readonly refused:string; readonly canUndo:boolean; readonly do:{[K in keyof C]:(...a:Tail<C[K]>)=>boolean}
  put(s:S,fresh?:boolean):void; advance(dt:number):void; hold(f:(s:S)=>S,first:boolean):boolean; release(track:Track<S>):void; undo():boolean; redo():boolean; restart():void; onChange(f:(s:S,fresh:boolean)=>void):void }
interface Node extends Cell<any> { value:any; raw:any; rev:number; inputs:readonly Node[]; run?:()=>void; runs:number; ms:number; error?:unknown; blocked:boolean; behind:boolean; lag:Set<Node>; close?:()=>void }
export type Remote<T extends Tasks>={open:()=>Link,types?:T}

export function sketch(schedule:(f:()=>void)=>void = f=>f()) {
  const nodes:Node[]=[]; let queued=false, closed=false
  let running:{label:string}|undefined
  function make(label:string,inputs:readonly Node[]):Node {
    for(const i of inputs) if(!nodes.includes(i)) throw new Error(label+': input is not from this sketch')
    const n:any={label,inputs,raw:undefined,rev:0,runs:0,ms:0,error:undefined,blocked:false,behind:false,lag:new Set()}
    Object.defineProperties(n,{ value:{get(){
        if(running) throw new Error(`step "${running.label}" reads "${label}" without listing it as an input`)
        if(n.error!==undefined) throw new Error(`"${label}" has no current value: ${(n.error as Error).message}`)
        if(!n.rev) throw new Error(`"${label}" has not finished yet`)
        return n.raw }}, ready:{get:()=>n.rev>0&&n.error===undefined}, current:{get:()=>n.rev>0&&n.error===undefined&&!n.blocked&&!n.behind&&!n.lag.size} })
    nodes.push(n); return n }
  function wake(){ if(queued||closed) return; queued=true; schedule(()=>{queued=false; refresh()}) }
  function publish(n:Node,v:any){ if(n.rev&&Object.is(v,n.raw)) return false; n.raw=v; n.rev++; return true }

  // Inputs above n, not counting routes through the task t.
  function roots(n:Node,skip?:Node,seen=new Set<Node>(),out=new Set<Node>()){ if(n===skip||seen.has(n)) return out; seen.add(n); if(!n.inputs.length) out.add(n); for(const i of n.inputs) roots(i,skip,seen,out); return out }
  const off=!!(globalThis as any).process?.env?.NOMIX // test control only
  const mixed=new Map<Node,Map<Node,boolean>>()
  /** Would n combine t's older answer with something t's inputs have since changed? */
  function mixes(n:Node,t:Node){ if(off) return false; let m=mixed.get(n); if(!m) mixed.set(n,m=new Map()); let r=m.get(t)
    if(r===undefined){ const above=roots(t); r=[...roots(n,t)].some(x=>above.has(x)); m.set(t,r) } return r }
  /** Returns false when n must wait. */
  function admit(n:Node){
    n.blocked=n.inputs.some(i=>i.error!==undefined||i.blocked); if(n.blocked) return false
    const lag=new Set<Node>(); for(const i of n.inputs) for(const t of i.lag) lag.add(t)
    n.behind=n.inputs.some(i=>!i.rev||i.behind)||[...lag].some(t=>mixes(n,t))
    if(!n.behind) n.lag=lag
    return !n.behind }

  function input<T>(label:string,value:T):Input<T> { const n=make(label,[]); n.raw=value; n.rev=1; const heard:((v:T)=>void)[]=[]
    return Object.assign(n,{ set(v:T){ if(publish(n,v)){ for(const f of heard) f(v); wake() } }, onSet(f:(v:T)=>void){heard.push(f)} }) as unknown as Input<T> }

  function compute(label:string,inputs:readonly Node[],body:(args:any[],changed:boolean[])=>any,drop?:(old:any)=>void):Node {
    const n=make(label,inputs); let seen:number[]|undefined
    n.run=()=>{ if(!admit(n)) return
      const changed=inputs.map((c,k)=>c.rev!==seen?.[k]); if(seen&&!changed.includes(true)) return
      const before=seen; seen=inputs.map(c=>c.rev); const t=performance.now(); n.runs++
      const args=inputs.map(c=>c.raw), old=n.raw, had=n.rev>0
      try{ running=n; let v; try{ v=body(args,before?changed:changed.map(()=>true)) }finally{ running=undefined } n.error=undefined; if(publish(n,v)&&had) drop?.(old) }catch(e){ n.error=e }
      n.ms=performance.now()-t }
    refresh(); wake(); return n }

  const step=<const I extends readonly Cell<any>[],T>(label:string,inputs:I,f:(...a:Values<I>)=>T,drop?:(old:T)=>void)=>
    compute(label,inputs as any,a=>f(...a as any),drop) as unknown as Cell<T>

  /** One answer per item. Unchanged items keep theirs. Changing a shared input redoes all. */
  function each<K,const I extends readonly Cell<any>[],T>(label:string,list:Cell<readonly K[]>,shared:I,f:(item:K,...a:Values<I>)=>T,o:{key?:(k:K)=>unknown,drop?:(old:T)=>void}={}):Cell<readonly T[]> {
    let kept=new Map<unknown,T>(); const key=o.key??((k:K)=>k)
    return compute(label,[list,...shared] as any,([items,...a],[,...changed])=>{
      const redo=changed.includes(true), next=new Map<unknown,T>(), fresh:T[]=[]
      try{ for(const k of items as K[]){ const id=key(k); if(next.has(id)) throw new Error('Repeated item in '+label); if(!redo&&kept.has(id)) next.set(id,kept.get(id)!); else { const v=f(k,...a as any); fresh.push(v); next.set(id,v) } } }
      catch(e){ fresh.forEach(v=>o.drop?.(v)); throw e }
      if(o.drop) for(const [id,v] of kept) if(next.get(id)!==v) o.drop(v)
      kept=next; return [...next.values()] }) as unknown as Cell<readonly T[]> }

  /** A named function in a worker. Earlier answers stay usable where the rule above allows. */
  function task<T extends Tasks,N extends keyof T&string,const I extends readonly Cell<any>[]>(label:string,inputs:I&{[K in keyof I]:unknown},remote:Remote<T>,name:N,
      o:{more?:Cell<boolean>,skip?:(...a:Values<I>)=>boolean}={}):Cell<Out<T[N]>>&{done:boolean,retry():void} {
    const n=make(label,inputs as any) as Node&{done:boolean,retry():void,stats:any}; let gen=0, seen:number[]|undefined, t0=0, lagAt=new Map<number,Set<Node>>(); n.done=false
    const r=runner(remote.open,name,!!o.more,(g,{done,...m})=>{ n.ms=performance.now()-t0; n.error=undefined; if('value' in m) publish(n,m.value); n.lag=new Set(lagAt.get(g)); if(g!==gen) n.lag.add(n); n.done=done&&g===gen; wake() },
      (g,e)=>{ if(g!==gen) return; n.error=e; n.lag=new Set(); wake() })
    n.stats=r.stats; n.close=r.close; n.retry=()=>{ seen=undefined; wake() }
    n.run=()=>{ if(o.more) r.more((o.more as any).raw)
      const lag=n.lag; if(!admit(n)) return
      const from=n.lag; n.lag=lag; const now=inputs.map(c=>(c as any).rev); if(seen&&now.every((x,k)=>x===seen![k])) { if(!lag.has(n)) n.lag=from; return }
      seen=now; gen++; n.runs++; n.done=false; n.error=undefined; t0=performance.now(); lagAt=new Map([...lagAt].slice(-2)); lagAt.set(gen,from)
      const args=inputs.map(c=>(c as any).raw)
      if(o.skip?.(...args as any)){ r.cancel(); publish(n,null); n.lag=from; n.done=true; return }
      if(n.rev) n.lag=new Set([...lag,n]); r.start(gen,args) }
    refresh(); wake(); return n as any }
  /** each, with members solved by several workers. The value fills in as members arrive. */
  function eachTask<K,T extends Tasks,N extends keyof T&string,const I extends readonly Cell<any>[]>(label:string,list:Cell<readonly K[]>,shared:I,remote:Remote<T>,name:N,o:{key?:(k:K)=>unknown,workers?:number}={}):Cell<readonly {item:K,value:Out<T[N]>}[]>&{done:boolean,retry():void} {
    type M={item:K,value:any}
    const inputs=[list,...shared] as unknown as Node[], n=make(label,inputs) as Node&{done:boolean,retry():void,solves:number}; n.done=false; n.solves=0
    let kept=new Map<unknown,M>(), items:readonly K[]=[], seen:number[]|undefined, epoch=0, serial=0, from=new Set<Node>(), args:any[]=[]; const key=o.key??((k:K)=>k)
    const jobs=new Map<number,{epoch:number,item:K,id:unknown}>()
    const pool=Array.from({length:o.workers??4},()=>{ let busy=0; const r=runner(remote.open,name,false,(g,m)=>finish(g,m.value),(g,e)=>{ const j=jobs.get(g); jobs.delete(g); busy=0; if(j?.epoch===epoch){n.error=e;wake()} else pump() })
      function finish(g:number,value:any){ const j=jobs.get(g); jobs.delete(g); busy=0
        if(j&&j.epoch===epoch&&items.some(k=>key(k)===j.id)){ kept.set(j.id,{item:j.item,value}); offer() } pump() }
      return {r,get busy(){return busy},go(item:K){busy=++serial;jobs.set(busy,{epoch,item,id:key(item)});n.solves++;r.start(busy,[item,...args])}} })
    function pump(){ if(n.error!==undefined) return; const going=new Set([...jobs.values()].filter(j=>j.epoch===epoch).map(j=>j.id))
      for(const k of items){ const id=key(k); if(kept.has(id)||going.has(id)) continue; const w=pool.find(w=>!w.busy); if(!w) return; w.go(k) } }
    // Keep the previous family up until this one is whole, or for 80 ms. Never starves.
    let holding=0, timer:any
    function offer(){ const wait=80-(performance.now()-holding)
      if(kept.size===items.length||wait<=0||!n.lag.has(n)&&n.rev){ clearTimeout(timer); timer=undefined; show(); wake() }
      else timer??=setTimeout(()=>{timer=undefined; if(!closed&&kept.size) offer()},wait) }
    function show(){ holding=0; publish(n,items.flatMap(k=>kept.get(key(k))??[])); n.lag=new Set(from); n.done=kept.size===items.length }
    n.close=()=>pool.forEach(w=>w.r.close()); n.retry=()=>{seen=undefined;n.error=undefined;wake()}
    n.run=()=>{ const lag=n.lag; if(!admit(n)) return
      const wanted=n.lag; n.lag=lag; const now=inputs.map(c=>c.rev); if(seen&&now.every((x,k)=>x===seen![k])) return
      const redo=!seen||now.some((x,k)=>k>0&&x!==seen![k]); seen=now; from=wanted; n.runs++; n.error=undefined; items=inputs[0]!.raw; args=inputs.slice(1).map(c=>c.raw)
      if(redo){ holding||=performance.now(); epoch++; kept=new Map(); if(n.rev) n.lag=new Set([...lag,n]); n.done=false; if(!items.length) show() }
      else { const live=new Set(items.map(key)); for(const id of kept.keys()) if(!live.has(id)) kept.delete(id); show() }
      pump() }
    refresh(); wake(); return n as any }
  /** One thing that changes over time. It can step, take commands, be held and be undone, always in order.
   * When an input changes, carry says what survives. Without it, or if it fails, start begins again.
   * A failure anywhere keeps the last good state and says why. */
  function state<S,const I extends readonly Cell<any>[],C extends Record<string,(s:any,...a:any[])=>any>={}>(label:string,inputs:I,o:{
      start:(...a:Values<I>)=>S, carry?:(old:NoInfer<S>,...a:Values<I>)=>NoInfer<S>, step?:(s:NoInfer<S>,dt:number,...a:Values<I>)=>NoInfer<S>, fling?:(track:Track<NoInfer<S>>,...a:Values<I>)=>NoInfer<S>, commands?:C, undo?:number, remember?:(before:NoInfer<S>,after:NoInfer<S>)=>boolean }):State<S,C> {
    const n=make(label,inputs as any) as any; let seen:number[]|undefined, before:S|undefined; const heard:((s:S,fresh:boolean)=>void)[]=[], limit=o.undo??0; let past:S[]=[], future:S[]=[]
    Object.assign(n,{held:false,playing:true,stopped:false,refused:''}) // stopped by a failure, until something changes the state
    const args=():any=>n.inputs.map((c:Node)=>c.raw), start=o.start as (...a:any[])=>S
    const fresh=()=>{ if(o.carry&&n.rev) try{ return o.carry(n.raw,...args()) }catch(e){ if(!(e instanceof RangeError)) throw e } return start(...args()) }
    const above=(m:Node,out=new Set<Node>())=>{for(const i of m.inputs)if(!out.has(i)){out.add(i);above(i,out)}return out}
    // Bring earlier steps up to date first, so nothing acts on an outdated start.
    const ready=()=>{ const a=above(n); for(const m of nodes) if(a.has(m)||m===n) m.run?.(); return n.rev>0&&!n.behind&&!n.blocked&&n.error===undefined&&!n.lag.size }
    const set=(v:S,fresh=false)=>{ n.stopped=false; if(publish(n,v)||fresh){ heard.forEach(f=>f(n.raw,fresh)); wake() } }
    const keep=(old:S,now:S)=>{ if(limit&&!Object.is(old,now)&&(o.remember?.(old,now)??true)){ past.push(old); if(past.length>limit) past.shift(); future=[] } }
    const attempt=(f:()=>S,then:(v:S)=>void)=>{ try{ const v=f(); n.refused=''; then(v); return true }catch(e:any){ if(e instanceof TypeError||e instanceof ReferenceError||!(e instanceof Error)) throw e; n.refused=e.message; wake(); return false } }
    n.run=()=>{ if(!admit(n)) return; const now=n.inputs.map((c:Node)=>c.rev); if(seen&&now.every((x:number,k:number)=>x===seen![k])) return
      seen=now; n.runs++; try{ running=n; let v; try{v=fresh()}finally{running=undefined} n.error=undefined; n.refused=''; n.stopped=false; past=[];future=[]; publish(n,v); heard.forEach(f=>f(n.raw,true)) }catch(e){n.error=e} }
    n.do=Object.fromEntries(Object.entries(o.commands??{}).map(([c,f])=>[c,(...a:any[])=>ready()&&attempt(()=>f(n.raw,...a),v=>{const old=n.raw;set(v);keep(old,v)})]))
    n.put=(v:S,fresh=false)=>{ if(ready()){ const old=n.raw; set(v,fresh); if(!n.held) keep(old,v) } }
    n.advance=(dt:number)=>{ if(dt>0&&o.step&&n.playing&&!n.stopped&&!n.held&&ready()&&!attempt(()=>o.step!(n.raw,dt,...args()),v=>set(v))) n.stopped=true }
    // A whole gesture is one change.
    n.hold=(f:(s:S)=>S,first:boolean)=>{ if(!ready()) return false; if(first){before=n.raw;n.held=true} return attempt(()=>f(n.raw),v=>set(v,first)) }
    n.release=(track:Track<S>)=>{ n.held=false; const old=before; before=undefined; if(!ready()) return; if(o.fling&&track.length>1){ attempt(()=>o.fling!(track,...args()),v=>set(v,true)) } if(old!==undefined) keep(old,n.raw) }
    n.undo=()=>{ if(!ready()||!past.length) return false; future.push(n.raw); n.refused=''; set(past.pop()!,true); return true }
    n.redo=()=>{ if(!ready()||!future.length) return false; past.push(n.raw); set(future.pop()!,true); return true }
    n.restart=()=>{ if(ready()) attempt(()=>start(...args()),v=>{const old=n.raw;set(v,true);keep(old,v)}) }
    n.onChange=(f:any)=>{ heard.push(f); if(n.rev) f(n.raw,true) }
    Object.defineProperty(n,'canUndo',{get:()=>past.length>0}); refresh(); wake(); return n }
  function refresh(){ for(const n of nodes) n.run?.() }
  return {input,step,state,each,task,eachTask,refresh,nodes:nodes as readonly Node[],close(){closed=true;for(const n of nodes)n.close?.()}}
}
