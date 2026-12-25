// Background work. A task is a function or generator living in a worker module.
// Each yield replaces the previous answer. New inputs take over at the next yield.
export type Tasks=Record<string,(...a:any[])=>any>
export interface Link { post(m:any):void; close():void; onmessage?:(m:any)=>void; onerror?:(e:unknown)=>void }
/** Worker side. Yields are snapshots, so unsent ones may be skipped. */
export function host(tasks:Tasks,send:(m:any)=>void,pause:()=>Promise<void>,every=50) {
  let current=0, wake:(()=>void)|undefined
  async function run({id,name,args,pull}:any){
    current=id
    try{
      const r=tasks[name]!(...args)
      if(!r||typeof r.next!=='function'){ send({id,value:await r,done:true}); return }
      let last=-Infinity, unsent:any, first=true
      for(;;){ const {value,done}=r.next(); if(value!==undefined) unsent=value
        const now=performance.now()
        if(done||pull||first||now-last>every){ if(unsent!==undefined||done){send(unsent===undefined?{id,done:true}:{id,value:unsent,done:!!done}); first=false; last=now; unsent=undefined} if(done) return
          if(pull) await new Promise<void>(f=>{wake=f}) }
        await pause(); if(current!==id) return }
    }catch(e){ if(current===id) send({id,error:e instanceof Error?e.message:String(e)}) }
  }
  return (m:any)=>{ if(m.next){ if(m.id===current){const f=wake;wake=undefined;f?.()} } else { const f=wake; wake=undefined; current=m.id??0; f?.(); if(m.name) void run(m) } }
}
export function serve<T extends Tasks>(tasks:T){ const ch=new MessageChannel(), waits:(()=>void)[]=[]; ch.port1.onmessage=()=>waits.shift()?.()
  const s=self as any, handle=host(tasks,m=>s.postMessage(m),()=>new Promise(f=>{waits.push(f);ch.port2.postMessage(0)})); s.onmessage=(e:MessageEvent)=>handle(e.data); return tasks }
export const link=(w:Worker):Link=>{ const l:Link={post:m=>w.postMessage(m),close:()=>w.terminate()}; w.onmessage=e=>l.onmessage?.(e.data); w.onerror=e=>{e.preventDefault?.();l.onerror?.(new Error(e.message||'Worker failed'))}; w.onmessageerror=()=>l.onerror?.(new Error('Unreadable worker message')); return l }

/** Main side. One job at a time. A superseded job still delivers its first answer. */
export function runner(open:()=>Link,name:string,pull:boolean,out:(gen:number,m:{value?:any,done:boolean})=>void,fail:(gen:number,e:unknown)=>void) {
  let l:Link|undefined, serial=0, want:{gen:number,args:any[]}|undefined, more=!pull
  let job:{id:number,gen:number,yielded:boolean,paused:boolean}|undefined
  const stats={started:0,opened:0}
  function broke(e:unknown){ const j=job; l?.close(); l=undefined; job=undefined; if(!j) return; if(want&&want.gen!==j.gen) launch(); else fail(j.gen,e) }
  function launch(){ if(!want) return
    if(!l){ l=open(); stats.opened++; const mine=l; l.onerror=e=>{if(l===mine)broke(e)}; l.onmessage=m=>{ if(l!==mine||!job||m.id!==job.id) return
      const j=job
      if('error' in m){ job=undefined; if(want&&want.gen!==j.gen) launch(); else fail(j.gen,new Error(m.error)); return }
      j.yielded=true; if(m.done) job=undefined; else j.paused=pull
      out(j.gen,m)
      if(want&&want.gen!==j.gen){ launch() } else if(j.paused&&more&&job===j){ j.paused=false; l!.post({id:j.id,next:true}) } } }
    job={id:++serial,gen:want.gen,yielded:false,paused:false}; stats.started++
    try{ l.post({id:job.id,name,args:want.args,pull}) }catch(e){ broke(e) } }
  return {stats,start(gen:number,args:any[]){ want={gen,args}; if(!job||job.yielded) launch() },
    cancel(){ want=undefined; job=undefined; l?.post({id:0}) },
    more(v:boolean){ more=v; if(v&&job?.paused&&want?.gen===job.gen){job.paused=false;l?.post({id:job.id,next:true})} },
    close(){ want=job=undefined; l?.close(); l=undefined } }
}
