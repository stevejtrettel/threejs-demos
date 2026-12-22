import * as T from 'three-study/webgpu'
import { attribute, mix, step, vec3 } from 'three-study/tsl'
import type { MeshField } from 'kit/mesh-fields'
import { drawing } from './mesh.ts'

export interface FieldColors {
  range: readonly [number,number]
  /** Equally spaced sRGB stops, in bytes. */
  palette: readonly (readonly [number,number,number])[]
}

function pigment({range:[lo,hi],palette}:FieldColors) {
  if (!(lo<hi) || !Number.isFinite(hi-lo) || palette.length<2 ||
      !palette.every(rgb=>rgb.every(v=>v>=0 && v<=255))) throw new RangeError('Invalid field colors')
  // Interpolate the scalar on the triangle before applying the color ramp.
  const t=attribute('fieldValue','float').sub(lo).div(hi-lo).clamp().mul(palette.length-1)
  const stop=(i:number)=>vec3(...palette[i]!).div(255)
  let rgb=stop(0)
  for(let i=1;i<palette.length;i++) rgb=mix(rgb,stop(i),t.sub(i-1).clamp())
  return mix(rgb.div(12.92),rgb.add(.055).div(1.055).pow(2.4),step(vec3(.04045),rgb))
}

/** An unlit piecewise linear scalar field. The local origin is subtracted
 * in doubles. The returned object's translation restores source coordinates. */
export function fieldSheet(field:MeshField,colors:FieldColors) {
  const color=pigment(colors)
  const {x,faces}=field.mesh.geometry()
  const origin=new T.Box3().setFromArray(x).getCenter(new T.Vector3())
  const center=origin.toArray()
  const positions=Float32Array.from(x,(v,i)=>v-center[i%3]!)
  const values=Float32Array.from(field.coefficients())
  if(!positions.every(Number.isFinite)||!values.every(Number.isFinite))
    throw new RangeError('Field exceeds Float32 display range')
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(positions,3))
  geometry.setAttribute('fieldValue',new T.BufferAttribute(values,1))
  geometry.setIndex(new T.BufferAttribute(faces,1))
  geometry.computeBoundingSphere()
  const material=new T.MeshBasicNodeMaterial({side:T.DoubleSide,toneMapped:false})
  material.colorNode=color
  const mesh=drawing(geometry,material,true)
  mesh.position.copy(origin)
  function readHit(hit:T.Intersection) {
    if(hit.object!==mesh||hit.faceIndex==null||!hit.barycoord) throw new TypeError('Expected a hit on this field')
    const weights=hit.barycoord.toArray().map(w=>Math.max(0,w))
    const [a,b,c]=weights as [number,number,number]
    const sum=a+b+c
    return field.mesh.point(hit.faceIndex,[a/sum,b/sum,c/sum])
  }
  function recolor(next:FieldColors) {
    material.colorNode=pigment(next)
    material.needsUpdate=true
  }
  return Object.assign(mesh,{readHit,recolor})
}
