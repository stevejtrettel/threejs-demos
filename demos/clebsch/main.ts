import '../_shared/equations/study.css'
import '../ddg/style.css'
import '../adaptive-mesh/style.css'
import './style.css'
import * as T from 'three-study/webgpu'
import { scene } from '../ddg/scene.ts'
import { gradient, seed } from './cubic.ts'
import type { Frame } from './worker.ts'

document.title = 'Meshing the Clebsch cubic'
document.body.innerHTML = `<main>
<header><a href="../adaptive-mesh/">← Adaptive meshes</a><button id="why">The mathematics</button><a href="../atlas/">Surface atlas →</a></header>
<div class="study"><aside><h1>Clebsch <em>cubic</em></h1>
<div class="tools"><select aria-label="Method" id="method"><option value="0">Clip</option><option value="2">Clip + repair</option><option value="3">Boundary first</option><option value="4" selected>Curvature adaptive</option><option value="1">Tetrahedral grid</option></select>
<select aria-label="Resolution" id="level"><option>Coarse</option><option selected>Medium</option><option>Fine</option></select></div>
<p id="description"></p>
<label><input id="wire" type="checkbox" checked> Show triangles</label>
<label><input id="rim" type="checkbox" checked> Rim samples</label>
<select id="color" aria-label="Color by"><option>Height</option><option selected>Principal curvature</option><option>Sampled error</option><option>Triangle quality</option></select>
<button id="compare">Compare</button>
<div id="scale"></div><div id="range"></div>
<div id="tune"><button id="play">Replay</button><output></output><input id="amount" type="range" min="0" max="1000" value="1000" aria-label="Mesh progress"></div>
<div id="stats" role="status"></div><dl id="counts"></dl>
<p id="result"></p><p id="hint">Drag to orbit. Scroll to zoom.</p>
</aside><canvas aria-label="Clebsch cubic inside a sphere"></canvas></div>
<dialog><form method="dialog"><button>Close</button></form><h2>Meshing a bounded cubic</h2>
<p>Write s = x + y + z and q = x² + y² + z². The surface is the zero set of</p>
<p>F = 270(x³ + y³ + z³) − (189s + 72)q + 54xyz + 63s² − 9s + 1.</p>
<p>In Clip mode, continuation starts at (0, 0, −⅓). Each chart proposes twelve steps in its tangent plane. Newton correction holds the two tangent coordinates fixed. Three samples form a triangle when a small empty ball centered on the surface touches them. Growth extends beyond the sphere to give the last triangles neighbors.</p>
<p>The grid splits each cube into six tetrahedra. Sign changes bracket roots, refined by bisection. An edge can hide two crossings of the cubic. A seeded atlas can miss a disconnected component.</p>
<p>Clip cuts the atlas at radius 1.2. Repair contracts short boundary edges and splits long ones, redistributes nearby vertices and flips edges to improve triangle shapes. Newton correction keeps the rim on both surfaces.</p>
<p>Boundary first traces the closed intersection with the sphere, samples it at nearly equal arc lengths and grows charts inward. Every prescribed rim edge is verified after triangulation.</p>
<p>Curvature adaptive uses the same boundary samples. Restrict the Hessian of F to an orthonormal tangent frame and divide by the gradient length. Let κ be the larger absolute eigenvalue. For a short chord of length ℓ the normal deviation is approximately κℓ²/8 in the most curved direction.</p>
<p>The target spacing is h√(2.23/κ), clamped between 0.43h and 1.65h. We blend back to h within three nominal steps of the rim. The constant was tuned for similar triangle counts on this cubic. Compare with Boundary first at the same resolution.</p>
<p>Replay reveals the final triangles by sample order, with repaired faces ordered by their surviving vertices. Gold dots mark the rim samples. Rim error is the largest distance a chord midpoint moves when corrected onto both equations. Spacing is the ratio of longest to shortest rim chord.</p>
<p>Color runs from violet (low) through teal to gold (high). Curvature and sampled error use fixed logarithmic scales. Each triangle’s sampled error is the largest estimate at its three edge midpoints and centroid. Statistics describe the complete mesh.</p>
<p>Half-edge cycles count boundaries. For one connected orientable mesh, genus is (2 − boundaries − χ)/2. Slivers score below 0.3 on 4√3 × area / sum of squared edge lengths. RMS estimates distance using |F|/‖∇F‖ at triangle centroids, weighted by area. It is not a maximum error bound.</p></dialog></main>`
const el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement
const index = (id: string) => (el(id) as HTMLSelectElement).selectedIndex
const methodId = () => Number(input('method').value)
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
  boundary.visible = (t === 1 || methodId() >= 3) && input('rim').checked
  marker.visible = methodId() === 0 && t < 1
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
function recolor() {
  if (!current) return
  const attr = viewer.mesh.geometry.getAttribute('scalar')
  const mode = index('color')
  el('range').textContent = [
    'Height  −1.2 to 1.2',
    'Max |κ|  ·  0.1 to 20',
    'Distance estimate  ·  10⁻⁵ to 10⁻²',
    'Shape score  ·  0 to 1',
  ][mode]!
  for (let i = 0; i < current.faces.length; i++) {
    const v = current.faces[i]!,
      f = Math.floor(i / 3)
    const t =
      mode === 0
        ? 0.5 + current.x[3 * v + 2]! / 2.4
        : mode === 1
          ? Math.log(10 * current.curvature[v]!) / Math.log(200)
          : mode === 2
            ? (Math.log10(current.errors[f]!) + 5) / 3
            : current.scores[f]!
    attr.setX(i, Math.max(0, Math.min(1, t)))
  }
  attr.needsUpdate = true
  draw()
}
el('color').onchange = recolor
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
  for (const child of boundary.children) {
    const inst = child as T.InstancedMesh
    inst.geometry.dispose()
    inst.dispose()
  }
  boundary.clear()
  for (const loop of loops) {
    const dots = new T.InstancedMesh(new T.SphereGeometry(0.007, 10, 8), gold, loop.length)
    const bars = new T.InstancedMesh(new T.CylinderGeometry(0.0025, 0.0025, 1, 8), gold, loop.length)
    const axis = new T.Vector3(0, 1, 0),
      obj = new T.Object3D()
    loop.forEach((i, j) => {
      const a = new T.Vector3().fromArray(x, 3 * i),
        b = new T.Vector3().fromArray(x, 3 * loop[(j + 1) % loop.length]!)
      dots.setMatrixAt(j, new T.Matrix4().makeTranslation(a.x, a.y, a.z))
      obj.position.copy(a).lerp(b, 0.5)
      obj.scale.y = a.distanceTo(b)
      obj.quaternion.setFromUnitVectors(axis, b.sub(a).normalize())
      obj.updateMatrix()
      bars.setMatrixAt(j, obj.matrix)
    })
    boundary.add(dots, bars)
  }
  play.disabled = slider.disabled = false
  el('stats').textContent = 'Full mesh · ' + Math.round(ms) + ' ms'
  el('counts').innerHTML = Object.entries({
    'Rim samples': loops.flat().length,
    'Spacing ratio': (frame.longest / frame.shortest).toFixed(3),
    'Rim error': frame.chordError.toExponential(2),
    Triangles: (faces.length / 3).toLocaleString(),
    Slivers: (100 * poor).toFixed(2) + '%',
    'RMS distance': rms.toExponential(2),
    'Peak sampled error': frame.worst.toExponential(2),
    'Euler χ / loops': chi + ' / ' + loops.length,
  })
    .map(([k, v]) => '<dt>' + k + '</dt><dd>' + v + '</dd>')
    .join('')
  el('result').textContent =
    flipped || rimError > 1e-9
      ? 'Check orientation or clipping'
      : components + ' component · genus ' + (2 * components - loops.length - chi) / 2
  recolor()
}
const cache = new Map<string, Frame>()
let worker: Worker | undefined
function load() {
  worker?.terminate()
  const method = methodId(),
    level = index('level'),
    res = (method === 1 ? [23, 31, 41] : [0.055, 0.04, 0.029])[level]!
  const key = method + '-' + res
  slider.value = '1000'
  stop()
  el('description').textContent = [
    'Grow from one seed and cut at the sphere.',
    'Sweep a ' + res + '³ grid from bottom to top.',
    'Cut the atlas and improve the boundary strip.',
    'Grow inward with uniform chart spacing.',
    'Shorter steps in tight bends, longer steps on flatter patches.',
  ][method]!
  el('compare').hidden = method < 3
  el('compare').textContent = method === 4 ? 'Use uniform' : 'Use adaptive'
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
el('compare').onclick = () => {
  input('method').value = methodId() === 4 ? '3' : '4'
  load()
}
el('method').onchange = el('level').onchange = load
load()
