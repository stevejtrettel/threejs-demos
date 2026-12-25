import { sketch } from '../core/steps.ts'
import { commands, load, rebuild, type Lab } from '../core/mesh-edits.ts'
import { move, permutation, start, type C } from '../core/roots.ts'
const same=(a:Lab,b:Lab)=>a.x.length===b.x.length&&a.x.every((v,i)=>v===b.x[i])&&a.faces.every((v,i)=>v===b.faces[i])&&a.m.tail[a.h]===b.m.tail[b.h]&&a.m.head(a.h)===b.m.head(b.h)
let seed=11; const rnd=()=>{seed=(seed*1664525+1013904223)%4294967296;return seed/4294967296}
{ const k=sketch(()=>{}),shape=k.input('shape',0),lab=k.state('mesh',[shape],{start:load,commands,undo:2000}); let ok=0,no=0,bad=0; const states=[lab.value]
  for(let i=0;i<400;i++){ const s=lab.value,h=Math.floor(rnd()*s.m.H); lab.do.select(s.m.tail[h]!,s.m.head(h)); if(lab.value!==s)states.push(lab.value)
    const before=lab.value,copy={...before,x:before.x.slice(),faces:before.faces.slice()}, op=(['flip','split','collapse'] as const)[Math.floor(rnd()*3)]!
    if(lab.do[op]()) {ok++;states.push(lab.value)} else {no++; if(lab.value!==before)bad++} if(!same(copy,before))bad++ }
  const end=lab.value; let undone=0; while(lab.undo()){undone++; if(lab.value!==states[states.length-1-undone])bad++}
  const home=same(lab.value,load(0)); while(lab.redo()); const redone=lab.value===end
  const plain=JSON.parse(JSON.stringify({x:[...end.x],faces:[...end.faces],h:[end.m.tail[end.h],end.m.head(end.h)]})); lab.put(rebuild(plain));
  const replayed=same(lab.value,end); console.log('mesh edits accepted',ok,'refused',no,'corrupted',bad,'| undone',undone,'back to start',home,'redo',redone,'saved and reloaded',replayed)
  shape.set(3); lab.do.split(); console.log('edit right after changing shape uses the new shape',same(lab.value,commands.split(load(3)))) }
{ // A full loop around w=2, delivered as 60 pointer events between two frames
  const loop=(c:number,n:number):C[]=>Array.from({length:n+1},(_,i)=>{const a=Math.PI-2*Math.PI*i/n;const s=c>0?1:-1;return i===0||i===n?[0,0]:[c+s*2*Math.cos(a),2*Math.sin(a)]})
  const k=sketch(()=>{}),r=k.state('roots',[],{start,commands:{move}}); const t=performance.now(); for(const w of loop(2,60)) r.do.move(w); const ms=(performance.now()-t)/60
  const right=permutation(r.value).join(''); for(const w of loop(-2,60)) r.do.move(w); const both=permutation(r.value).join('')
  r.restart(); for(const w of loop(-2,60))r.do.move(w); for(const w of loop(2,60))r.do.move(w); const other=permutation(r.value).join('')
  r.restart(); r.do.move(loop(2,60).at(-1)!); console.log('loop at +2:',right,'then −2:',both,'| other order:',other,'| if only the last event were kept:',permutation(r.value).join(''),'| ms per event',ms.toFixed(1))
  const w0=r.value; const ok=r.do.move([4,0]); console.log('straight through the branch value: accepted',ok,'state kept',r.value===w0,'reason:',r.refused) }
