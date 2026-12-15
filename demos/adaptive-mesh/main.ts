import '../_shared/equations/study.css'
import '../ddg/style.css'
import './style.css'
import * as T from 'three-study/webgpu'
import { scene } from '../ddg/scene.ts'
import type { Frame } from './worker.ts'

document.title = 'Adaptive remeshing'
document.body.innerHTML = `<main>
<header><a href="../half-edge/">← Half-edge lab</a><button id="why">The mathematics</button><a href="../geometric-flows/">Geometric flows →</a></header>
<div class="study"><aside><h1>Adaptive <em>meshes</em></h1>
<div class="tools"><select aria-label="Surface" id="surface"><option>Torus</option><option>Sphere</option></select>
<select aria-label="Refinement" id="density"><option>Uniform</option><option>Moderate</option><option selected>Focused</option></select></div>
<select id="view" aria-label="Color"><option>Target edge length</option><option>Transferred field</option><option>Exact field</option><option>Absolute transfer error</option></select>
<label><input id="smooth" type="checkbox" checked> Redistribute vertices</label>
<label><input id="wire" type="checkbox" checked> Show triangles</label>
<div id="tune"><button id="play">Play</button><output></output><input id="amount" type="range" min="0" max="36" value="0" step="1" aria-label="Focus position"></div>
<div id="stats" role="status"></div>
<dl id="counts"></dl>
<div id="scale"></div><div id="range"></div>
<p id="result"></p><p id="hint">The gold point guides refinement. Drag to orbit.</p>
</aside><canvas aria-label="Moving region of mesh refinement"></canvas></div>
<dialog><form method="dialog"><button>Close</button></form><h2>Following a moving target</h2>
<p>The smooth surface stays fixed. A Gaussian centered on the gold point shortens the requested edge length. Uniform turns this effect off. We measure chord length against the average target at the two endpoints.</p>
<p>Split above 4/3 of target. Try contracting below 0.68, rejecting invalid vertex links, reversals, poor shapes and overly long replacement edges. Flip a diagonal when the worse of the two triangles improves. An optional centroid step moves vertices only when the worst incident quality improves. Each new position is projected onto the smooth surface.</p>
<p>Quality is 4√3 times area divided by the sum of squared edge lengths. The first frame runs six passes, then three per position. Counts cover the edits that produced the selected frame. The final frame revisits the initial focus with a different mesh.</p>
<p>The initial scalar is 0.5 + 0.44 cos(4x + 2y) sin(5z + y). Splits average endpoint values, contractions keep the survivor’s value and redistribution interpolates in the tangent plane. Compare with fresh samples of the same function. Error is measured at the current vertices. Integral conservation and global collision detection are outside this experiment.</p></dialog></main>`
const el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement
const index = (id: string) => (el(id) as HTMLSelectElement).selectedIndex
const slider = input('amount'),
  play = el('play') as HTMLButtonElement
let viewer: Awaited<ReturnType<typeof scene>>
const marker = new T.Mesh(
  new T.SphereGeometry(0.032, 24, 16),
  new T.MeshBasicNodeMaterial({ color: 0xffdc75 }),
)
let frames: Frame[] = [],
  worker: Worker | undefined,
  animation = 0
function stop() {
  cancelAnimationFrame(animation)
  animation = 0
  play.textContent = 'Play'
}
function compute() {
  if (!viewer) return
  stop()
  frames = []
  worker?.terminate()
  el('stats').textContent = 'Adapting…'
  for (const id of ['counts', 'range', 'result']) el(id).textContent = ''
  slider.disabled = play.disabled = true
  const w = (worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }))
  w.onerror = (e) => {
    if (worker === w) el('stats').textContent = e.message
  }
  w.onmessage = (e: MessageEvent<Frame[]>) => {
    if (worker !== w) return
    frames = e.data
    w.terminate()
    slider.disabled = play.disabled = false
    draw()
  }
  w.postMessage({
    ring: index('surface') === 0,
    smooth: input('smooth').checked,
    contrast: [0, 0.52, 0.78][index('density')],
  })
}
function draw() {
  const j = +slider.value,
    f = frames[j]
  if (!f) return
  const k = index('view'),
    v = [f.goal, f.field, f.exact, f.error][k]!
  const high = k === 0 ? 0.24 : k === 3 ? 0.2 : 1
  const low = k === 0 ? 0.04 : 0
  viewer.show(
    f,
    v.map((a) => Math.max(0, Math.min(1, (a - low) / (high - low)))),
    -1,
  )
  marker.position.fromArray(f.center)
  viewer.style(input('wire').checked, false, 0)
  document.querySelector('output')!.textContent = j * 10 + '° of travel'
  el('stats').textContent = f.goal.length + ' vertices · ' + f.faces.length / 3 + ' triangles'
  const c = f.counts
  const rows = [
    ['Splits / collapses', c.split + ' / ' + c.contract],
    ['Flips / moves', c.flip + ' / ' + c.moved],
    ['Smallest angle', f.minAngle.toFixed(1) + '°'],
    ['Edges in range', (100 * f.within).toFixed(1) + '%'],
  ]
  el('counts').innerHTML = rows
    .map(([label, value]) => '<dt>' + label + '</dt><dd>' + value + '</dd>')
    .join('')
  el('range').textContent = low + '  →  ' + high + (k === 3 ? ' and above' : '')
  const rms = Math.sqrt(f.error.reduce((s, v) => s + v * v, 0) / f.goal.length)
  el('result').textContent =
    'Field error · RMS ' + rms.toFixed(4) + ' · max ' + Math.max(...f.error).toFixed(4)
}
play.onclick = () => {
  if (animation) return stop()
  if (slider.value === slider.max) {
    slider.value = '0'
    draw()
  }
  const start = performance.now() - 220 * +slider.value
  function tick(now: number) {
    const j = Math.max(0, Math.min(36, Math.floor((now - start) / 220)))
    if (j !== +slider.value) {
      slider.value = String(j)
      draw()
    }
    if (j === 36) stop()
    else animation = requestAnimationFrame(tick)
  }
  play.textContent = 'Pause'
  animation = requestAnimationFrame(tick)
}
slider.oninput = () => {
  stop()
  draw()
}
for (const id of ['density', 'smooth', 'surface']) el(id).onchange = compute
for (const id of ['view', 'wire']) el(id).onchange = draw
el('why').onclick = () => {
  stop()
  document.querySelector('dialog')!.showModal()
}
slider.disabled = play.disabled = true
scene(document.querySelector('canvas')!, () => {})
  .then((v) => {
    viewer = v
    v.world.add(marker)
    compute()
  })
  .catch((e) => (el('stats').textContent = String(e)))
