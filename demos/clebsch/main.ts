import '../_shared/equations/study.css'
import '../ddg/style.css'
import '../adaptive-mesh/style.css'
import './style.css'
import * as T from 'three-study/webgpu'
import { positionWorld, uniform, smoothstep, color, mix } from 'three-study/tsl'
import { gyroid, origin } from './gyroid.ts'
import { triangleMesh, type TriangleMesh } from 'kit/mesh-fields'
import { dot, meshView } from '../_shared/studies/mesh-view.ts'
import { gradient, seed } from './cubic.ts'
import type { Frame } from './worker.ts'

const closed = new URLSearchParams(location.search).get('surface') === 'gyroid'
document.title = closed ? 'Gyroid garden' : 'Meshing the Clebsch cubic'
document.body.innerHTML = `<main>
<header><a href="../surface-paths/">← Surface paths</a><button id="why">The mathematics</button>${closed ? '<a href="./">Clebsch cubic →</a>' : '<a href="?surface=gyroid">Gyroid garden →</a>'}</header>
<div class="study"><aside><h1>${closed ? 'Gyroid <em>garden</em>' : 'Clebsch <em>cubic</em>'}</h1>
<div class="tools"><select aria-label="Method" id="method">${closed ? '<option value="5">Curvature adaptive</option><option value="6">Uniform</option>' : '<option value="0">Clip</option><option value="2">Clip + repair</option><option value="3">Boundary first</option><option value="4" selected>Curvature adaptive</option><option value="1">Tetrahedral grid</option>'}</select>
<select aria-label="Resolution" id="level"><option>Coarse</option><option selected>Medium</option><option>Fine</option></select></div>
<p id="description"></p>
<label><input id="wire" type="checkbox" checked> Show triangles</label>
<label ${closed ? 'hidden' : ''}><input id="rim" type="checkbox" checked> Rim samples</label>
<select id="color" aria-label="Color by"><option>Height</option><option selected>Principal curvature</option><option>Sampled error</option><option>Triangle quality</option></select>
<button id="compare">Compare</button>
<div id="scale"></div><div id="range"></div>
<div id="tune"><button id="play">Replay</button><output></output><input id="amount" type="range" min="0" max="1000" value="1000" aria-label="Mesh progress"></div>
<label ${closed ? '' : 'hidden'}>Cutaway <input type="range" id="cut" min="-1.25" max="1.35" step="0.005" value="1.35"></label>
<div id="stats" role="status"></div><dl id="counts"></dl>
<p id="result"></p><p id="hint">Drag to orbit. Scroll to zoom.</p>
</aside><canvas aria-label="${document.title}"></canvas></div>
<dialog><form method="dialog"><button>Close</button></form>${
  closed
    ? `<h2>Closing the gyroid</h2>
<p>With (X, Y, Z) = 7.5(x, y, z) and r² = X² + Y² + Z², solve</p>
<p>sin X cos Y + sin Y cos Z + sin Z cos X + (r / 8.9)⁶ = 0.</p>
<p>The periodic part approximates a gyroid. The radial term closes the channels smoothly into a bounded surface. Its mean curvature need not vanish.</p>
<p>Start at the origin, predict steps in the tangent plane and correct them with Newton iteration. An empty-ball test connects nearby samples. Replay reveals the triangles in discovery order. One seed can miss disconnected components.</p>
<p>Adaptive steps use h√(6/κ), limited to 0.29h through 1.32h. Here κ is the largest absolute principal curvature, computed using the analytic Hessian. Uniform uses h throughout.</p>
<p>Cutaway hides the mesh above a horizontal plane. The gold band marks the cut. All measurements refer to the whole mesh.</p>`
    : `<h2>Meshing a bounded cubic</h2>
<p>Write s = x + y + z and q = x² + y² + z². The surface is the zero set of</p>
<p>F = 270(x³ + y³ + z³) − (189s + 72)q + 54xyz + 63s² − 9s + 1.</p>
<p>In Clip mode, continuation starts at (0, 0, −⅓). Each chart proposes twelve steps in its tangent plane. Newton correction holds the two tangent coordinates fixed. Three samples form a triangle when a small empty ball centered on the surface touches them. Growth extends beyond the sphere to give the last triangles neighbors.</p>
<p>The grid splits each cube into six tetrahedra. Sign changes bracket roots, refined by bisection. An edge can hide two crossings of the cubic. A seeded atlas can miss a disconnected component.</p>
<p>Clip cuts the atlas at radius 1.2. Repair contracts short boundary edges and splits long ones, redistributes nearby vertices and flips edges to improve triangle shapes. Newton correction keeps the rim on both surfaces.</p>
<p>Boundary first traces the closed intersection with the sphere, samples it at nearly equal arc lengths and grows charts inward. Every prescribed rim edge is verified after triangulation.</p>
<p>Curvature adaptive uses the same boundary samples. Restrict the Hessian of F to an orthonormal tangent frame and divide by the gradient length. Let κ be the larger absolute eigenvalue. For a short chord of length ℓ the normal deviation is approximately κℓ²/8 in the most curved direction.</p>
<p>The target spacing is h√(2.23/κ), clamped between 0.43h and 1.65h. We blend back to h within three nominal steps of the rim. The constant was tuned for similar triangle counts on this cubic. Compare with Boundary first at the same resolution.</p>
<p>Replay reveals the final triangles by sample order, with repaired faces ordered by their surviving vertices. Gold dots mark the rim samples. Rim error is the largest distance a chord midpoint moves when corrected onto both equations. Spacing is the ratio of longest to shortest rim chord.</p>`
}
<p>Color runs from violet (low) through teal to gold (high). Curvature and sampled error use fixed logarithmic scales. Each triangle’s sampled error is the largest estimate at its three edge midpoints and centroid. Statistics describe the complete mesh.</p>
<p>Half-edge cycles count boundaries. For one connected orientable mesh, genus is (2 − boundaries − χ)/2. Slivers score below 0.3 on 4√3 × area / sum of squared edge lengths. RMS estimates distance using |F|/‖∇F‖ at triangle centroids, weighted by area. It is not a maximum error bound.</p></dialog></main>`
const el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement
const index = (id: string) => (el(id) as HTMLSelectElement).selectedIndex
const methodId = () => Number(input('method').value)
const slider = input('amount'),
  play = el('play') as HTMLButtonElement
