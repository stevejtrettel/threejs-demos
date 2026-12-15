import '../_shared/equations/study.css'
import '../ddg/style.css'
import '../adaptive-mesh/style.css'
import * as T from 'three-study/webgpu'
import { scene } from '../ddg/scene.ts'
import { gradient, seed } from './cubic.ts'
import type { Frame } from './worker.ts'

document.title = 'Meshing the Clebsch cubic'
document.body.innerHTML = `<main>
<header><a href="../adaptive-mesh/">← Adaptive meshes</a><button id="why">The mathematics</button><a href="../atlas/">Surface atlas →</a></header>
<div class="study"><aside><h1>Clebsch <em>cubic</em></h1>
<div class="tools"><select aria-label="Method" id="method"><option>Continuation</option><option>Tetrahedral grid</option></select>
<select aria-label="Resolution" id="level"><option>Coarse</option><option selected>Medium</option><option>Fine</option></select></div>
<p id="description"></p>
<label><input id="wire" type="checkbox" checked> Show triangles</label>
<label><input id="rim" type="checkbox" checked> Trace boundary</label>
<div id="tune"><button id="play">Replay</button><output></output><input id="amount" type="range" min="0" max="1000" value="1000" aria-label="Mesh progress"></div>
<div id="stats" role="status"></div><dl id="counts"></dl>
<p id="result"></p><p id="hint">Drag to orbit. Scroll to zoom.</p>
</aside><canvas aria-label="Clebsch cubic inside a sphere"></canvas></div>
<dialog><form method="dialog"><button>Close</button></form><h2>Two routes to a cubic</h2>
<p>Write s = x + y + z and q = x² + y² + z². The surface is the zero set of</p>
<p>F = 270(x³ + y³ + z³) − (189s + 72)q + 54xyz + 63s² − 9s + 1.</p>
<p>Continuation starts at (0, 0, −⅓). Each chart proposes twelve steps in its tangent plane. Newton correction holds the two tangent coordinates fixed. Three samples form a triangle when a small empty ball centered on the surface touches them. Growth extends beyond the sphere to give the last triangles neighbors.</p>
<p>The grid splits each cube into six tetrahedra. Sign changes bracket roots, refined by bisection. An edge can hide two crossings of the cubic. A seeded atlas can miss a disconnected component.</p>
<p>Both meshes are clipped at radius 1.2. Newton correction puts the rim on both surfaces. Replay reveals completed faces in sample discovery order. Color follows height. Statistics describe the complete mesh.</p>
<p>Half-edge cycles count boundaries. For one connected orientable mesh, genus is (2 − boundaries − χ)/2. Slivers score below 0.3 on 4√3 × area / sum of squared edge lengths. RMS estimates distance using |F|/‖∇F‖ at triangle centroids, weighted by area. It is not a maximum error bound.</p></dialog></main>`
const el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement
const index = (id: string) => (el(id) as HTMLSelectElement).selectedIndex
const slider = input('amount'),
  play = el('play') as HTMLButtonElement
el('why').onclick = () => document.querySelector('dialog')!.showModal()
const viewer = await scene(document.querySelector('canvas')!, () => {})
viewer.camera.position.set(-4, 5, -1.4)
viewer.camera.lookAt(0, 0, 0)
const gold = new T.MeshBasicNodeMaterial({ color: 0xffcb70 })
const marker = new T.Mesh(new T.SphereGeometry(0.022, 20, 12), gold)
marker.position.fromArray(seed)
const boundary = new T.Group()
viewer.world.add(boundary, marker)
let current: Frame | undefined,
  animation = 0
