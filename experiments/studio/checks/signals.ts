// C. Automatic dependency tracking. Reads subscribe. Work happens on read.
let reader:Memo|undefined
interface Source{rev:number;settle():void}
class Memo implements Source{rev=0;value:any;deps=new Map<Source,number>();runs=0;first=true;f:()=>any
  constructor(f:()=>any){this.f=f}
  settle(){ if(!this.first){let same=true; for(const [d,r] of this.deps){d.settle(); if(d.rev!==r){same=false;break}} if(same)return}
    this.first=false; this.deps=new Map(); const outer=reader; reader=this; this.runs++
    try{const v=this.f(); if(!Object.is(v,this.value)||!this.rev){this.value=v;this.rev++}}finally{reader=outer}}
}
export function signal<T>(v:T){const s:Source={rev:1,settle(){}};
  const get=()=>{reader?.deps.set(s,s.rev);return v}
  return Object.assign(get,{set(x:T){if(!Object.is(x,v)){v=x;s.rev++}}})}
export function computed<T>(f:()=>T){const m=new Memo(f);
  const get=()=>{m.settle();reader?.deps.set(m,m.rev);return m.value as T}
  return Object.assign(get,{get runs(){return m.runs}})}
