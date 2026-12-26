import * as T from 'three-study/webgpu'
import { lights, positionWorld, reflector, textureBicubic, uniform, mix } from 'three-study/tsl'
import { RectAreaLightTexturesLib } from 'three-study/addons/lights/RectAreaLightTexturesLib.js'
import { LightProbeGrid } from 'three-study/addons/lighting/LightProbeGrid.js'
import { view } from './view'
import { fibers } from './fibers'
import { pipeline } from './pipeline'

document.title = 'Hopf fibers · Radiance study'
const ui = view()
const renderer = new T.WebGPURenderer()
renderer.toneMapping = T.ACESFilmicToneMapping
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFShadowMap
const canvas = renderer.domElement
ui.root.append(canvas)
canvas.tabIndex = 0
canvas.setAttribute('aria-label', 'Hopf circles. Drag or use arrow keys to orbit.')
await renderer.init()
const backend = 'isWebGPUBackend' in renderer.backend ? 'WebGPU' : 'WebGL 2'
T.RectAreaLightNode.setLTC(RectAreaLightTexturesLib.init())
const scene = new T.Scene()
scene.background = new T.Color()
const camera = new T.PerspectiveCamera(30, innerWidth / innerHeight, 0.2, 60)
camera.filmGauge = 36
const knot = fibers()
knot.mesh.rotation.set(0.57, 0.32, -0.8)
scene.add(knot.mesh)
const target = new T.Vector3(0, 2, 0)
function panel(
  color: number,
  power: number,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
) {
  const light = new T.RectAreaLight(color, power, w, h)
  light.position.set(x, y, z)
  light.lookAt(target)
  scene.add(light)
}
panel(0xe5faff, 7.5, 2, 6, -4, 5, 2)
panel(0xffbd74, 10, 1, 5, 4, 3, -1.5)
panel(0xbbeeff, 11, 6, 1, 0, 5, -3)
const key = new T.SpotLight(0xffe2bf, 180, 0, 0.63, 0.88, 2)
key.position.set(-3, 7, 3)
key.target.position.set(0.6, 1, 0)
key.castShadow = true
key.shadow.mapSize.setScalar(1536)
key.shadow.radius = 5
key.shadow.normalBias = 0.008
key.shadow.bias = -0.00018
scene.add(key, key.target)
const reflection = reflector({ resolutionScale: 0.5, bounces: false, generateMipmaps: true })
reflection.target.rotateX(-Math.PI / 2)
scene.add(reflection.target)
const floorMat = new T.MeshStandardNodeMaterial({ color: 0x303846, roughness: 0.66 })
const reflect = uniform(0.42)
const blurRadius = positionWorld.xz.length().mul(0.045).add(0.105).min(0.55)
floorMat.emissiveNode = textureBicubic(reflection, blurRadius).rgb.mul(reflect)
const stone = new T.MeshStandardNodeMaterial({ roughness: 0.66 })
const floor = new T.Mesh(new T.PlaneGeometry(60, 60), floorMat)
floor.rotation.x = -Math.PI / 2
floor.receiveShadow = true
scene.add(floor)
const wallMat = new T.MeshStandardNodeMaterial({ roughness: 1, side: T.BackSide })
const plaster = uniform(new T.Color())
wallMat.colorNode = mix(plaster, plaster.mul(0.4), positionWorld.y.div(8).saturate())
const wall = new T.Mesh(new T.CylinderGeometry(5.4, 5.4, 30, 160, 1, true), wallMat)
wall.position.set(0, 13, 0)
wall.receiveShadow = true
scene.add(wall)
const ambient = new T.HemisphereLight(0xfffcf3, 0xd3e6ff, 0)
scene.add(ambient)
// Only objects inside the baked volume sample it. The room extends beyond
// the grid and would show a hard edge at the last column of probes.
const roomLights = lights(scene.children.filter((o): o is T.Light => o instanceof T.Light))
floorMat.lightsNode = stone.lightsNode = wallMat.lightsNode = roomLights
const grid = new LightProbeGrid(8, 6, 7, 4, 3, 4)
grid.position.set(0, 3, -0.4)
const pipe = pipeline(renderer, scene, camera)
let bakedFor: boolean | undefined
function bakeRoom(dark: boolean) {
  // Capture just the architecture and lights. A moving object would leave
  // its color behind in the bake. The floor must not spawn nested views.
  const active = floor.material
  floor.material = stone
  knot.mesh.visible = false
  try {
    grid.bake(renderer, scene, { cubemapSize: 8, near: 0.05, far: 45 })
    bakedFor = dark
  } finally {
    floor.material = active
    knot.mesh.visible = true
  }
}
let azimuth = -0.32,
  pitch = 0.18,
  running = false,
  last = 0
let frame = 0,
  settling = 0,
  lastEta = -1
