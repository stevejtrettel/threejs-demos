// The page: title, inputs, steps, readouts, plane figures, clock. No Three.js.
import './page.css'
import { sketch, type Cell, type State } from '../core/steps.ts'
import { recent } from '../core/near.ts'
import { expression } from '../core/expression.ts'
import { link, type Tasks } from '../core/tasks.ts'
/** Tasks living in a worker module. Pass its type for checked names and answers. */
export const background=<T extends Tasks>(create:()=>Worker)=>({open:()=>link(create())}) as {open:()=>ReturnType<typeof link>,types?:T}
import { svgPath, type PathSamples } from 'kit/paths'
type Pair=readonly [number,number]
type Vals<I extends readonly Cell<any>[]>={[K in keyof I]:I[K] extends Cell<infer T>?T:never}
export type Page=ReturnType<typeof page>
export function page(o:{title:string,about?:string}) {
  const root=document.createElement('main'); document.title=o.title.replace(/<[^>]*>/g,'')
  root.innerHTML=`<header><h1>${o.title}</h1><p>${o.about??''}</p></header><section class="figures"></section><footer class="controls"></footer><div class="alert" role="status" hidden></div><div class="notice" role="status" hidden></div>`
  document.body.append(root)
  const figures=root.querySelector<HTMLElement>('.figures')!, bar=root.querySelector<HTMLElement>('.controls')!, alert=root.querySelector<HTMLElement>('.alert')!
  const cleanup:(()=>void)[]=[], after:(()=>void)[]=[], ticks:((dt:number)=>void)[]=[]
  let frame=0,last=0,dead=false,playing=true
  const k=sketch(f=>{pending=f;invalidate()}); let pending:(()=>void)|undefined
  function invalidate(){ if(!frame&&!dead) frame=requestAnimationFrame(loop) }
  function loop(now:number){ frame=0; const dt=last?Math.min(.05,(now-last)/1000):0; last=now
    if(playing) for(const t of ticks) t(dt)
    const p=pending; pending=undefined; p?.()
    const bad=k.nodes.find(n=>n.error!==undefined)
    alert.hidden=!bad; root.classList.toggle('stale',!!bad)
    if(bad) alert.textContent=`${bad.label}: ${(bad.error as Error).message}`
    const no=k.nodes.find(n=>(n as any).refused) as any, notice=root.querySelector<HTMLElement>('.notice')!; notice.hidden=!no; if(no) notice.textContent=no.refused
    const waiting=k.nodes.filter(n=>n.lag.size||n.behind).length>0; root.classList.toggle('waiting',waiting)
    for(const f of after) f()
    if(ticks.length&&playing) invalidate(); else last=0 }
  // What a saved view needs: inputs, typed formulas, histories, cameras.
  const saved=new Map<string,{get():unknown,set(v:any):void}>()
  const keep=(label:string,x:{get():unknown,set(v:any):void})=>{let n=label,i=2;while(saved.has(n))n=label+' '+i++;saved.set(n,x)}
  const input=<T,>(label:string,v:T)=>{const c=k.input(label,v);keep(label,{get:()=>c.value,set:x=>c.set(x)});return c}
  /** save and load turn the state into plain data and back. Without them it must already be plain. */
  const state=<S,const I extends readonly Cell<any>[],C extends Record<string,(s:any,...a:any[])=>any>={}>(label:string,inputs:I,o:Parameters<typeof k.state<S,I,C>>[2]&{save?:(s:NoInfer<S>)=>unknown,load?:(d:any)=>NoInfer<S>})=>{ const m=k.state<S,I,C>(label,inputs,o)
    if(o.step){ticks.push(dt=>m.advance(dt));invalidate()} keep(label,{get:()=>o.save?o.save(m.value):m.value,set:d=>m.put(o.load?o.load(d):d,true)}); return m }
  function field(label:string){ const l=document.createElement('label'); l.innerHTML=`<span>${label}</span>`; bar.append(l); return l }
  return {root,figures,step:k.step,state,keep,each:k.each,task:k.task,eachTask:k.eachTask,input,nodes:k.nodes,invalidate,onFrame:(f:()=>void)=>after.push(f),onDispose:(f:()=>void)=>cleanup.push(f),
    tick(f:(dt:number)=>void){ticks.push(f);invalidate()},
    slider(label:string,{min,max,value,step=(max-min)/200,format=(v:number)=>v.toFixed(3)}:{min:number,max:number,value:number,step?:number,format?:(v:number)=>string}){
      const c=input(label,value), l=field(label), i=document.createElement('input'), out=document.createElement('output')
      Object.assign(i,{type:'range',min,max,step}); i.valueAsNumber=value; out.value=format(value); l.append(i,out)
      i.oninput=()=>c.set(i.valueAsNumber); c.onSet(v=>{i.valueAsNumber=v;out.value=format(v)}); return c },
    choice<T extends string|number>(label:string,options:readonly T[],value:T=options[0]!){
      const c=input<T>(label,value), l=field(label), s=document.createElement('select')
      options.forEach(v=>s.add(new Option(String(v),String(v),false,v===value))); s.onchange=()=>c.set(options[s.selectedIndex]!); c.onSet(v=>{s.selectedIndex=options.indexOf(v)}); l.append(s); return c },
    /** A typed formula. While it cannot be read, the last good one stays. */
    formula(label:string,text:string,names:readonly string[]){
      const c=k.input(label,expression(text,names)), l=field(label), i=document.createElement('input'); i.type='text'; i.value=text; i.spellcheck=false; l.append(i); let good=text; keep(label,{get:()=>good,set:t=>{c.set(expression(t,names));i.value=good=t}})
      i.oninput=()=>{try{c.set(expression(i.value,names));good=i.value;i.setCustomValidity('');i.title=''}catch(e){i.setCustomValidity((e as Error).message);i.title=(e as Error).message}}; return c },
    readout<const I extends readonly Cell<any>[]>(label:string,inputs:I,f:(...a:Vals<I>)=>string|number){
      const l=field(label), out=document.createElement('strong'); l.append(out); k.step('readout '+label,inputs,(...a)=>{out.textContent=String(f(...a as Vals<I>))}) },
    /** A chart rectangle. draw returns named strokes in chart coordinates. */
    plane(U:Pair,V:Pair,caption='',o:{aspect?:number}={}){
      const fig=document.createElement('figure'); fig.className='plane'
      const w=400,h=o.aspect?w/o.aspect:w*(V[1]-V[0])/(U[1]-U[0]); const at=([u,v]:Pair)=>[w*(u-U[0])/(U[1]-U[0]),h*(V[1]-v)/(V[1]-V[0])] as const
      const [ox,oy]=at([Math.max(U[0],Math.min(U[1],0)),Math.max(V[0],Math.min(V[1],0))])
      fig.innerHTML=`<svg viewBox="-6 -6 ${w+12} ${h+12}"><path class="axes" d="M0 ${oy}H${w}M${ox} 0V${h}"/></svg><figcaption>${caption}</figcaption>`
      figures.append(fig); const svg=fig.querySelector('svg')!, NS='http://www.w3.org/2000/svg'
      const layer=()=>svg.appendChild(document.createElementNS(NS,'g'))
      return {draw<const I extends readonly Cell<any>[]>(inputs:I,f:(...a:Vals<I>)=>Record<string,PathSamples<Pair>|readonly PathSamples<Pair>[]>){
        const g=layer(); k.step('chart '+caption,inputs,(...a)=>{ g.innerHTML=Object.entries(f(...a as Vals<I>)).map(([name,ps])=>
          `<path class="${name}" d="${([] as PathSamples<Pair>[]).concat(ps as any).map(p=>svgPath(p,at)).join('')}"/>`).join('') }) },
        /** Colour every pixel by a function. */
        shade<const I extends readonly Cell<any>[]>(inputs:I,f:(...a:Vals<I>)=>(u:number,v:number)=>readonly [number,number,number],n=400){
          const e=layer().appendChild(document.createElementNS(NS,'image')); for(const [a,b] of [['width',w],['height',h],['preserveAspectRatio','none']]) e.setAttribute(a as string,String(b))
          const c=document.createElement('canvas'), m=Math.round(n*h/w); c.width=n;c.height=m; const g=c.getContext('2d')!, d=g.createImageData(n,m)
          k.step('chart shade',inputs,(...a)=>{const color=f(...a as Vals<I>);for(let j=0;j<m;j++)for(let i=0;i<n;i++){const [r,s,t]=color(U[0]+(i+.5)/n*(U[1]-U[0]),V[1]-(j+.5)/m*(V[1]-V[0])),q=4*(j*n+i);d.data[q]=r;d.data[q+1]=s;d.data[q+2]=t;d.data[q+3]=255} g.putImageData(d,0,0);e.setAttribute('href',c.toDataURL())}) },
        /** Filled polygons, grouped by colour. */
        shapes<const I extends readonly Cell<any>[]>(inputs:I,f:(...a:Vals<I>)=>readonly {points:readonly Pair[],fill:string}[],o:{edge?:string,width?:number}={}){
          const g=layer(); k.step('chart shapes',inputs,(...a)=>{const by=new Map<string,string[]>();for(const {points,fill} of f(...a as Vals<I>)){let l=by.get(fill);if(!l)by.set(fill,l=[]);l.push('M'+points.map(p=>{const [x,y]=at(p);return x.toFixed(2)+' '+y.toFixed(2)}).join('L')+'Z')}
            g.innerHTML=[...by].map(([c,d])=>`<path d="${d.join('')}" style="fill:${c};stroke:${o.edge??'none'};stroke-width:${o.width??.6}"/>`).join('')}) },
        show<const I extends readonly Cell<any>[]>(inputs:I,f:(...a:Vals<I>)=>string){ const g=layer(); k.step('show in chart',inputs,(...a)=>{g.innerHTML=f(...a as Vals<I>)}) }, at,
        /** press says what was taken hold of, or null for nothing. move turns the pointer into the next state. */
        grab<S,const I extends readonly Cell<any>[],G=true>(m:State<S,any>,inputs:I,o:{press?:(at:Pair,s:S,...a:Vals<I>)=>G|null,move:(at:Pair,s:S,grip:G,from:Pair|undefined,...a:Vals<I>)=>NoInfer<S>}){ let track:{time:number,state:S}[]=[], grip:G|null=null, from:Pair|undefined; svg.style.touchAction='none'
          const where=(e:PointerEvent):Pair=>{const z=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM()!.inverse()),c=(x:number,[a,b]:Pair)=>Math.max(a,Math.min(b,x));return [c(U[0]+z.x/w*(U[1]-U[0]),U),c(V[1]-z.y/h*(V[1]-V[0]),V)]}, vals=()=>inputs.map(c=>c.value) as any
          const go=(e:PointerEvent,first:boolean)=>{ const at=where(e); m.hold(s=>o.move(at,s,grip!,from,...vals()),first); from=at; track=[...track,{time:e.timeStamp/1000,state:m.value}].slice(-20) }
          svg.addEventListener('pointerdown',e=>{ if(grip!==null) return; grip=o.press?o.press(where(e),m.value,...vals()):true as G; if(grip===null) return; e.stopImmediatePropagation(); track=[];from=undefined; go(e,true); svg.setPointerCapture(e.pointerId) })
          svg.addEventListener('pointermove',e=>{ if(grip!==null) for(const z of e.getCoalescedEvents?.().length?e.getCoalescedEvents():[e]) go(z,false); else if(!e.buttons){const g=o.press?o.press(where(e),m.value,...vals()):true;if(g!==null)svg.style.cursor='grab';else if(svg.dataset.last!==String(e.timeStamp))svg.style.cursor='';svg.dataset.last=g!==null?String(e.timeStamp):''} })
          svg.addEventListener('lostpointercapture',e=>{ if(grip!==null){grip=null;m.release(recent(track,e.timeStamp/1000))} }) },
        /** One stroke set in one colour. */
        curve<const I extends readonly Cell<any>[]>(inputs:I,f:(...a:Vals<I>)=>PathSamples<Pair>|readonly PathSamples<Pair>[],o:{color?:string,width?:number}={}){
          const e=layer().appendChild(document.createElementNS(NS,'path')); e.style.cssText=`stroke:${o.color??'var(--ink)'};stroke-width:${o.width??2.5}`
          k.step('chart curve',inputs,(...a)=>{e.setAttribute('d',([] as PathSamples<Pair>[]).concat(f(...a as Vals<I>) as any).map(p=>svgPath(p,at)).join(''))}) },
        /** A marker. null hides it. drag receives chart coordinates. */
        point<const I extends readonly Cell<any>[]>(inputs:I,f:(...a:Vals<I>)=>Pair|null,o:{color?:string,size?:number,drag?:(q:Pair)=>void,grab?:()=>void,drop?:()=>void}={}){
          const e=layer().appendChild(document.createElementNS(NS,'circle')); e.setAttribute('r',String(o.size??6)); e.style.cssText=`fill:${o.color??'var(--ink)'};stroke:#fff;stroke-width:2;${o.drag?'cursor:grab;touch-action:none':'pointer-events:none'}`
          k.step('chart point',inputs,(...a)=>{const q=f(...a as Vals<I>);e.style.display=q?'':'none';if(q){const [x,y]=at(q);e.setAttribute('cx',String(x));e.setAttribute('cy',String(y))}})
          if(o.drag){e.onpointerdown=v=>{e.setPointerCapture(v.pointerId);o.grab?.()};e.onlostpointercapture=()=>o.drop?.();e.onpointermove=v=>{if(!e.hasPointerCapture(v.pointerId))return;for(const z of v.getCoalescedEvents?.().length?v.getCoalescedEvents():[v]){const q=new DOMPoint(z.clientX,z.clientY).matrixTransform(svg.getScreenCTM()!.inverse()),c=(x:number,[a,b]:Pair)=>Math.max(a,Math.min(b,x));o.drag!([c(U[0]+q.x/w*(U[1]-U[0]),U),c(V[1]-q.y/h*(V[1]-V[0]),V)])}}} } } },
    /** Everything needed to reopen this view, as plain data. */
    save(){return JSON.stringify({version:1,title:document.title,state:Object.fromEntries([...saved].map(([n,x])=>[n,x.get()]))})},
    restore(text:string){const d=JSON.parse(text);if(d.version!==1||d.title!==document.title)throw new Error('Saved from another demo');for(const n of Object.keys(d.state))if(!saved.has(n))throw new Error('Unknown saved item: '+n);for(const [n,x] of saved)if(n in d.state)x.set(d.state[n])},
    flush(){cancelAnimationFrame(frame);loop(performance.now())},
    button(label:string,f:()=>void){const b=document.createElement('button');b.textContent=label;b.onclick=f;bar.append(b);return b},
    canvas(caption=''){const fig=document.createElement('figure');fig.className='space';fig.innerHTML=`<canvas></canvas><figcaption>${caption}</figcaption>`;figures.append(fig);return fig.querySelector('canvas')!},
    dispose(){dead=true;k.close();cancelAnimationFrame(frame);cleanup.splice(0).forEach(f=>f());root.remove()},
  }
}
