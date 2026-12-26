import '../_shared/equations/study.css'
import '../ddg/style.css'
import '../adaptive-mesh/style.css'
import '../clebsch/style.css'
import './style.css'
import * as T from 'three-study/webgpu'
import { triangleMesh } from 'kit/mesh-fields'
import { meshView } from '../_shared/studies/mesh-view.ts'
import { surfaces, tau } from './geometry.ts'
import { colors, type Drawing, type Options } from './study.ts'
import type { prepare } from './worker.ts'
document.title = 'Paths on surfaces'
document.body.innerHTML = `<main><header><a href="../clebsch/">← Clebsch cubic</a><button id="why">The mathematics</button><a href="../ddg/">Discrete geometry →</a></header>
<div class="study"><aside>
<h1>Surface <em>paths</em></h1>
<select aria-label="Study" id="mode"><option>Geodesic fan</option><option>Principal lines</option><option>Asymptotic lines</option><option>Parallel transport</option><option>Exponential map</option><option>Equal arrivals</option><option>Cut network</option></select>
<select aria-label="Surface" id="surface">${surfaces.map(s => '<option>' + s.name + '</option>').join('')}</select>
<label id="travel"><span id="lengthName">Length</span><output id="lengthValue"></output><input id="length" type="range" min=".05" max="7" step=".01"></label>
<label id="heading">Heading <output id="angleValue"></output><input id="angle" type="range" min="0" max="360" value="18"></label>
<label id="number">Samples <output id="countValue"></output><input id="count" type="range" min="1" max="64" value="16"></label>
<div id="custom" hidden><label><input id="pick" type="checkbox"> Pick a path</label><div id="actions" hidden><button id="undo">Undo</button> <button id="close">Close path</button> <button id="reset">Reset</button></div></div>
<div id="arrival" hidden>
<select id="seed" aria-label="Crossing seed"></select>
<label>Along branch <output id="progress"></output><input id="along" type="range" min="0" max="100" value="50"></label>
<div id="junctions" hidden><select id="junction" aria-label="Triple meeting"></select><select id="child" aria-label="Continue pair"><option>Continue A + B</option><option>Continue A + C</option><option>Continue B + C</option></select><button id="meet">Show three arrivals</button></div>
</div>
<button id="flip" hidden>Opposite view</button>
<label id="option"><input type="checkbox" id="compare" checked> <span id="toggle"></span></label>
<label><input type="checkbox" id="wire"> Show mesh</label>
<label><input type="checkbox" id="ghost"> See through</label>
<div id="scale"></div><div id="range">Gaussian curvature · negative to positive</div>
<div id="stats" role="status"></div><dl id="counts"></dl>
<p id="note"></p><p id="hint">Click a face to move the source. Drag to orbit.</p>
</aside><canvas aria-label="Surface geometry"></canvas></div>
<dialog><form method="dialog"><button>Close</button></form><h2>From a smooth equation to a path</h2>
<p>A click selects a face. The smooth seed is its centroid projected onto F = 0. Let n = ∇F / |∇F|. We take S = Dn, the Hessian restricted to the tangent plane divided by |∇F|. Gaussian curvature is det S. The color scale is compressed separately on each surface.</p>
<p>Geodesics solve p″ = −n S(p′, p′) by fourth-order Runge–Kutta with position and velocity correction. The mesh comparison unfolds triangles from the unprojected centroid and stops at a vertex or rim. On the torus an independent Euler–Lagrange solve uses the metric (0.9 + 0.38 cos v)² du² + 0.38² dv².</p>
<p>Principal directions are eigenlines of S. Asymptotic directions solve S(v,v) = 0 where det S is negative. The tracer chooses a continuous sign, stopping near ambiguous directions and at the clip. The ellipsoid uses analytic umbilic locations and measures line index by winding twice the direction angle around each point.</p>
<p>Transport takes successive minimal rotations of the surface normal along a closed loop. The separate curvature integral uses polar coordinates with signed area J dr dθ. Compare angles modulo a full turn. The wavy loop varies the radial length by 18%. Pick a path projects short chords between successive face centers onto the surface. Only the polar loops have an area integral here.</p>
<p>J″ + KJ = 0 with J(0) = 0 and J′(0) = 1 measures the separation of nearby rays. A first positive zero marks a conjugate point. A wavefront may cross itself sooner. We look for a ray meeting an interpolated strip of other rays at the same time. Cyan points are estimates, not a certified cut locus. Increase the angular samples to check stability. The gold front can extend beyond the shortest paths.</p>
<p>Equal arrivals solves exp(a,t) = exp(b,t) in a local tangent plane. The angular derivative is J(n × v). The time derivative is the terminal velocity. A predictor follows the null direction and Newton corrects in a transverse plane. The endpoint gap checks the full three-dimensional separation. Search length limits the common travel time. Different seeds may trace the same curve.</p>
<p>Violet dots indicate meetings of at least three distinct headings. Choose another pair to follow its branch. Pink dots are first conjugate points. A solid pink path is a shorter route found by shooting. Missing such a route does not prove minimality. A small residual measures agreement for the numerical flow.</p>
<p>Cut network tries every sampled seed within a work budget. A triple meeting puts all three pairs at the front of the queue. The difference of final velocities predicts which side of each pair loses to the third path. Orange points mark open ends, including merging headings, clipping and search limits. Pink extensions failed a local or sampled shortest-path check.</p>
<p>Clebsch curves stop at the last sample inside the clipping sphere. The gyroid is the radially confined trigonometric surface from Gyroid Garden.</p></dialog></main>`
const el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement
const index = (id: string) => (el(id) as HTMLSelectElement).selectedIndex
const mode = () => index('mode'),
  id = () => index('surface')
