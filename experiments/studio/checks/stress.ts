import { sketch } from '../core/steps.ts'
import { rerun, type Keep } from './keep.ts'
import { signal, computed } from './signals.ts'
const say=(t:string,...x:any[])=>console.log(t.padEnd(44),...x)

// 1 Diamond, two roots changed at once: B=2A, C=A+D, E=B+C.
{ const k=sketch(()=>{}),a=k.input('A',1),d=k.input('D',3); let n=0
  const b=k.step('B',[a],a=>2*a),c=k.step('C',[a,d],(a,d)=>a+d),e=k.step('E',[b,c],(b,c)=>{n++;return b+c})
  k.refresh(); n=0; a.set(2);d.set(5);k.refresh(); say('diamond A steps',e.value,'evals',n) }
{ const v={A:1,D:3}; let n=0,e=0; const B=(a:number)=>2*a,C=(a:number,d:number)=>a+d,E=(b:number,c:number)=>{n++;return b+c}
  const r=rerun(k=>{e=k(E,k(B,v.A),k(C,v.A,v.D))});r.run();n=0;v.A=2;v.D=5;r.run();say('diamond B keep',e,'evals',n)}
{ let n=0;const a=signal(1),d=signal(3),b=computed(()=>2*a()),c=computed(()=>a()+d()),e=computed(()=>{n++;return b()+c()});e();n=0;a.set(2);d.set(5);say('diamond C signals',e(),'evals',n)}

// 2 A family whose size is an input: N independent solves, then N+1.
{ let n=0; const solve=(i:number)=>{n++;return i*i}
  const k=sketch(()=>{}),N=k.input('N',20); const fam=k.step('family',[N],N=>Array.from({length:N},(_,i)=>solve(i)))
  k.refresh();n=0;N.set(21);k.refresh();say('family 20→21, A solves',n,fam.value.length)
  const v={N:20};const r=rerun(keep=>{for(let i=0;i<v.N;i++)keep(solve,i)});r.run();n=0;v.N=21;r.run();say('family 20→21, B solves',n)
  const M=signal(20),f=computed(()=>Array.from({length:M()},(_,i)=>solve(i)));f();n=0;M.set(21);f();say('family 20→21, C solves',n)}
// 2b remove from the front: order-keyed slots shift
{ let n=0; const solve=(i:number)=>{n++;return i}; const v={from:0}
  const r=rerun(keep=>{for(let i=v.from;i<20;i++)keep(solve,i)});r.run();n=0;v.from=1;r.run();say('drop first of 20, B re-solves (want 0)',n)}

// 3 Forgotten dependency: closure over a value not declared.
{ const k=sketch(()=>{}),a=k.input('a',1),b=k.input('b',1); const s=k.step('sum',[a],x=>x+b.value)
  k.refresh();b.set(10);k.refresh();say('forgotten input, A',String((s as any).error?.message))
  const v={a:1,b:1};let out=0; const r=rerun(keep=>{const inline=(x:number)=>x+v.b;out=keep(inline,v.a)});r.run();v.b=10;r.run();say('forgotten input, B inline arrow',out)
  const named=(x:number)=>x+v.b; const r2=rerun(keep=>{out=keep(named,v.a)});v.b=1;r2.run();v.b=10;r2.run();say('forgotten input, B named function',out)
  const p=signal(1),q=signal(1),t=computed(()=>p()+q());t();q.set(10);say('forgotten input, C',t())}
// 3b inline arrows defeat reuse in B
{ let n=0;const v={a:1,other:0};const r=rerun(keep=>{keep((x:number)=>{n++;return x},v.a)});r.run();n=0;v.other=1;r.run();say('unrelated edit, B inline arrow evals (want 0)',n)}
// 3c fresh array argument defeats reuse
{ let n=0;const f=(p:number[])=>{n++;return p[0]};const v={x:1,y:2,o:0};const r=rerun(k=>{k(f,[v.x,v.y])});r.run();n=0;v.o=1;r.run();say('unrelated edit, B tuple argument evals (want 0)',n)}

// 4 A step that fails then recovers.
{ const k=sketch(()=>{}),R=k.input('R',1); let drawn=0
  const c=k.step('cut',[R],R=>{if(R===0)throw new RangeError('lost triangle');return {R}}),d=k.step('draw',[c],()=>{drawn++;return {}})
  k.refresh();R.set(0);k.refresh();const during=[String(c.error),(d as any).blocked];R.set(1);k.refresh();say('failure A',...during,'recovered',c.error===undefined,(d as any).blocked===false,'draws',drawn)}
{ const v={R:1};let after=0;const cut=(R:number)=>{if(!R)throw new RangeError('lost triangle');return R}
  const r=rerun(k=>{k(cut,v.R);after++});r.run();v.R=0;let threw=false;try{r.run()}catch{threw=true};say('failure B: whole rerun aborts, unrelated later code too',threw,after)}

// 5 History: lift of sqrt around zero. A replaceable input may skip; a path may not.
{ const lift=(z:[number,number],t:number)=>{const c=Math.cos(t/2),s=Math.sin(t/2);const same=c*z[0]+s*z[1]>=0;return (same?[c,s]:[-c,-s]) as [number,number]}
  const run=(ts:number[])=>ts.reduce(lift,[1,0] as [number,number])
  const fine=Array.from({length:65},(_,i)=>2*Math.PI*i/64)
  say('sqrt after loop, every edit kept',run(fine).map(x=>+x.toFixed(3)))
  say('sqrt after loop, coalesced to last edit',run([0,2*Math.PI-1e-9]).map(x=>+x.toFixed(3)),run([0]).map(x=>+x.toFixed(3)))}
void 0 as unknown as Keep
