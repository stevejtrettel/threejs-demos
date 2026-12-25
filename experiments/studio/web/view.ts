// One Three.js view on a page. Renderer, scene, camera and lights are exposed.
import * as T from 'three-study/webgpu'
import { OrbitControls } from 'three-study/addons/controls/OrbitControls.js'
import { HDRLoader } from 'three-study/addons/loaders/HDRLoader.js'
import hdr from '../../../assets/hdri/studio.hdr?url'
import { recent } from '../core/near.ts'
import type { Cell, State } from '../core/steps.ts'
import type { Page } from './page.ts'
type Vals<I extends readonly Cell<any>[]>={[K in keyof I]:I[K] extends Cell<infer T>?T:never}
import { isMark, type Mark } from './marks.ts'
type Drawable=T.Object3D&{dispose?():void}
export async function view3d(p:Page,o:{up?:'y'|'z',from?:readonly [number,number,number],radius?:number,center?:readonly [number,number,number],caption?:string,floor?:number}={}){
  const fig=document.createElement('figure'); fig.className='space'; fig.innerHTML=`<canvas aria-label="${o.caption??'Drag to orbit'}"></canvas><figcaption>${o.caption??''}</figcaption>`; p.figures.append(fig)
  const canvas=fig.querySelector('canvas')!, renderer=new T.WebGPURenderer({canvas,antialias:true,alpha:true})
  renderer.toneMapping=T.ACESFilmicToneMapping; renderer.toneMappingExposure=.82; renderer.shadowMap.enabled=true; renderer.setClearColor(0,0)
  const mid=new T.Vector3(...o.center??[0,0,0]), scene=new T.Scene(), z=o.up==='z', r=o.radius??1.5
  const camera=new T.PerspectiveCamera(26,1,.05,200); camera.up.set(0,z?0:1,z?1:0)
  const [,env]=await Promise.all([renderer.init(),new HDRLoader().loadAsync(hdr)])
  env.mapping=T.EquirectangularReflectionMapping; scene.environment=env; scene.environmentIntensity=.42; if(z) scene.environmentRotation.set(Math.PI/2,0,.4)
  const place=(l:T.Object3D,x:number,y:number,h:number)=>{l.position.set(x,z?y:h,z?h:-y).multiplyScalar(r).add(mid);scene.add(l);if(l instanceof T.DirectionalLight){l.target.position.copy(mid);scene.add(l.target)}}
  const key=new T.DirectionalLight(0xfff1d9,2.6); place(key,-2,-1.4,4); key.castShadow=true; key.shadow.mapSize.setScalar(2048); key.shadow.radius=5; key.shadow.normalBias=.006*r; key.shadow.bias=-.0002
  Object.assign(key.shadow.camera,{left:-1.7*r,right:1.7*r,top:1.7*r,bottom:-1.7*r,near:.5*r,far:9*r})
  const rim=new T.DirectionalLight(0xc5ecff,1.3); place(rim,1,3,1)
  const fill=new T.HemisphereLight(0xe3faff,0xffe4bd,.6); fill.position.set(0,z?0:1,z?1:0); scene.add(fill)
  let floor:T.Mesh|undefined
  if(o.floor!==undefined){ floor=new T.Mesh(new T.PlaneGeometry(12*r,12*r),new T.ShadowNodeMaterial({opacity:.2,color:0x1a2a33})); floor.receiveShadow=true; if(z)floor.position.z=o.floor; else {floor.position.y=o.floor;floor.rotation.x=-Math.PI/2} floor.position.add(new T.Vector3(mid.x,z?mid.y:0,z?0:mid.z)); scene.add(floor)}
  const home=o.from??(z?[2.2,-4,2.3]:[2.2,2.3,4]); camera.position.set(...home as [number,number,number]).setLength(5.6*r).add(mid)
  const controls=new OrbitControls(camera as any,canvas) as any; controls.enablePan=false; controls.target.copy(mid); controls.update(); controls.addEventListener('change',p.invalidate)
  const size=new ResizeObserver(()=>{const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;renderer.setPixelRatio(Math.min(2,devicePixelRatio));renderer.setSize(w,h,false);camera.aspect=w/h;camera.zoom=Math.min(1,w/h);camera.updateProjectionMatrix();p.invalidate()}); size.observe(canvas)
  p.onFrame(()=>renderer.render(scene,camera))
  p.keep('camera',{get:()=>({at:camera.position.toArray(),to:controls.target.toArray()}),set:c=>{camera.position.fromArray(c.at);controls.target.fromArray(c.to);controls.update();camera.position.fromArray(c.at);p.invalidate()}})
  // A press on a grip drags it. Anything else belongs to the camera.
  type Grip={object:T.Object3D,on:(r:T.Ray)=>readonly [number,number,number]|null,move:(p:readonly [number,number,number])=>void,grab?():void,drop?():void}
  const grips:Grip[]=[], clicks:((h:T.Intersection,shift:boolean)=>void)[]=[], caster=new T.Raycaster(); let held:Grip|undefined, down:[number,number]|undefined
  const aim=(e:PointerEvent)=>{const b=canvas.getBoundingClientRect();camera.updateMatrixWorld();caster.setFromCamera(new T.Vector2(2*(e.clientX-b.left)/b.width-1,1-2*(e.clientY-b.top)/b.height),camera);return caster}
  const near=(e:PointerEvent)=>{ const ray=aim(e).ray,c=new T.Vector3(); let best:Grip|undefined,d0=Infinity; for(const g of grips) if(g.object.visible){ g.object.getWorldPosition(c); const reach=Math.max((g.object as any).geometry.parameters.radius*1.6,.012*camera.position.distanceTo(c)*(e.pointerType==='touch'?2.5:1)); const d=ray.distanceToPoint(c); if(d<reach&&c.distanceTo(ray.origin)<d0){best=g;d0=c.distanceTo(ray.origin)} } return best }
  type Hand={take(r:T.Ray,shift:boolean):boolean,go(r:T.Ray,time:number,first:boolean):void,end(time:number):void}; const hands:Hand[]=[]; let hand:Hand|undefined
  const press=(e:PointerEvent)=>{ held=near(e); if(!held){ const ray=aim(e).ray.clone(); hand=hands.find(h=>h.take(ray,e.shiftKey)); if(hand){hand.go(ray,e.timeStamp/1000,true);e.stopImmediatePropagation();canvas.setPointerCapture(e.pointerId);return} } down=[e.clientX,e.clientY]; if(held){ e.stopImmediatePropagation(); canvas.setPointerCapture(e.pointerId); held.grab?.() } }
  const drag=(e:PointerEvent)=>{ if(hand){e.stopImmediatePropagation();for(const z of e.getCoalescedEvents?.().length?e.getCoalescedEvents():[e])hand.go(aim(z).ray.clone(),z.timeStamp/1000,false);return} if(!held){ canvas.style.cursor=!e.buttons&&near(e)?'grab':'';return } e.stopImmediatePropagation(); const q=held.on(aim(e).ray); if(q) held.move(q) }
  const lift=(e:PointerEvent)=>{ if(hand){e.stopImmediatePropagation();const h=hand;hand=undefined;h.end(e.timeStamp/1000);return} const g=held; held=undefined; if(g){e.stopImmediatePropagation();g.drop?.();return} if(e.type==='pointerup'&&down&&Math.hypot(e.clientX-down[0],e.clientY-down[1])<4&&clicks.length){ const h=aim(e).intersectObjects(scene.children,true).find(h=>h.object!==floor); if(h) clicks.forEach(f=>f(h,e.shiftKey)) } }
  // Capture on the figure, ahead of the camera controls on the canvas.
  fig.addEventListener('pointerdown',press,true);fig.addEventListener('pointermove',drag,true);fig.addEventListener('pointerup',lift,true);fig.addEventListener('pointercancel',lift,true)
  p.onDispose(()=>{size.disconnect();controls.dispose();env.dispose();floor?.geometry.dispose();(floor?.material as T.Material)?.dispose();key.shadow.dispose();renderer.dispose()})
  /** A PNG at any size, framed as on screen. */
  async function still(width:number,height:number){ const ratio=renderer.getPixelRatio(),w=canvas.clientWidth,h=canvas.clientHeight,zoom=camera.zoom
    try{ renderer.setPixelRatio(1);renderer.setSize(width,height,false);camera.aspect=width/height;camera.zoom=Math.min(1,width/height);camera.updateProjectionMatrix();renderer.render(scene,camera); return await new Promise<Blob>((ok,no)=>canvas.toBlob(b=>b?ok(b):no(new Error('No image')))) }
    finally{ renderer.setPixelRatio(ratio);renderer.setSize(w,h,false);camera.aspect=w/h;camera.zoom=zoom;camera.updateProjectionMatrix();p.invalidate() } }
  return {renderer,scene,camera,canvas,controls,still,
    /** Replace this block's objects when an input changes. */
draw<const I extends readonly Cell<any>[]>(inputs:I,f:(...a:Vals<I>)=>readonly (Drawable|Mark|readonly Mark[])[]){
      // Marks are descriptions: refill the object in the same place in the list if it fits. Other objects are replaced.
      type Slot={object:Drawable,mark?:string,material?:T.Material,room:number}; let slots:Slot[]=[]
      p.onDispose(()=>slots.forEach(s=>{scene.remove(s.object);s.object.dispose?.()}))
      return p.step('draw',inputs,(...a)=>{ const next:Slot[]=[], old=new Set(slots), want=(f(...a as Vals<I>) as any[]).flat(1) as (Drawable|Mark)[]
        want.forEach((x,i)=>{ if(!isMark(x)){ scene.add(x); next.push({object:x,room:0}); return }
          let s=slots[i]; if(!s||s.mark!==x.mark||s.material!==x.material||s.room<x.n){ const room=Math.max(4,2**Math.ceil(Math.log2(Math.max(1,x.n)))),object=x.make(room); scene.add(object); s={object,mark:x.mark,material:x.material,room} } else old.delete(s)
          x.fill(s.object); next.push(s) })
        const keep=new Set(next.map(s=>s.object)); for(const s of old) if(!keep.has(s.object)){ scene.remove(s.object); s.object.dispose?.() }
        slots=next; return next.map(s=>s.object) }) },
    /** One drawing per member. Unchanged members keep their drawing. */
    drawEach<K,const I extends readonly Cell<any>[]>(list:Cell<readonly K[]>,shared:I,f:(item:K,...a:Vals<I>)=>Drawable){
      return p.each('draw each',list,shared,(k,...a)=>{const d=f(k,...a as any);scene.add(d);return d},{drop:d=>{scene.remove(d);d.dispose?.()}}) },
    /** A bead owned by this view and moved in place. null hides it. through shows it past a surface. */
    point<const I extends readonly Cell<any>[]>(inputs:I,f:(...a:Vals<I>)=>readonly [number,number,number]|null,s:{color?:T.ColorRepresentation,size?:number,through?:boolean,drag?:{on:(r:T.Ray)=>readonly [number,number,number]|null,move:(p:readonly [number,number,number])=>void,grab?:()=>void,drop?:()=>void}}={}){
      const g=new T.SphereGeometry(s.size??.04*r,32,20), m=new T.MeshPhysicalNodeMaterial({color:s.color??0x2a3238,roughness:.3,clearcoat:.5}), b=new T.Mesh(g,m); b.castShadow=true; scene.add(b)
      let ghost:T.MeshBasicNodeMaterial|undefined; if(s.through){ghost=new T.MeshBasicNodeMaterial({color:s.color??0x2a3238,transparent:true,opacity:.45,depthFunc:T.GreaterDepth,depthWrite:false});b.add(new T.Mesh(g,ghost))}
      p.onDispose(()=>{g.dispose();m.dispose();ghost?.dispose()})
      p.step('space point',inputs,(...a)=>{const q=f(...a as Vals<I>);b.visible=!!q;if(q)b.position.set(...q)}); if(s.drag) grips.push({object:b,...s.drag}) },
    /** Plain presses only, unless shift is asked for. press says what was taken hold of, or null to leave the press to the camera. move turns the ray into the next state. */
    grab<S,const I extends readonly Cell<any>[],G=true>(m:State<S,any>,inputs:I,o:{shift?:boolean,press?:(ray:T.Ray,s:S,...a:Vals<I>)=>G|null,move:(ray:T.Ray,s:S,grip:G,from:T.Ray|undefined,...a:Vals<I>)=>NoInfer<S>}){ let track:{time:number,state:S}[]=[], grip:G|null=null, from:T.Ray|undefined; const vals=()=>inputs.map(c=>c.value) as any
      hands.push({take(r,shift){ if(shift!==(o.shift??false)) return false; grip=o.press?o.press(r,m.value,...vals()):true as G; track=[];from=undefined; return grip!==null }, go(r,time,first){ m.hold(s=>o.move(r,s,grip!,from,...vals()),first); from=r; track=[...track,{time,state:m.value}].slice(-20) }, end(time){ grip=null; m.release(recent(track,time)) }}) },
    /** Where the state has been. One path per point returned. Starts again with each new run. */
    trail<S>(m:State<S,any>,f:(s:S)=>readonly (readonly [number,number,number])[],s:{color?:T.ColorRepresentation,radius?:number,points?:number}={}){
      const N=s.points??3000, g=new T.CylinderGeometry(1,1,1,8), mat=new T.MeshPhysicalNodeMaterial({color:s.color??0x7a1f2c,roughness:.35}), c=new T.InstancedMesh(g,mat,N); c.count=0; c.frustumCulled=false; c.castShadow=true; scene.add(c)
      const o=new T.Object3D(),up=new T.Vector3(0,1,0),a=new T.Vector3(),b=new T.Vector3(); let last:readonly (readonly [number,number,number])[]=[],n=0; const w=s.radius??.012*r
      m.onChange((state,fresh)=>{ const now=f(state); if(fresh){n=0;c.count=0;last=now;return}
        if(now.length!==last.length){last=now;return} now.forEach((q,i)=>{ a.set(...last[i]!);b.set(...q); o.position.lerpVectors(a,b,.5); b.sub(a); const l=b.length(); if(l<1e-9) return; o.scale.set(w,l*1.15,w); o.quaternion.setFromUnitVectors(up,b.divideScalar(l)); o.updateMatrix(); c.setMatrixAt(n%N,o.matrix); n++ }); last=now; c.count=Math.min(n,N); c.instanceMatrix.needsUpdate=true })
      p.onDispose(()=>{g.dispose();mat.dispose();c.dispose()}) },
    /** Click a mesh. A drag still orbits. */
    pick(f:(hit:T.Intersection,shift:boolean)=>void){clicks.push(f)} }
}


