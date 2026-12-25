// Small things to draw, as ordinary Three.js objects.
import * as T from 'three-study/webgpu'
type P=readonly [number,number,number]
const up=new T.Vector3(0,1,0), o=new T.Object3D(), va=new T.Vector3(), vb=new T.Vector3(), tint=new T.Color()
export const paint=(color:T.ColorRepresentation,q:T.MeshPhysicalNodeMaterialParameters={})=>new T.MeshPhysicalNodeMaterial({color,roughness:.4,clearcoat:.3,...q})
/** A description of many like objects. The view keeps the real object and refills it. */
export interface Mark { mark:string; material:T.Material; n:number; make(room:number):T.Object3D&{dispose?():void}; fill(c:any):void }
export const isMark=(x:unknown):x is Mark=>!!x&&typeof (x as Mark).mark==='string'
/** A triangle mesh that may change every frame. value is available to materials as fieldValue. */
export function skin(x:ArrayLike<number>,faces:ArrayLike<number>,material:T.Material,value?:ArrayLike<number>):Mark { const V=x.length/3, F=faces.length/3; return {mark:'skin'+(value?'+':''),material,n:Math.max(V,F),
  make(room){ const g=new T.BufferGeometry(); g.setAttribute('position',new T.BufferAttribute(new Float32Array(3*room),3)); g.setAttribute('normal',new T.BufferAttribute(new Float32Array(3*room),3)); if(value) g.setAttribute('fieldValue',new T.BufferAttribute(new Float32Array(room),1)); g.setIndex(new T.BufferAttribute(new Uint32Array(3*room),1)); const m=new T.Mesh(g,material); m.castShadow=m.receiveShadow=true; m.frustumCulled=false; return Object.assign(m,{dispose(){g.dispose()}}) },
  fill(m:T.Mesh){ const g=m.geometry,P=g.getAttribute('position') as T.BufferAttribute,N=g.getAttribute('normal') as T.BufferAttribute,p=P.array as Float32Array,q=N.array as Float32Array,I=g.index!,ix=I.array as Uint32Array
    for(let i=0;i<x.length;i++)p[i]=x[i]!; for(let i=0;i<faces.length;i++)ix[i]=faces[i]!; q.fill(0)
    for(let f=0;f<faces.length;f+=3){const a=3*faces[f]!,b=3*faces[f+1]!,c=3*faces[f+2]!,ux=p[b]!-p[a]!,uy=p[b+1]!-p[a+1]!,uz=p[b+2]!-p[a+2]!,vx=p[c]!-p[a]!,vy=p[c+1]!-p[a+1]!,vz=p[c+2]!-p[a+2]!,n=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx];for(const k of [a,b,c])for(let j=0;j<3;j++)q[k+j]!+=n[j]!}
    for(let i=0;i<x.length;i+=3){const l=Math.hypot(q[i]!,q[i+1]!,q[i+2]!)||1;q[i]!/=l;q[i+1]!/=l;q[i+2]!/=l}
    P.needsUpdate=N.needsUpdate=I.needsUpdate=true; if(value){const A=g.getAttribute('fieldValue') as T.BufferAttribute;for(let i=0;i<V;i++)(A.array as Float32Array)[i]=value[i]!;A.needsUpdate=true} g.setDrawRange(0,faces.length); g.boundingSphere=null; g.boundingBox=null } } }
function crowd(mark:string,g:()=>T.BufferGeometry,m:T.Material,n:number,place:(i:number)=>T.ColorRepresentation|undefined):Mark { return {mark,material:m,n,
  make(room){ const c=new T.InstancedMesh(g(),m,Math.max(1,room)); c.frustumCulled=false; c.castShadow=c.receiveShadow=true; const free=c.dispose.bind(c); return Object.assign(c,{dispose(){c.geometry.dispose();free()}}) as any },
  fill(c){ let tinted=false; for(let i=0;i<n;i++){ o.position.set(0,0,0);o.quaternion.identity();o.scale.set(1,1,1); const t=place(i); o.updateMatrix(); c.setMatrixAt(i,o.matrix); if(t!==undefined){c.setColorAt(i,tint.set(t));tinted=true} } c.count=n; c.instanceMatrix.needsUpdate=true; if(tinted&&c.instanceColor) c.instanceColor.needsUpdate=true } } }
export const balls=(at:readonly P[],size:number,m:T.Material,color?:(i:number)=>T.ColorRepresentation)=>crowd('balls',()=>new T.SphereGeometry(1,24,16),m,at.length,i=>{o.position.set(...at[i]!);o.scale.setScalar(size);return color?.(i)})
export const rods=(pairs:readonly (readonly [P,P])[],r:number,m:T.Material)=>crowd('rods',()=>new T.CylinderGeometry(1,1,1,12),m,pairs.length,i=>{va.set(...pairs[i]![0]);vb.set(...pairs[i]![1]);o.position.lerpVectors(va,vb,.5);vb.sub(va);o.scale.set(r,vb.length()||1e-9,r);o.quaternion.setFromUnitVectors(up,vb.normalize());return undefined})
/** Boxes given by opposite corners. */
export const boxes=(list:readonly {lo:P,hi:P,color?:T.ColorRepresentation}[],m:T.Material)=>crowd('boxes',()=>new T.BoxGeometry(1,1,1),m,list.length,i=>{const {lo,hi,color}=list[i]!;o.position.set((lo[0]+hi[0])/2,(lo[1]+hi[1])/2,(lo[2]+hi[2])/2);o.scale.set(Math.abs(hi[0]-lo[0])||1e-6,Math.abs(hi[1]-lo[1])||1e-6,Math.abs(hi[2]-lo[2])||1e-6);return color})
/** Arrows from a to b. A zero vector draws nothing. */
export function arrows(pairs:readonly (readonly [P,P])[],r:number,m:T.Material):Mark[]{ const ok=pairs.filter(([a,b])=>Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])>1e-9), neck=ok.map(([a,b])=>{const l=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]),t=Math.max(.35,1-5*r/l);return a.map((x,k)=>x+t*(b[k]!-x)) as unknown as P})
  return [rods(ok.map(([a],i)=>[a,neck[i]!] as const),r,m), crowd('cones',()=>new T.ConeGeometry(1,1,16),m,ok.length,i=>{va.set(...neck[i]!);vb.set(...ok[i]![1]);o.position.lerpVectors(va,vb,.5);vb.sub(va);o.scale.set(2.4*r,vb.length(),2.4*r);o.quaternion.setFromUnitVectors(up,vb.normalize());return undefined})] }
/** Where a pointer ray meets a plane or a sphere. */
export const onPlane=(n:P,d=0)=>{const s=new T.Plane(new T.Vector3(...n).normalize(),-d);return (r:T.Ray):P|null=>{const h=r.intersectPlane(s,new T.Vector3());return h?h.toArray() as any:null}}
export const onSphere=(c:P,radius:number)=>{const s=new T.Sphere(new T.Vector3(...c),radius);return (r:T.Ray):P|null=>{const h=r.intersectSphere(s,new T.Vector3())??r.closestPointToPoint(s.center,new T.Vector3()).sub(s.center).setLength(radius).add(s.center);return h.toArray() as any}}
