import '../_shared/equations/study.css'
import '../ddg/style.css'
import './style.css'
import * as T from 'three-study/webgpu'
import { triangleMesh, type MeshPoint } from 'kit/mesh-fields'
import { meshView } from '../_shared/studies/mesh-view.ts'
import { Topology, twin, edge } from './topology.ts'
import { example, edit } from './examples.ts'
import { adjacency, distances } from './operators.ts'
import type { Mesh } from '../ddg/mesh.ts'

document.title = 'Half-edge lab'
document.body.innerHTML = `<main>
<header><a href="../intrinsic-mesh/">← Intrinsic meshes</a><button id="why">The mathematics</button><a href="../adaptive-mesh/">Adaptive mesh →</a></header>
<div class="study"><aside><h1>Half-edge <em>lab</em></h1>
<div class="tools"><select id="view" aria-label="Surface"><option>Cut torus</option><option>Torus</option><option>Icosphere</option><option>Cylinder</option></select><button id="reset">Reset</button></div>
<div id="counts"></div>
<div class="focus"><strong id="active"></strong><div id="desc"></div>
<div class="buttons"><button id="prev">Prev</button><button id="next">Next</button><button id="twin">Twin</button><button id="rotate">Rotate</button></div></div>
<div class="buttons"><button id="boundary">Boundary</button><button id="ring">Show fan</button></div>
<div class="buttons"><button id="flip">Flip</button><button id="split">Split</button><button id="collapse">Collapse</button><button id="undo">Undo</button></div>
<label><input type="checkbox" id="warp"> Deform embedding</label>
<div id="result" role="status"></div>
<div id="stats"></div>
<p id="hint">Click near an edge. Gold points from tail to head. Pink marks its twin and mint traces the boundaries.</p>
</aside><canvas aria-label="Oriented halfedges on a triangle mesh"></canvas></div>
<dialog><form method="dialog"><button>Close</button></form>
<h2>One edge, two directions</h2>
<p>Each pair occupies consecutive slots. Twin toggles the low bit. Next and Prev circulate around a face or an exterior loop. Rotate takes Twin then Next, preserving the tail vertex. Show fan highlights its outgoing halfedges.</p>
<p>Boundary visits successive exterior loops. Each exterior halfedge has a twin, a successor and a predecessor. Exterior cycles have negative face codes and contribute no triangles to V − E + F.</p>
<p>Flip changes the diagonal in the current 3D embedding. Split inserts a midpoint. Collapse removes the tail and keeps the head after checking the vertex links. Local normal checks reject folds in the base embedding. They cannot detect distant collisions. Undo rebuilds the mesh and can renumber halfedges.</p>
<p>Deform changes only the drawing coordinates and metric. The numerical view retains the same compressed adjacency. Connectivity changes rebuild it. The storage figure counts allocated topology buffers, excluding coordinates, history and numerical data.</p></dialog></main>`
const el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement
const button = (id: string) => el(id) as HTMLButtonElement
const shape = () => (el('view') as HTMLSelectElement).selectedIndex
let m: Topology,
  data: Mesh,
  shown: Mesh,
  h = 0,
  fan = false
let pattern: ReturnType<typeof adjacency>
let viewer: Awaited<ReturnType<typeof meshView>>
const history: { mesh: Mesh; a: number; b: number }[] = []
const layer = new T.Group()
const mint = new T.MeshBasicNodeMaterial({ color: 0x60e9c2 })
const gold = new T.MeshBasicNodeMaterial({ color: 0xffca54 })
const rose = new T.MeshBasicNodeMaterial({ color: 0xff7096 })
const pale = new T.MeshBasicNodeMaterial({ color: 0xb1dcff })
const cylinder = new T.CylinderGeometry(1, 1, 1, 10),
  cone = new T.ConeGeometry(1, 1, 12)
