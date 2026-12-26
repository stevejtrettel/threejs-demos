import './style.css'
import * as T from 'three-study/webgpu'
import { OrbitControls } from 'three-study/addons/controls/OrbitControls.js'
import { interpolate, mapPath, readPath, svgPath } from 'kit/paths'
import { pathTubes } from 'kit/three/path'
import saved from './orbit.json'

const path = readPath(saved.orbit, 2)
const end = saved.times.at(-1)!
const height = (t: number) => 3.6 * (t / end - 0.5)
const space = mapPath(path, ([x, y], t) => [x!, height(t), -y!])
const center = 1 - 1 / (2 - saved.speed ** 2)
const project = ([x, y]: readonly number[]) => [200 + 130 * (x! - center), 200 - 130 * y!] as const
const [sun] = project([0, 0])
const root = document.createElement('main')
document.title = 'Five apocenters · Kepler orbits'
root.innerHTML = `
<header><small>Celestial mechanics &nbsp; / &nbsp; Kepler orbits</small>
<h1>Five visits to <i>apocenter</i></h1>
<p>At each farthest point the planet returns to the same place. Add time as a vertical coordinate to see which visit you’re looking at.</p></header>
<section>
<figure><h2>Orbital plane</h2>
<svg viewBox="0 0 400 400" aria-label="Position in the orbital plane">
<path d="M8 200H392 M${sun} 16V384" stroke="#bbc9c5" stroke-dasharray="4 5"/>
<path d="${svgPath(path, project)}" fill="none" stroke="#087579" stroke-width="4" stroke-linejoin="round"/>
<line id="radius" x1="${sun}" y1="200" stroke="#ac7029" stroke-width="1.5"/>
<circle cx="${sun}" cy="200" r="10" fill="#efb643" stroke="#b17314"/>
<text x="${sun}" y="231">Focus</text>
<circle cx="${project(path.points.at(-1)!)[0]}" cy="200" r="12" stroke="#bb451a" stroke-width="2" fill="none"/>
<text x="111" y="173">Apocenter</text>
<circle id="planet" r="8" fill="#e45319" stroke="white" stroke-width="2"/>
</svg></figure>
<figure><h2>Position and time</h2><canvas aria-label="Rotate the orbit or click a turn to select its time"></canvas></figure>
</section>
<div class="controls"><button id="play">Play</button>
<input aria-label="Time" type="range" min="0" max="${end}" step="any">
<output></output></div>
<nav aria-label="Choose apocenter"><span>Apocenter</span></nav>
<p id="reading"></p>
<p>Drag to rotate the rising curve or click a turn to read its time. The orange points mark visits to apocenter. Each full turn takes ${saved.period.toFixed(5)} units of time.</p>
<details><summary>How the curve was drawn</summary>
<p>Launch from (1, 0) with velocity (0, ${saved.speed}) and gravitational parameter 1.
The first four times come from the orbital period. The last is the fifth detected descending zero of position dotted with velocity.
It differs from 4½ periods by ${Math.abs(end - 4.5 * saved.period).toExponential(2)} time units.
Both views interpolate the same ${path.points.length} saved positions linearly. No integration runs during playback.</p>
<a href="../moving-apocenter/">Explore changes in launch speed</a></details>`
document.body.append(root)
const canvas = root.querySelector('canvas')!
const scene = new T.Scene()
const camera = new T.OrthographicCamera(-2.42, 2.42, 2.42, -2.42, 0.1, 50)
camera.position.set(2.3, 3.4, 8)
const controls = new OrbitControls(
  camera as unknown as ConstructorParameters<typeof OrbitControls>[0],
  canvas,
) as OrbitControls & { addEventListener(type: 'change', fn: () => void): void; dispose(): void }
controls.enablePan = false
controls.enableZoom = false
const renderer = new T.WebGPURenderer({ canvas, alpha: true, antialias: true })
const orbit = pathTubes(space, { radius: 0.033, color: 0x087579 })
const group = new T.Group()
group.position.x = -center
group.add(orbit)
scene.add(group, new T.HemisphereLight(0xfffdf3, 0xd4e5f5, 1.8))
const key = new T.DirectionalLight(0xffffff, 2.1)
key.position.set(3, 5, 4)
scene.add(key)
const sphere = new T.SphereGeometry(1, 24, 16)
const copper = new T.MeshStandardNodeMaterial({ color: 0xe45319 })
const ink = new T.MeshBasicNodeMaterial({ color: 0xff5814 })
const planet = new T.Mesh(sphere, ink)
planet.scale.setScalar(0.105)
group.add(planet)
const pins = saved.times.map(t => {
  const pin = new T.Mesh(sphere, copper)
  pin.position.fromArray(interpolate(space, t)!)
  pin.scale.setScalar(0.069)
  group.add(pin)
  return pin
})
const axis = new T.Line(
  new T.BufferGeometry().setFromPoints([new T.Vector3(0, -1.8, 0), new T.Vector3(0, 1.8, 0)]),
  new T.LineBasicMaterial({ color: 0xc29954 }),
)
group.add(axis)

