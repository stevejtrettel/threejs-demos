// A triangle mesh with the author's material. Field and chart coordinates
// become TSL inputs. Normals come from an uncut parent or an exact rule.
import * as T from 'three-study/webgpu'
import { attribute } from 'three-study/tsl'
import type { MeshField, MeshPoint, TriangleMesh } from 'kit/mesh-fields'
type Pair=readonly [number,number]; type Triple=readonly [number,number,number]
export const fieldValue=attribute('fieldValue','float'), chartUV=attribute('chartUV','vec2')
const unit:readonly Triple[]=[[1,0,0],[0,1,0],[0,0,1]]
export function meshSheet(mesh:TriangleMesh,o:{material:T.Material,field?:MeshField,chart?:readonly [MeshField,MeshField]|((p:MeshPoint)=>Pair),normal?:(p:MeshPoint)=>Triple}){
  if(o.field&&o.field.mesh!==mesh) throw new TypeError('Field on another mesh')
  const {x,faces}=mesh.geometry(), index=new Uint32Array(faces.length), first=new Int32Array(mesh.vertices).fill(-1), next:number[]=[]
  const pos:number[]=[],uv:number[]=[],val:number[]=[],nor:number[]=[]; const values=o.field?.coefficients()
  // Two fields give one chart point per vertex. A function may give several across a seam.
  const pair=Array.isArray(o.chart)?o.chart.map(f=>{if(f.mesh!==mesh)throw new TypeError('Chart on another mesh');return f.coefficients()}):undefined, at=typeof o.chart==='function'?o.chart:undefined
  for(let i=0;i<faces.length;i++){
    const v=faces[i]!; let id=first[v]!
    if(id>=0&&!at){ index[i]=id; continue }
    const p=at||o.normal?mesh.point(i/3|0,unit[i%3]!):undefined, c=pair?[pair[0]![v]!,pair[1]![v]!] as const:at?.(p!)
    // One vertex may carry several chart points along a seam. Follow its short list.
    while(id>=0&&c&&(Math.abs(uv[2*id]!-c[0])>1e-9||Math.abs(uv[2*id+1]!-c[1])>1e-9)) id=next[id]!
    if(id<0){ id=next.length; next.push(first[v]!); first[v]=id; pos.push(x[3*v]!,x[3*v+1]!,x[3*v+2]!); if(c)uv.push(c[0],c[1]); if(values)val.push(values[v]!); if(o.normal)nor.push(...o.normal(p!)) }
    index[i]=id }
  const g=new T.BufferGeometry(); const set=(n:string,a:number[],s:number)=>a.length&&g.setAttribute(n,new T.BufferAttribute(new Float32Array(a),s))
  set('position',pos,3);set('chartUV',uv,2);set('fieldValue',val,1);set('normal',nor,3);g.setIndex(new T.BufferAttribute(index,1))
  if(!nor.length) g.computeVertexNormals()
  g.computeBoundingSphere()
  const m=new T.Mesh(g,o.material); m.castShadow=m.receiveShadow=true
  return Object.assign(m,{dispose(){g.dispose()},readHit(h:T.Intersection){const w=h.barycoord!.toArray().map(a=>Math.max(0,a)),s=w[0]!+w[1]!+w[2]!;return mesh.point(h.faceIndex!,[w[0]!/s,w[1]!/s,w[2]!/s])}})
}
