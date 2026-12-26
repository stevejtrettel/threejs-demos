import * as T from 'three-study/webgpu'
import { surface } from 'kit/math'
import { sheet } from 'kit/three'
import { fieldSheet } from 'kit/three/field'
import { pathTubes } from 'kit/three/path'
import { readMeshFields } from 'kit/mesh-fields'
import { experiment } from '../../../demos/saddle-cut/model.ts'
import { point,extent } from '../../../demos/associate-family/model.ts'
import { heatCut } from '../../../demos/sphere-heat-replay/cut.ts'
import { palette } from '../../../demos/sphere-heat/draw.ts'
import sample from '../../../demos/sphere-heat-replay/sphere.ktmf?url'
import { reference,compare } from './sphere-reference.mjs'
import { catenoid,saddle,shapes } from './three-reference.mjs'

const size=384
const status=document.querySelector('strong')
const renderer=new T.WebGPURenderer({alpha:true,antialias:false})
const scene=new T.Scene()
const read=document.createElement('canvas')
read.width=read.height=size
const ctx=read.getContext('2d',{willReadFrequently:true})
const failures=[]
let count=0
function capture(span,side=false,shift=0) {
  const camera=new T.OrthographicCamera(-span+shift,span+shift,span,-span,.1,20)
  if(side) {
    camera.position.set(0,-6,0)
    camera.up.set(0,0,1)
  } else camera.position.z=6
  camera.lookAt(0,0,0)
  renderer.render(scene,camera)
  // Copy before the browser presents and clears the swap chain.
  ctx.clearRect(0,0,size,size)
  ctx.drawImage(renderer.domElement,0,0)
  return ctx.getImageData(0,0,size,size).data
}
function report(name,expected,actual,measure=shapes) {
  const result=measure(expected,actual,size)
  count++
  if(!result.pass) failures.push(name)
  const row=document.createElement('section')
  const title=document.createElement('h2'), details=document.createElement('p')
  title.textContent=name+(result.pass?' · PASS':' · FAIL')
  details.textContent=measure===shapes?result.missing+' missing · '+result.extra+' unexpected pixels':
    result.coverage+' coverage errors · '+result.color+' color errors'
  row.append(title,details)
  for(const [label,pixels] of [['Reference',expected],['Three.js',actual],['Differences',result.diff]]) {
    const figure=document.createElement('figure'), canvas=document.createElement('canvas')
    canvas.width=canvas.height=size
    canvas.getContext('2d').putImageData(new ImageData(pixels,size,size),0,0)
    figure.append(label,canvas)
    row.append(figure)
  }
  document.body.append(row)
}
function reject(name,expected,actual,measure=shapes) {
  if(measure(expected,actual,size).pass) failures.push('Missed '+name)
}
async function sphereViews() {
  const data=readMeshFields(new Uint8Array(await (await fetch(sample)).arrayBuffer()))
  const temperature=data.field('temperature')
  const max=Math.max(...temperature.coefficients().map(Math.abs))
  for(const cut of [false,true]) {
    const field=cut?heatCut(temperature,data.field('difference'),.01).temperature:temperature
    const globe=fieldSheet(field,{range:[-max,max],palette:palette.map(c=>c.map(x=>x/255))})
    globe.material.side=T.FrontSide
    scene.add(globe)
    try {
      const expected=reference(data,size,cut,'temperature',1.2)
      report(cut?'Clipped temperature':'Temperature',expected,capture(1.2),compare)
      if(!cut) reject('shifted camera',expected,capture(1.2,false,.08),compare)
    } finally { scene.remove(globe); globe.dispose() }
  }
}
function catenoidViews() {
  const material=new T.MeshBasicNodeMaterial({color:0x116a82,side:T.DoubleSide})
  const top=catenoid(size,false)
  for(const gap of [0,.06]) {
    const X=surface([-Math.PI+gap,Math.PI-gap],[-extent,extent],(u,v)=>point(u,v,0))
    const patch=sheet(X,{samples:[129,97],material})
    scene.add(patch)
    try {
      if(gap) reject('open meridian',top,capture(2.7))
      else {
        report('Catenoid · along the axis',top,capture(2.7))
        report('Catenoid · side view',catenoid(size,true),capture(2.7,true))
      }
    } finally { scene.remove(patch); patch.dispose() }
  }
  material.dispose()
}
function saddleViews() {
  const update=experiment()
  const orange=new T.MeshBasicNodeMaterial({color:0xf05722})
  const cream=new T.MeshBasicNodeMaterial({color:0xfffee7})
  for(const radius of [1.1,.95]) {
    const {field,rim,contours}=update(65,radius)
    const base=fieldSheet(field,{range:[-1,0],palette:['#116a82','#116a82']})
    const boundary=pathTubes(rim.path,{radius:.016,material:orange})
    const curves=contours.flatMap(family=>family.lines.map(line=>
      pathTubes(line.path,{radius:.014,material:cream})))
    const objects=[base,boundary,...curves]
    scene.add(...objects)
    try {
      const expected=saddle(size,radius)
      report('Saddle · radius '+radius,expected,capture(1.25))
      curves.at(-1).visible=false
      reject('missing contour at '+radius,expected,capture(1.25))
    } finally { scene.remove(...objects); objects.forEach(object=>object.dispose()) }
  }
  orange.dispose()
  cream.dispose()
}
try {
  await renderer.init()
  if(!renderer.backend.isWebGPUBackend) throw Error('WebGPU required')
  renderer.setSize(size,size,false)
  renderer.setClearColor(0,0)
  await sphereViews()
  catenoidViews()
  saddleViews()
  status.textContent=failures.length?'FAIL · '+failures.join(', '):
    'PASS · '+count+' fixed views and four deliberate errors detected · WebGPU · Three r'+T.REVISION
} catch(error) { status.textContent='FAIL · '+error; throw error }
finally { await renderer.dispose() }