const up = new T.Vector3(0, 1, 0)
function point(i: number) {
  return new T.Vector3().fromArray(shown.x, 3 * i)
}
function segment(a: T.Vector3, b: T.Vector3, r: number, material: typeof gold, tip = false) {
  const d = b.clone().sub(a)
  const mesh = new T.Mesh(tip ? cone : cylinder, material)
  mesh.position.lerpVectors(a, b, 0.5)
  mesh.scale.set(r, d.length(), r)
  mesh.quaternion.setFromUnitVectors(up, d.normalize())
  layer.add(mesh)
}
function arrow(k: number, material: typeof gold) {
  const a = point(m.tail[k]!),
    b = point(m.head(k))
  const f = m.exterior(k) ? twin(k) : k
  const c = point(m.tail[m.prev[f]!]!)
  const offset = c
    .sub(a)
    .addScaledVector(b.clone().sub(a), -0.5)
    .multiplyScalar(m.exterior(k) ? -0.14 : 0.14)
  a.add(offset)
  b.add(offset)
  const size = Math.min(0.014, 0.05 * a.distanceTo(b))
  const base = a.clone().lerp(b, 0.1),
    head = a.clone().lerp(b, 0.68),
    tip = a.clone().lerp(b, 0.94)
  segment(base, head, size, material)
  segment(head, tip, 2.8 * size, material, true)
}
function draw() {
  layer.clear()
  for (const first of m.boundary)
    for (const k of m.cycle(first)) segment(point(m.tail[k]!), point(m.head(k)), 0.009, mint)
  const ring = Array.from(m.ring(m.tail[h]!))
  if (fan) for (const k of ring) if (k !== h) arrow(k, pale)
  arrow(twin(h), rose)
  arrow(h, gold)
  const face = m.face[h]!
  el('active').textContent = 'h ' + h + '    ·    ' + m.tail[h] + ' → ' + m.head(h)
  el('desc').textContent =
    'Edge ' +
    edge(h) +
    '  ·  ' +
    (face < 0 ? 'Loop ' + -face : 'Face ' + face) +
    '  ·  Valence ' +
    ring.length
  button('ring').textContent = fan ? 'Hide fan' : 'Show fan'
  button('boundary').disabled = !m.boundary.length
  button('undo').disabled = !history.length
  button('flip').disabled = m.exterior(h) || m.exterior(twin(h))
  el('counts').textContent = m.V + ' vertices   ·   ' + m.E + ' edges   ·   ' + m.F + ' faces'
  viewer.style({ edges: true })
}
function geometry() {
  const x = input('warp').checked
    ? data.x.map((v, i) => (i % 3 === 2 ? 1.3 * v + 0.15 * Math.sin(4 * data.x[i - 2]!) : v))
    : data.x
  shown = { x, faces: data.faces }
  const metric = pattern.metric(distances(m, x))
  const area = metric.mass.reduce((a, b) => a + b, 0)
  el('stats').textContent =
    'χ = ' +
    m.chi +
    '   ·   ' +
    m.boundary.length +
    ' boundary loops   ·   area ' +
    area.toFixed(3) +
    '   ·   ' +
    (m.bytes / 1024).toFixed(1) +
    ' KiB'
  const scalar = metric.mass.map((_, i) => 0.19 + 0.14 * (1 + x[3 * i + 2]!))
  viewer.show(triangleMesh(shown), { vertex: { scalar } })
  draw()
}
function load(mesh: Mesh, a?: number, b?: number) {
  data = mesh
  m = new Topology(data.x.length / 3, data.faces)
  pattern = adjacency(m)
  h = a !== undefined && b !== undefined ? m.find(a, b) : m.first[Math.floor(m.F * 0.72)]!
  if (a === undefined && shape() === 0) h = m.find(14 * 8 + 1, 15 * 8 + 2)
  el('result').textContent = ''
  geometry()
}
function reset() {
  if (!viewer) return
  history.length = 0
  fan = false
  input('warp').checked = false
  load(example(shape()))
}
function select(k: number) {
  el('result').textContent = ''
  h = k
  draw()
}
function pick(at: MeshPoint) {
  const p = new T.Vector3(...at.mesh.position(at))
  let dist = Infinity,
    chosen = h
  for (const k of m.cycle(m.first[at.face]!)) {
    const line = new T.Line3(point(m.tail[k]!), point(m.head(k)))
    const d = line.closestPointToPoint(p, true, new T.Vector3()).distanceToSquared(p)
    if (d < dist) {
      dist = d
      chosen = k
    }
  }
  select(chosen)
}
el('view').onchange = el('reset').onclick = reset
el('warp').onchange = geometry
el('ring').onclick = () => {
  fan = !fan
  draw()
}
el('next').onclick = () => select(m.next[h]!)
el('prev').onclick = () => select(m.prev[h]!)
el('twin').onclick = () => select(twin(h))
el('rotate').onclick = () => select(m.rotate(h))
el('boundary').onclick = () => select(m.boundary[m.exterior(h) ? -m.face[h]! % m.boundary.length : 0]!)
el('undo').onclick = () => {
  const prev = history.pop()
  if (prev) load(prev.mesh, prev.a, prev.b)
}
for (const op of ['flip', 'split', 'collapse'])
  el(op).onclick = () => {
    const prev = { mesh: data, a: m.tail[h]!, b: m.head(h) }
    const before = m,
      version = m.version
    try {
      const next = edit(data, m, h, op)
      m = next.m
      h = next.h
      m.validate()
      data = { x: next.x, faces: m.indices() }
      pattern = adjacency(m)
      geometry()
      history.push(prev)
      button('undo').disabled = false
      el('result').textContent =
        op === 'collapse' ? 'Local contraction verified.' : 'Local edit verified.'
    } catch (error) {
      if (m !== before || m.version !== version) load(prev.mesh, prev.a, prev.b)
      el('result').textContent = (error as Error).message
    }
  }
el('why').onclick = () => document.querySelector('dialog')!.showModal()
meshView(document.querySelector('canvas')!, pick)
  .then((v) => {
    viewer = v
    viewer.world.add(layer)
    reset()
  })
  .catch((e) => (el('result').textContent = String(e)))
