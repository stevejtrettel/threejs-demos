// B. One function re-run on every edit. keep(f, ...args) reuses the previous
// answer while f's arguments are unchanged. Slots are keyed by f, then by order.
export function rerun(body:(keep:Keep)=>void) {
  type Slot={args:unknown[],value:any,drop?:(v:any)=>void}
  let old=new Map<Function,Slot[]>()
  const counts=new Map<string,number>()
  function run() {
    const next=new Map<Function,Slot[]>()
    const keep:Keep=(f,...args)=>{
      const mine=next.get(f)??[]; next.set(f,mine)
      const prev=old.get(f)?.[mine.length]
      if(prev&&prev.args.length===args.length&&prev.args.every((a,i)=>Object.is(a,args[i]))){ mine.push(prev); return prev.value }
      counts.set(f.name||'(inline)',(counts.get(f.name||'(inline)')??0)+1)
      const value=f(...args); mine.push({args,value}); return value
    }
    body(keep); old=next
  }
  return {run,counts}
}
export type Keep=<A extends unknown[],T>(f:(...a:A)=>T,...args:A)=>T