el('why').onclick = () => document.querySelector('dialog')!.showModal()
const viewer = await meshView(document.querySelector('canvas')!)
if (closed) {
  viewer.camera.position.set(3, -5, 3.8)
  input('wire').checked = false
  input('color').value = 'Height'
  const cut = uniform(1.35)
  const depth = cut.sub(positionWorld.z)
  const { material } = viewer
  material.maskNode = depth.greaterThanEqual(0)
  material.colorNode = mix(
    material.colorNode as T.Node<'vec3'>,
    color('#ffb853'),
    smoothstep(0.002, 0.016, depth).oneMinus(),
  )
  input('cut').oninput = () => {
    cut.value = input('cut').valueAsNumber
    viewer.render()
  }
} else viewer.camera.position.set(-4, 5, -1.4)
viewer.camera.lookAt(0, 0, 0)
const gold = new T.MeshBasicNodeMaterial({ color: 0xffcb70 })
const marker = dot(0.022, 0xffcb70)
marker.position.fromArray(closed ? origin : seed)
const boundary = new T.Group()
viewer.world.add(boundary, marker)
let current: Frame | undefined,
  surface: TriangleMesh | undefined,
  animation = 0
function draw() {
  if (!current) return
  const t = slider.valueAsNumber / 1000
  viewer.mesh.geometry.setDrawRange(0, 3 * Math.floor((current.faces.length / 3) * t))
  boundary.visible = (t === 1 || methodId() >= 3) && input('rim').checked
  marker.visible = (closed || methodId() === 0) && t < 1
  document.querySelector('output')!.textContent = Math.round(100 * t) + '%'
  viewer.style({ edges: input('wire').checked })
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
  if (!current || !surface) return
  const { x, faces, curvature, errors, scores } = current
  const mode = index('color')
  el('range').textContent = [
    'Height  −1.2 to 1.2',
    'Max |κ|  ·  0.1 to 20',
    'Distance estimate  ·  10⁻⁵ to 10⁻²',
    'Shape score  ·  0 to 1',
  ][mode]!
  const value = (v: number, f: number) =>
    mode === 0
      ? 0.5 + x[3 * v + 2]! / 2.4
      : mode === 1
        ? Math.log(10 * curvature[v]!) / Math.log(200)
        : mode === 2
          ? (Math.log10(errors[f]!) + 5) / 3
          : scores[f]!
  const scalar = Float64Array.from(faces, (v, i) =>
    Math.max(0, Math.min(1, value(v, Math.floor(i / 3)))),
  )
  viewer.show(surface, { corner: { scalar } })
  draw()
}
el('color').onchange = recolor
function show(frame: Frame) {
  current = frame
  const { x, faces, loops, chi, components, rms, poor, ms, flipped, rimError } = frame
  surface = triangleMesh({ x, faces })
  viewer.show(surface, { corner: { scalar: new Float64Array(faces.length) } })
  // The equation gives exact normals.
  const normal = viewer.mesh.geometry.getAttribute('normal')
  const vec = new T.Vector3()
  for (let i = 0; i < faces.length; i++) {
    const a = 3 * faces[i]!
    const p: [number, number, number] = [x[a]!, x[a + 1]!, x[a + 2]!]
    vec.fromArray(closed ? gyroid(p)[0]![1] : gradient(...p)).normalize()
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
    const bars = new T.InstancedMesh(
      new T.CylinderGeometry(0.0025, 0.0025, 1, 8),
      gold,
      loop.length,
    )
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
    ...(closed
      ? { Vertices: (x.length / 3).toLocaleString(), Area: frame.area.toFixed(3) }
      : {
          'Rim samples': loops.flat().length,
          'Spacing ratio': (frame.longest / frame.shortest).toFixed(3),
          'Rim error': frame.chordError.toExponential(2),
        }),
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
    res = (closed ? [0.05, 0.04, 0.032] : method === 1 ? [23, 31, 41] : [0.055, 0.04, 0.029])[
      level
    ]!
  const key = method + '-' + res
  slider.value = '1000'
  stop()
  el('description').textContent = [
    'Grow from one seed and cut at the sphere.',
    'Sweep a ' + res + '³ grid from bottom to top.',
    'Cut the atlas and improve the boundary strip.',
    'Grow inward with uniform chart spacing.',
    'Shorter steps in tight bends, longer steps on flatter patches.',
    'Follow the bends from a single seed at the origin.',
    'Grow from the origin with equal chart spacing.',
  ][method]!
  el('compare').hidden = method < 3
  el('compare').textContent = method === 4 || method === 5 ? 'Use uniform' : 'Use adaptive'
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
  worker.onerror = e => {
    el('stats').textContent = e.message
  }
  worker.postMessage([method, res])
}
el('compare').onclick = () => {
  input('method').value = closed ? (methodId() === 5 ? '6' : '5') : methodId() === 4 ? '3' : '4'
  load()
}
el('method').onchange = el('level').onchange = load
load()