el('why').onclick = () => document.querySelector('dialog')!.showModal()
type Data = Pick<ReturnType<typeof prepare>, 'mesh' | 'scalar' | 'face' | 'negative'>
let data: Data | undefined,
  face = 0,
  worker: Worker,
  busy = false,
  pending = false
let anchors: number[] = []
let showHit = false
function resetBranch() {
  el('arrival').hidden = true
  el('seed').replaceChildren()
  input('junction').replaceChildren()
  input('child').value = 'Continue A + B'
  input('along').value = '50'
  el('junctions').hidden = true
  showHit = false
}
const viewer = await meshView(document.querySelector('canvas')!, ({ face: i }) => {
  if (data) {
    if (input('pick').checked) {
      if (anchors.length > 1 && anchors.at(-1) === face) return
      if (i !== anchors.at(-1)) anchors.push(i)
    } else {
      face = i
      resetBranch()
    }
    request()
  }
})
const shared = new T.MeshBasicNodeMaterial({ color: 0xffffff })
const group = new T.Group()
viewer.world.add(group)
function clear() {
  for (const child of group.children) {
    const obj = child as T.InstancedMesh
    obj.geometry.dispose()
    obj.dispose()
  }
  group.clear()
}
function draw(d: Drawing) {
  clear()
  const bars = new T.InstancedMesh(
    new T.CylinderGeometry(1, 1, 1, 7),
    shared,
    d.paths.reduce((n, p) => n + p.points.length - 1, 0),
  )
  const dots = new T.InstancedMesh(new T.SphereGeometry(1, 16, 12), shared, d.dots.length)
  const obj = new T.Object3D(),
    axis = new T.Vector3(0, 1, 0)
  let k = 0
  for (const { points, color, width } of d.paths) {
    const ink = new T.Color(colors[color]!)
    for (let i = 1; i < points.length; i++) {
      const a = new T.Vector3().fromArray(points[i - 1]!),
        b = new T.Vector3().fromArray(points[i]!)
      const length = a.distanceTo(b)
      if (length < 1e-9) continue
      obj.position.copy(a).lerp(b, 0.5)
      obj.scale.set(width, length + width * 0.16, width)
      obj.quaternion.setFromUnitVectors(axis, b.sub(a).normalize())
      obj.updateMatrix()
      bars.setMatrixAt(k, obj.matrix)
      bars.setColorAt(k++, ink)
    }
  }
  bars.count = k
  obj.quaternion.identity()
  d.dots.forEach(({ p, color, size }, i) => {
    obj.position.fromArray(p)
    obj.scale.setScalar(size)
    obj.updateMatrix()
    dots.setMatrixAt(i, obj.matrix)
    dots.setColorAt(i, new T.Color(colors[color]!))
  })
  if (k) group.add(bars)
  else {
    bars.geometry.dispose()
    bars.dispose()
  }
  group.add(dots)
  el('stats').textContent =
    surfaces[id()]!.name + ' · ' + (data!.mesh.faces.length / 3).toLocaleString() + ' faces'
  el('counts').innerHTML = Object.entries(d.stats)
    .map(([a, b]) => '<dt>' + a + '</dt><dd>' + b + '</dd>')
    .join('')
  if (mode() === 5) {
    const a = d.arrival
    el('arrival').hidden = !a?.seeds.length
    if (a && a.seeds.length) {
      const seed = el('seed') as HTMLSelectElement
      seed.replaceChildren(
        ...a.seeds.map(
          (t, i) => new Option('Seed ' + (i + 1) + ' · t ≈ ' + t.toFixed(3), String(i)),
        ),
      )
      seed.selectedIndex = a.index
      const j = el('junction') as HTMLSelectElement
      const before = j.selectedIndex
      j.replaceChildren(
        ...Array.from(
          { length: a.hits },
          (_, i) => new Option('Triple meeting ' + (i + 1), String(i)),
        ),
      )
      j.selectedIndex = Math.max(0, before)
      el('junctions').hidden = !a.hits
    }
  }
  el('note').textContent = d.note
  viewer.render()
}
function request() {
  const length = input('length').valueAsNumber,
    count = input('count').valueAsNumber,
    angle = input('angle').valueAsNumber
  el('lengthValue').textContent = length.toFixed(2)
  el('angleValue').textContent = angle + '°'
  el('countValue').textContent = String(count)
  el('progress').textContent = showHit ? 'Meeting' : input('along').value + '%'
  if (!data) return
  if (busy) {
    pending = true
    return
  }
  busy = true
  el('stats').textContent = 'Tracing…'
  worker.postMessage({
    ...(input('pick').checked ? { anchors } : {}),
    length,
    angle: (angle * tau) / 360,
    face,
    mode: mode(),
    seed: Math.max(0, index('seed')),
    position: input('along').valueAsNumber / 100,
    junction: Math.max(0, index('junction')),
    child: index('child'),
    showHit,
    count,
    compare: input('compare').checked,
  } satisfies Options)
}
function preset() {
  const i = mode(),
    j = id()
  el('custom').hidden = i !== 3
  el('flip').hidden = i < 4
  resetBranch()
  el('arrival').hidden = true
  input('pick').checked = false
  el('actions').hidden = true
  el('travel').hidden = el('option').hidden = false
  el('heading').hidden = i !== 0 && i !== 4
  el('number').hidden = i === 3 || i === 5
  el('lengthName').textContent = [
    'Length',
    'Each direction',
    'Each direction',
    'Loop radius',
    'Front radius',
    'Search length',
    'Search length',
  ][i]!
  el('toggle').textContent = [
    'Compare mesh path',
    'Both families',
    'Both families',
    'Wavy loop',
    'Estimate cut points',
    'Show conjugate points',
    'Show rejected extensions',
  ][i]!
  input('compare').checked = i !== 6
  input('count').min = i === 6 ? '48' : i === 4 ? '24' : '1'
  input('count').max = i === 6 ? '192' : i === 4 ? '128' : '48'
  input('count').value = String([16, 20, 24, 1, 72, 64, 96][i])
  input('length').max = String(i === 3 ? [1, 2.5, 1, 0.45, 0.25][j] : [7, 6.2, 6, 3, 2.5][j])
  input('length').value = String(
    (i >= 5
      ? [4, 3.5, 4, i === 6 ? 2 : 1.75, 1.1]
      : i === 3
        ? [0.35, 0.85, 0.6, 0.11, 0.09]
        : i === 4
          ? [3.4, 3.45, 3.6, 0.7, 0.65]
          : i === 0
            ? [2.9, 2.5, 2.7, 0.85, 0.8]
            : [1.55, 1, 1.55, 0.55, 0.45])[j],
  )
  if (data) face = i === 2 ? data.negative : data.face
  request()
}
function load() {
  worker?.terminate()
  busy = pending = false
  data = undefined
  clear()
  viewer.mesh.visible = false
  viewer.render()
  el('stats').textContent = 'Building surface…'
  el('counts').textContent = el('note').textContent = ''
  preset()
  const w = (worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }))
  w.onerror = e => {
    busy = false
    el('stats').textContent = e.message
  }
  w.onmessage = ({ data: result }: MessageEvent<Data | Drawing | string>) => {
    if (w !== worker) return
    busy = false
    if (pending) {
      pending = false
      request()
      return
    }
    if (typeof result === 'string') {
      el('stats').textContent = result
      el('counts').textContent = ''
      el('note').textContent = 'Try a smaller step or undo the last waypoint.'
      clear()
      viewer.render()
      return
    }
    if ('mesh' in result) {
      data = result
      face = mode() === 2 ? data.negative : data.face
      anchors = [face]
      viewer.show(triangleMesh(data.mesh), { vertex: { scalar: data.scalar } })
      viewer.style({ edges: input('wire').checked })
      request()
    } else draw(result)
  }
  w.postMessage({ id: id() })
}
input('along').oninput = () => {
  showHit = false
  request()
}
el('seed').onchange = () => {
  input('junction').replaceChildren()
  input('child').value = 'Continue A + B'
  input('along').value = '50'
  showHit = false
  request()
}
el('junction').onchange = el('meet').onclick = () => {
  showHit = true
  request()
}
el('child').onchange = () => {
  showHit = false
  input('along').value = '50'
  request()
}
el('flip').onclick = () => {
  viewer.camera.position.negate()
  viewer.camera.lookAt(0, 0, 0)
  viewer.render()
}
input('pick').onchange = () => {
  anchors = [face]
  el('actions').hidden = !input('pick').checked
  el('travel').hidden = el('option').hidden = input('pick').checked
  request()
}
el('undo').onclick = () => {
  if (anchors.length > 1) anchors.pop()
  request()
}
el('close').onclick = () => {
  if (anchors.length >= 3 && anchors.at(-1) !== face) anchors.push(face)
  request()
}
el('reset').onclick = () => {
  anchors = [face]
  request()
}
const query = new URLSearchParams(location.search)
const choices = ['fan', 'principal', 'asymptotic', 'transport', 'exp', 'arrivals', 'network']
const names = ['torus', 'sphere', 'ellipsoid', 'clebsch', 'gyroid']
for (const [key, list] of [
  ['mode', choices],
  ['surface', names],
] as const) {
  const i = list.indexOf(query.get(key) ?? '')
  if (i >= 0) (el(key) as HTMLSelectElement).selectedIndex = i
}
function updateLink() {
  const url = new URL(location.href)
  url.searchParams.set('surface', names[id()]!)
  url.searchParams.set('mode', choices[mode()]!)
  history.replaceState(null, '', url)
}
el('surface').onchange = () => {
  updateLink()
  load()
}
el('mode').onchange = () => {
  updateLink()
  preset()
}
for (const key of ['length', 'angle', 'count', 'compare'])
  input(key).oninput = () => {
    if (mode() === 5 && key === 'length') resetBranch()
    request()
  }
input('ghost').onchange = () => {
  const ghost = input('ghost').checked
  const material = viewer.mesh.material
  material.transparent = ghost
  material.depthWrite = !ghost
  material.opacity = ghost ? 0.21 : 1
  material.needsUpdate = true
  viewer.render()
}
input('wire').onchange = () => viewer.style({ edges: input('wire').checked })
load()
