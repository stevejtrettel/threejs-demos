import * as T from 'three-study/webgpu'
import {color,mix,positionGeometry,smoothstep,uint,uniform,varying,vec3,vertexIndex} from 'three-study/tsl'
import {n,screen} from './model.ts'
import type {quantum} from './gpu.ts'

const margin=24,side=n-2*margin
export const screenX=(screen-margin)/(side-1)

export function drawing(renderer:T.WebGPURenderer,gpu:ReturnType<typeof quantum>){
  const camera=new T.OrthographicCamera(-1,1,1,-1,.1,12)
  camera.position.z=5
  const world=new T.Scene()
  const material=new T.MeshBasicNodeMaterial({side:T.DoubleSide})
  const height=uniform(0),phase=uniform(1),scale=uniform(1)
  const index=vertexIndex.add(vertexIndex.div(uint(side)).mul(uint(2*margin))).add(uint(margin*(n+1)))
  const z=gpu.field.element(index)
  const rho=z.dot(z).mul(scale)
  const amplitude=rho.sqrt()
  material.positionNode=vec3(positionGeometry.xy,amplitude.mul(height))
  const unit=varying(z.div(z.length().max(1e-12)))
  const u=varying(amplitude)
  const v=varying(gpu.walls.element(index))
  // Three projections of a complex unit vector make a continuous hue wheel.
  const wheel=vec3(unit.x,unit.y.mul(.8660254).sub(unit.x.mul(.5)),unit.y.mul(-.8660254).sub(unit.x.mul(.5)))
    .mul(.5).add(.5).pow(2).mul(.91).add(.045)
  const water=mix(color('#16439c'),color('#32dfd5'),smoothstep(.015,.28,u))
  const gold=mix(water,color('#ffe0a3'),smoothstep(.22,.75,u))
  const pigment=mix(gold,wheel,phase)
  const light=u.mul(-3.8).exp().oneMinus()
  const dark=color('#081229')
  const wave=mix(dark,pigment,light.pow(1.45))
  const signal=mix(wave,color('#fff7da'),smoothstep(.72,1.9,u).mul(.65))
  material.colorNode=mix(signal,color('#f1e4c4'),smoothstep(.04,.48,v).mul(.83))
  const mesh=new T.Mesh(new T.PlaneGeometry(2,2,side-1,side-1),material)
  world.add(mesh)
  renderer.setClearColor(0,0)
  return (view:string,peak:number,angle:number)=>{
    const w=Math.round(renderer.domElement.clientWidth*Math.min(devicePixelRatio,2))
    if(!w)return
    if(renderer.domElement.width!==w)renderer.setSize(w,w,false)
    const raised=view==='Surface'
    const span=raised?1.5:1
    camera.left=camera.bottom=-span
    camera.right=camera.top=span
    camera.updateProjectionMatrix()
    mesh.rotation.set(raised?-.92:0,0,raised?angle:0)
    mesh.position.y=raised?-.22:0
    scale.value=1/peak
    phase.value=Number(view!=='Density')
    height.value=raised?.72:0
    renderer.render(world,camera)
  }
}

export function curve(trace:Float32Array){
  const peak=Math.max(...trace,.002)
  let path='M0 0'
  for(let j=0;j<side;j++)path+=' L'+(96*trace[j+margin]!/peak).toFixed(2)+' '+j
  return path+' L0 '+(side-1)+' Z'
}