function draw() {
  if (!current) return
  const t = slider.valueAsNumber / 1000
  viewer.mesh.geometry.setDrawRange(0, 3 * Math.floor((current.faces.length / 3) * t))
  boundary.visible = t === 1 && input('rim').checked
  marker.visible = index('method') === 0 && t < 1
  document.querySelector('output')!.textContent = Math.round(100 * t) + '%'
  viewer.style(input('wire').checked, false, 0)
}
function stop() {
  cancelAnimationFrame(animation)
  animation = 0
  play.textContent = slider.valueAsNumber === 1000 ? 'Replay' : 'Play'
}
play.onclick = () => {
  if (animation) return stop()
  if (slider.valueAsNumber === 1000) slider.value = '0'
  const start = performance.now() - slider.valueAsNumber * 8
  play.textContent = 'Pause'
  function tick() {
    slider.valueAsNumber = Math.min(1000, (performance.now() - start) / 8)
    draw()
    if (slider.valueAsNumber < 1000) animation = requestAnimationFrame(tick)
    else stop()
  }
  tick()
}
slider.oninput = () => {
  stop()
  draw()
}
input('wire').onchange = input('rim').onchange = draw
function show(frame: Frame) {
  current = frame
  const { x, faces, loops, chi, components, rms, poor, ms, flipped, rimError } = frame
  const scalar = Float64Array.from({ length: x.length / 3 }, (_, i) => 0.46 + 0.32 * x[3 * i + 2]!)
  viewer.show(frame, scalar, -1)
  const normal = viewer.mesh.geometry.getAttribute('normal')
  const vec = new T.Vector3()
  for (let i = 0; i < faces.length; i++) {
    const a = 3 * faces[i]!
    vec.fromArray(gradient(x[a]!, x[a + 1]!, x[a + 2]!)).normalize()
    normal.setXYZ(i, vec.x, vec.y, vec.z)
  }
  normal.needsUpdate = true
  for (const child of boundary.children) (child as T.Mesh).geometry.dispose()
  boundary.clear()
  for (const loop of loops) {
    const curve = new T.CatmullRomCurve3(
      loop.map((i) => new T.Vector3().fromArray(x, 3 * i)),
      true,
    )
    boundary.add(new T.Mesh(new T.TubeGeometry(curve, 2 * loop.length, 0.005, 6, true), gold))
  }
  play.disabled = slider.disabled = false
  el('stats').textContent = 'Full mesh · ' + Math.round(ms) + ' ms'
  el('counts').innerHTML = Object.entries({
    Vertices: (x.length / 3).toLocaleString(),
    Triangles: (faces.length / 3).toLocaleString(),
    Slivers: (100 * poor).toFixed(2) + '%',
    'RMS distance': rms.toExponential(2),
    'Euler characteristic': chi,
    'Boundary loops': loops.length,
  })
    .map(([k, v]) => '<dt>' + k + '</dt><dd>' + v + '</dd>')
    .join('')
  el('result').textContent =
    flipped || rimError > 1e-9
      ? 'Check orientation or clipping'
      : components + ' component · genus ' + (2 * components - loops.length - chi) / 2
  draw()
}
const cache = new Map<string, Frame>()
let worker: Worker | undefined
function load() {
  worker?.terminate()
  const method = index('method'),
    level = index('level'),
    res = (method ? [23, 31, 41] : [0.055, 0.04, 0.029])[level]!
  const key = method + '-' + res
  slider.value = '1000'
  stop()
  el('description').textContent = method
    ? 'Sweep a ' + res + '³ grid from bottom to top.'
    : 'Grow from one seed with chart spacing ' + res + '.'
  const cached = cache.get(key)
  if (cached) return show(cached)
  current = undefined
  viewer.mesh.geometry.setDrawRange(0, 0)
  marker.visible = boundary.visible = false
  viewer.render()
  play.disabled = slider.disabled = true
  el('stats').textContent = 'Building mesh…'
  el('counts').textContent = el('result').textContent = ''
  worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = ({ data }: MessageEvent<Frame | string>) => {
    if (typeof data === 'string') {
      el('stats').textContent = data
      return
    }
    cache.set(key, data)
    show(data)
  }
  worker.onerror = (e) => {
    el('stats').textContent = e.message
  }
  worker.postMessage([method, res])
}
el('method').onchange = el('level').onchange = load
load()