let settings = ui.state()
function invalidate() {
  settling = 18
  if (!frame) frame = requestAnimationFrame(draw)
}
function apply() {
  settings = ui.state()
  const { dark, palette, mode, blur, ev, eta } = settings
  if (lastEta !== eta) {
    lastEta = eta
    knot.shape(T.MathUtils.degToRad(eta))
    knot.mesh.position.y = 0
    const bounds = new T.Box3().setFromObject(knot.mesh, true)
    knot.mesh.position.y = 0.14 - bounds.min.y
    target.y = knot.mesh.position.y
  }
  knot.paint(palette)
  if (scene.background instanceof T.Color) scene.background.set(dark ? 0x0b141d : 0xfff7ee)
  floorMat.color.set(dark ? 0x303846 : 0xded9d2)
  plaster.value.set(dark ? 0x253649 : 0xfff9eb)
  reflect.value = dark ? 0.45 : 0.185
  stone.color.copy(floorMat.color)
  floor.material = settings.reflect ? floorMat : stone
  ambient.intensity = dark ? 0.055 : 1.15
  renderer.toneMappingExposure = 2 ** ev * (dark ? 1 : 0.83)
  grid.removeFromParent()
  if (mode === 'grid') {
    if (bakedFor !== dark) bakeRoom(dark)
    scene.add(grid)
  }
  pipe.configure(mode, blur)
  ui.get('info').textContent =
    backend +
    '  ·  ' +
    {
      ssgi: 'Screen-space GI',
      grid: '48 probes',
      direct: 'Direct only',
      bounce: 'Indirect ×3',
    }[mode]
  invalidate()
}

function draw(time: number) {
  frame = 0
  if (running) azimuth += Math.min(60, time - last) * 0.00023
  last = time
  const { lens, focus } = settings
  // Maintain framing by dollying. Perspective still changes as the lens changes.
  camera.setFocalLength(lens)
  const distance = (lens / 36) * 6.35 * Math.max(1 / camera.aspect, camera.aspect)
  camera.far = distance + 40
  camera.updateProjectionMatrix()
  camera.position.setFromSphericalCoords(distance, Math.PI / 2 - pitch, azimuth).add(target)
  camera.lookAt(target)
  pipe.focus.value = distance + focus
  pipe.render()
  ui.get('status').hidden = true
  if (running || --settling > 0) frame = requestAnimationFrame(draw)
}
function resize() {
  camera.aspect = innerWidth / innerHeight
  renderer.setPixelRatio(
    Math.min(devicePixelRatio, 1.5, Math.sqrt(2304000 / (innerWidth * innerHeight))),
  )
  renderer.setSize(innerWidth, innerHeight, false)
  invalidate()
}
function play(value: boolean) {
  running = value
  ui.get('play').setAttribute('aria-pressed', String(value))
  ui.get('play').textContent = value ? 'Ⅱ   Pause' : '▷   Orbit'
  invalidate()
}
ui.get('play').onclick = () => play(!running)
ui.get('reset').onclick = () => {
  azimuth = -0.32
  pitch = 0.18
  play(false)
  for (const field of ui.root.querySelectorAll('input')) {
    field.value = field.defaultValue
    field.checked = field.defaultChecked
  }
  ui.get('controls').dispatchEvent(new Event('input'))
}
let x = 0,
  y = 0
canvas.onpointerdown = e => {
  if (innerWidth < 860) ui.show(false)
  play(false)
  canvas.setPointerCapture(e.pointerId)
  x = e.clientX
  y = e.clientY
}
function orbit(dx: number, dy: number) {
  azimuth -= dx * 0.006
  pitch = T.MathUtils.clamp(pitch + dy * 0.006, 0.025, 1.38)
  invalidate()
}
canvas.onpointermove = e => {
  if (!canvas.hasPointerCapture(e.pointerId)) return
  orbit(e.clientX - x, e.clientY - y)
  x = e.clientX
  y = e.clientY
}
canvas.onkeydown = e => {
  if (e.key === ' ') play(!running)
  if (e.key.startsWith('Arrow'))
    orbit(
      e.key === 'ArrowRight' ? 14 : e.key === 'ArrowLeft' ? -14 : 0,
      e.key === 'ArrowUp' ? 14 : e.key === 'ArrowDown' ? -14 : 0,
    )
}
const events = new AbortController()
window.addEventListener(
  'keydown',
  e => {
    if (e.key === 'Escape') ui.show(false)
  },
  { signal: events.signal },
)
window.addEventListener('resize', resize, { signal: events.signal })
ui.bind(apply)
resize()
apply()
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    cancelAnimationFrame(frame)
    events.abort()
    for (const resource of [
      pipe,
      reflection,
      grid,
      floorMat,
      stone,
      wallMat,
      floor.geometry,
      wall.geometry,
      key.shadow,
      knot.mesh.geometry,
      knot.mesh.material,
      renderer,
    ])
      resource.dispose()
    ui.root.remove()
  })
