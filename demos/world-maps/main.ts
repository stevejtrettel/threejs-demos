import * as T from 'three-study/webgpu'
import {
  acos,
  atan,
  cos,
  dFdx,
  dFdy,
  dot,
  mix,
  round,
  sin,
  smoothstep,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
} from 'three-study/tsl'
import { sheet } from 'kit/three'
import earthUrl from '../../assets/textures/earth-equirect-nasa.jpg?url'
import { lab, slider, tabs } from '../_shared/studies/lab.ts'
import { movingStage } from '../_shared/studies/moving-stage.ts'
import { map, projections } from './model.ts'

const page = lab({
  title: 'Unrolling the <em>earth</em>',
  description:
    'Push the globe out to a cylinder, then unroll it. The ringed disks are equal circles on the globe. Mercator keeps them round. Archimedes keeps their areas equal.',
  sidebar: tabs(
    'kind',
    'Height on the cylinder',
    projections.map(p => p.name),
  ),
  controls:
    slider('wrap', 'Sphere to cylinder', 0, 1, 0, 0.01) +
    slider('unroll', 'Cylinder to plane', 0, 1, 0, 0.01) +
    slider('tilt', 'Tilt the earth', -90, 90, 0),
  hint: 'Drag to orbit. Play turns the earth beneath the map',
  math: `<h2>One height function</h2>
  <p>A cylinder map stretches the parallel at latitude φ by 1/cos φ, because every parallel becomes as long as the equator. The height h(φ) decides what happens from south to north.</p>
  <div class="formula">Mercator h′ = 1/cos φ &nbsp; Archimedes h′ = cos φ &nbsp; Equirectangular h′ = 1</div>
  <p><b>Mercator</b> stretches equally in both directions, so it keeps every angle. The poles go to infinity. This map stops at 85°.</p>
  <p><b>Archimedes</b> pushes points straight out from the axis. The two stretches multiply to 1, so it keeps every area.</p>
  <p><b>Equirectangular</b> keeps distances along the meridians and neither of the others.</p>`,
})
const stage = await movingStage(page.canvas, { eye: [1.5, 1.8, 12], floor: -3.3 })
const earth = await new T.TextureLoader().loadAsync(earthUrl)
earth.colorSpace = T.SRGBColorSpace
earth.wrapS = T.RepeatWrapping
earth.anisotropy = 8

const orientation = uniform(new T.Matrix3())
const edge = uniform(0)
const longitude = uv()
  .x.sub(0.5)
  .mul(2 * Math.PI)
const latitude = uv().y.mul(2).sub(1).mul(edge)
const onSphere = (lon: T.Node<'float'>, lat: T.Node<'float'>) =>
  vec3(cos(lat).mul(sin(lon)), sin(lat), cos(lat).mul(cos(lon)))
const place = onSphere(longitude, latitude)
const source = orientation.mul(place)
// Longitude jumps at the date line. There, take the size of a pixel from a
// second longitude that jumps on the opposite side of the earth.
const rise = acos(source.y.negate().clamp(-1, 1)).div(Math.PI)
const st = vec2(
  atan(source.x, source.z)
    .div(2 * Math.PI)
    .add(0.5),
  rise,
)
const smooth = vec2(atan(source.x, source.z.abs()).div(2 * Math.PI), rise)
const ground = texture(earth, st).grad(dFdx(smooth), dFdy(smooth))
// Rings of 6° about points 30° apart, fixed to the map.
const step = Math.PI / 6
const center = onSphere(
  round(longitude.div(step)).mul(step),
  round(latitude.div(step))
    .mul(step)
    .clamp(-Math.PI / 3, Math.PI / 3),
)
const apart = acos(dot(place, center).clamp(-1, 1)).mul(180 / Math.PI)
const ring = smoothstep(4.9, 5.2, apart).mul(smoothstep(5.9, 6.2, apart).oneMinus())
const inside = smoothstep(4.9, 5.2, apart).oneMinus()

const material = new T.MeshPhysicalNodeMaterial({
  roughness: 0.55,
  clearcoat: 0.3,
  side: T.DoubleSide,
})
material.colorNode = mix(
  mix(ground.rgb, new T.Color(0xffc44d), inside.mul(0.3)),
  new T.Color(0xffc44d),
  ring,
)

let projection = projections[0]!
const mesh = sheet(map(projection, 0, 0), { samples: [193, 129], material })
mesh.castShadow = mesh.receiveShadow = true
stage.scene.add(mesh)

page.bind('kind', choice => {
  projection = projections[choice]!
})
page.el('reset').onclick = () => {
  for (const id of ['wrap', 'unroll', 'tilt']) {
    page.input(id).value = '0'
    page.output(id)
  }
  spin = 0
  stage.resetView()
  page.invalidate()
}
stage.onOrbit(page.invalidate)

let spin = 0
const turn = new T.Matrix4()
const tip = new T.Matrix4()
page.start(seconds => {
  spin += seconds / 5
  turn.makeRotationY(-spin)
  tip.makeRotationX((page.value('tilt') * Math.PI) / 180)
  orientation.value.setFromMatrix4(turn.multiply(tip))
  edge.value = projection.domain.v.b
  const wrap = page.value('wrap')
  const unroll = page.value('unroll')
  mesh.update(map(projection, wrap, unroll))
  // The Mercator map is π times as tall as the globe. Step back as it grows.
  mesh.scale.setScalar(2.3 - 1.3 * Math.max(wrap, unroll))
  stage.render()
})
