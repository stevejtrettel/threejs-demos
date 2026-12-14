import * as T from 'three-study/webgpu'
import {color,fract,fwidth,mix,positionGeometry,smoothstep,uniform,uv,varying,vec3,vertexIndex} from 'three-study/tsl'
import {gridInk} from '../../kit/three/sheet.ts'
import {n} from './model.ts'
import type {heatGPU} from './gpu.ts'

export function drawing(renderer:T.WebGPURenderer,field:ReturnType<typeof heatGPU>['field']){
  const camera=new T.OrthographicCamera(-1,1,1,-1,.1,20)
  camera.position.z=5
  const world=new T.Scene()
  const material=new T.MeshBasicNodeMaterial({side:T.DoubleSide})
  const height=uniform(.91),ink=uniform(1)
  const u=field.element(vertexIndex)
  material.positionNode=vec3(positionGeometry.xy,u.mul(height))
  const heat=varying(u)
  const low=mix(color('#172e62'),color('#087f9f'),smoothstep(0,.18,heat))
  const middle=mix(low,color('#43d4bb'),smoothstep(.14,.37,heat))
  const warm=mix(middle,color('#ffce74'),smoothstep(.33,.59,heat))
  const hot=mix(warm,color('#ff6550'),smoothstep(.56,.8,heat))
  const tint=mix(hot,color('#fff7d2'),smoothstep(.78,1,heat))
  const level=heat.mul(20)
  const dist=fract(level.add(.5)).sub(.5).abs().div(fwidth(level).max(.00001))
  const lines=smoothstep(.05,.96,dist).oneMinus().mul(smoothstep(.005,.02,heat))
  const grid=gridInk(uv().mul(10),.75)
  material.colorNode=mix(tint,color('#e0fff8'),lines.mul(.54).add(grid.mul(.23)).mul(ink))
  const mesh=new T.Mesh(new T.PlaneGeometry(2,2,n-1,n-1),material)
  mesh.rotation.order='XYZ'
  world.add(mesh)
  renderer.setClearColor(0,0)
  let half=1
  return {
    draw(flat:boolean,angle:number,contours:boolean){
      const canvas=renderer.domElement,w=canvas.clientWidth,h=canvas.clientHeight
      if(!w||!h)return
      const dpr=Math.min(devicePixelRatio,2)
      if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr))
        renderer.setSize(Math.round(w*dpr),Math.round(h*dpr),false)
      half=Math.min(w,h)/(flat?2.06:2.98)
      camera.left=-(camera.right=w/(2*half))
      camera.bottom=-(camera.top=h/(2*half))
      camera.updateProjectionMatrix()
      height.value=flat?0:1.04
      ink.value=Number(contours)
      mesh.rotation.set(flat?0:-.92,0,flat?0:angle)
      mesh.position.y=flat?0:-.19
      renderer.render(world,camera)
    },
    point(x:number,y:number){
      const box=renderer.domElement.getBoundingClientRect()
      return {x:.5+(x-box.left-box.width/2)/(2*half),y:.5+(y-box.top-box.height/2)/(2*half)}
    }
  }
}