const slider = root.querySelector('input')!,
  play = root.querySelector('#play')!
const dot = root.querySelector('#planet')!,
  radius = root.querySelector('#radius')!
const reading = root.querySelector('#reading')!,
  output = root.querySelector('output')!
const buttons = saved.times.map((t, i) => {
  const button = document.createElement('button')
  button.textContent = String(i + 1)
  button.onclick = () => {
    pause()
    seek(t)
  }
  root.querySelector('nav')!.append(button)
  return button
})
let ready = false,
  disposed = false,
  time = 0,
  frame = 0
function draw() {
  if (ready && !disposed) renderer.render(scene, camera)
}
function seek(t: number) {
  time = t
  slider.value = String(t)
  output.value = 't = ' + t.toFixed(4)
  const p = interpolate(path, t)!
  const [x, y] = project(p)
  dot.setAttribute('cx', String(x))
  dot.setAttribute('cy', String(y))
  radius.setAttribute('x2', String(x))
  radius.setAttribute('y2', String(y))
  planet.position.fromArray(interpolate(space, t)!)
  const selected = saved.times.indexOf(t)
  buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === selected)))
  const visit =
    selected < 0
      ? ''
      : selected === 4
        ? 'Fifth detected crossing · '
        : 'From the analytic period · '
  reading.textContent =
    visit +
    'Position (' +
    p.map(v => (Math.abs(v) < 0.00005 ? '0.0000' : v.toFixed(4))).join(', ') +
    ') · Radius ' +
    Math.hypot(...p).toFixed(4)
  draw()
}
function pause() {
  cancelAnimationFrame(frame)
  frame = 0
  play.textContent = 'Play'
}
slider.oninput = () => {
  pause()
  seek(slider.valueAsNumber)
}
play.addEventListener('click', () => {
  if (frame) return pause()
  if (time >= end) seek(0)
  const start = performance.now() - time * 500
  play.textContent = 'Pause'
  function tick(now: number) {
    seek(Math.max(0, Math.min(end, (now - start) / 500)))
    if (time >= end) pause()
    else frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
})
const ray = new T.Raycaster()
let down = new T.Vector2()
canvas.onpointerdown = e => down.set(e.clientX, e.clientY)
canvas.onclick = e => {
  if (!ready || down.distanceTo(new T.Vector2(e.clientX, e.clientY)) > 4) return
  const box = canvas.getBoundingClientRect()
  ray.setFromCamera(
    new T.Vector2(
      (2 * (e.clientX - box.left)) / box.width - 1,
      1 - (2 * (e.clientY - box.top)) / box.height,
    ),
    camera,
  )
  const hit = ray.intersectObjects([orbit, ...pins])[0]
  if (!hit) return
  pause()
  const i = pins.findIndex(pin => pin === hit.object)
  seek(i >= 0 ? saved.times[i]! : orbit.readHit(hit).parameter)
}
function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.setSize(canvas.clientWidth, canvas.clientWidth, false)
  draw()
}
const observer = new ResizeObserver(resize)
controls.addEventListener('change', draw)
seek(end)
const init = renderer.init()
void init.then(
  () => {
    if (disposed) return
    ready = true
    resize()
    observer.observe(canvas)
  },
  () => {
    canvas.replaceWith('3D rendering unavailable. The planar replay still works.')
  },
)
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    disposed = true
    pause()
    controls.dispose()
    observer.disconnect()
    orbit.dispose()
    sphere.dispose()
    ink.dispose()
    copper.dispose()
    axis.geometry.dispose()
    axis.material.dispose()
    void init.then(
      () => renderer.dispose(),
      () => {},
    )
    root.remove()
  })
