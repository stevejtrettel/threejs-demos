import '../_shared/equations/study.css'
import '../harmonic-map/style.css'
import './style.css'
import * as T from 'three-study/webgpu'
import { scene } from '../ddg/scene.ts'
import { basis, developFlat, fiber, trace, connection, fixed, type Basis } from './forms.ts'
import { type P, add, scale } from './hyperbolic.ts'
import { canonical, development, tiling, radius } from './plots.ts'
import type { Study } from './worker.ts'

document.title = 'Genus two · Differentials'
document.body.innerHTML = `<main>
<header><a href="../genus-two/">← Period matrix</a><button id="math">The mathematics</button><a href="../chart-atlas/">Interactive atlas →</a></header>
<article><h1>One surface, <em>two geometries</em></h1>
<div class="tools"><select id="mode" aria-label="Geometry"><option>Translation surface</option><option>Hyperbolic disk</option></select>
<select id="shape" aria-label="Surface"><option value="0">Symmetric</option><option value=".55">Sheared</option></select>
<select id="step" aria-label="Mesh spacing"><option>.070</option><option>.050</option><option>.035</option></select></div></article>
<section>
<div><h3 id="field">Flat scale |ω|</h3><canvas aria-label="Surface"></canvas><p>Drag to rotate · Click to move the probe</p></div>
<div><h3 id="plane">Cut development</h3><canvas aria-label="Development"></canvas><p id="legend"></p></div>
<div><h3>Canonical map <span>Drag t</span></h3><canvas aria-label="Canonical plane"></canvas><p id="parameter"></p></div>
</section>
<div class="panel tools"><div class="tools" id="flow"><label>Direction <input id="angle" type="range" min="0" max="180" step=".5" value="18"><output></output></label>
<label>Length <input id="distance" type="range" min=".1" max="12" value="2.4" step=".1"></label>
<label><input type="checkbox" id="leaves" checked>Foliations</label></div>
<button id="reset">t = 0</button><button id="roots">Six branch values</button></div>
<div role="status"></div><dl></dl><div id="guide"></div>
<dialog id="explain"><form method="dialog"><button>Close</button></form>
<h2>Translation surface</h2>
<p>From the marked periods Ω form ω = du + Ω dv. Set N = ω₁ + iω₂ and D = ω₁ − iω₂. Drag t to vary (N − tD) / √(1 + |t|²). Its integral is a flat coordinate away from zeros. Color shows relative length scale, from violet to gold. Each mesh edge carries a complex increment. Developing along a dual spanning tree leaves cuts with translation transitions. Pieces can overlap.</p>
<p>Gold and ivory follow perpendicular straight lines in this flat coordinate. Shorter strokes sample the same foliations. They stop at folds or ambiguous vertices. Simple zeros have cone angle 4π. A double zero has angle 6π. The pink segment, when available, joins two discrete cones with no interior singularity. We search only a finite set of lifts.</p>
<h2>Canonical map</h2>
<p>Pink dots estimate the zeros by solving N/D = t. We project the face derivatives onto their complex-linear parts, average the ratio on the Riemann sphere at vertices, and intersect the resulting triangles with the target ray. Near branch points, this approximation can give extra or missing hits. Red marks inverted flat triangles. The CR ratio compares the anti-complex-linear and complex-linear parts in the original mesh metric.</p>
<p>The half-turn (x,y,z) ↦ (x,−y,−z) is an orientation-preserving isometry with six fixed points. Riemann–Hurwitz gives a sphere quotient. Gold marks the six estimated branch values. The two small circles magnify the closest pairs. Some lie very close together. Open the table to select one.</p>
<h2>Hyperbolic disk</h2>
<p>Independently solve sinh(ℓᵢⱼ/2) = exp((uᵢ + uⱼ)/2) Lᵢⱼ/2 for angle sums 2π, starting from Euclidean chord lengths L. Color shows the vertex factors u. Develop triangles in the disk, recover isometries from the cuts and clip a Dirichlet cell in Klein coordinates. Its area should be 4π. The disk shows a finite patch of copies. Click a face to see lifts of its probe, interpolated in disk coordinates. Changing t only moves the zeros in this view.</p></dialog>
<dialog id="table"><form method="dialog"><button>Close</button></form><h2>The double cover</h2>
<p>In the coordinate X = N/D, the estimated curve is Y² = ∏ (X − aⱼ). Select a row to highlight its fixed point. Each aⱼ uses the nearest mesh vertex, so the last digits are mesh dependent.</p><div id="values"></div></dialog></main>`
const el = (id: string) => document.getElementById(id)!
const control = (id: string) => el(id) as HTMLInputElement
const status = document.querySelector('[role=status]')!
const canvases = document.querySelectorAll('canvas'),
  mapCanvas = canvases[2]!
const complex = ([x, y]: P) => x.toFixed(5) + (y < 0 ? ' − ' : ' + ') + Math.abs(y).toFixed(5) + 'i'
let study: Study | undefined,
  b: Basis | undefined,
  target: P = [0, 0],
  branch = -1
let face = 0,
  weights = [0.31, 0.33, 0.36]
const view = await scene(canvases[0]!, (_, f, p) => {
  if (!b) return
  const pos = view.mesh.geometry.getAttribute('position')
  const corner = (j: number) => new T.Vector3().fromBufferAttribute(pos, 3 * f + j)
  const w = T.Triangle.getBarycoord(p, corner(0), corner(1), corner(2), new T.Vector3())
  if (!w) return
  face = f
  weights = w.toArray()
  update()
})
view.camera.position.set(0.3, -2.5, 6)
view.camera.lookAt(0, 0, 0)
const overlay = new T.Group()
view.world.add(overlay)
const sphere = new T.SphereGeometry(1, 16, 12)
const paints = new Map<number, T.MeshBasicNodeMaterial>()
function mark(p: number[], color: number, r: number) {
  if (!paints.has(color)) paints.set(color, new T.MeshBasicNodeMaterial({ color }))
  const obj = new T.Mesh(sphere, paints.get(color)!)
  obj.position.fromArray(p)
  obj.scale.setScalar(r)
  overlay.add(obj)
}
function stroke(points: number[][], color: number, thickness = 0) {
  if (points.length < 2) return
  const pts = points.map((p) => new T.Vector3().fromArray(p))
  if (thickness) {
    // Preserve every crossing, including short segments near a cone.
    const path = new (class extends T.Curve<T.Vector3> {
      constructor() {
        super()
      }
      override getPoint(t: number, out = new T.Vector3()) {
        const x = t * (pts.length - 1),
          i = Math.min(pts.length - 2, Math.floor(x))
        return out.lerpVectors(pts[i]!, pts[i + 1]!, x - i)
      }
      override getPointAt(t: number, out = new T.Vector3()) {
        return this.getPoint(t, out)
      }
      override getTangentAt(t: number, out = new T.Vector3()) {
        return this.getTangent(t, out)
      }
    })()
    const tube = new T.TubeGeometry(path, pts.length - 1, 5e-3 * thickness, 5, false)
    overlay.add(new T.Mesh(tube, new T.MeshBasicNodeMaterial({ color })))
  } else {
    const mat = new T.LineBasicNodeMaterial({ color, transparent: true, opacity: 0.7 })
    overlay.add(new T.Line(new T.BufferGeometry().setFromPoints(pts), mat))
  }
}
function stats(entries: Record<string, string | number>) {
  document.querySelector('dl')!.innerHTML = Object.entries(entries)
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`)
    .join('')
}
let scheduled = false
function schedule() {
  if (scheduled) return
  scheduled = true
  requestAnimationFrame(() => {
    scheduled = false
    update()
  })
}
function update() {
  if (!b || !study) return
  for (const obj of overlay.children)
    if (obj instanceof T.Mesh || obj instanceof T.Line) {
      if (obj.geometry !== sphere) {
        obj.geometry.dispose()
        obj.material.dispose()
      }
    }
  overlay.clear()
  const { top: t, mesh } = b
  const hyper = (el('mode') as HTMLSelectElement).selectedIndex === 1
  el('flow').hidden = hyper
  const hits = fiber(b, target)
  if (branch >= 0) mark([fixed[branch]!, 0, 0], 0xffbf56, 0.052)
  else hits.forEach((hit) => mark(hit.position, 0xff3877, 0.044))
  canonical(mapCanvas, b, target)
  el('parameter').textContent = 't = ' + complex(target)
  const h = t.first[face]!,
    corners = [h, t.next[h]!, t.prev[h]!]
  const probe = [0, 1, 2].map((j) =>
    corners.reduce((s, e, k) => s + weights[k]! * mesh.x[3 * t.tail[e]! + j]!, 0),
  )
  mark(probe, 0xffffff, 0.025)
  const start = (z: P[]) => corners.reduce<P>((s, e, k) => add(s, scale(z[e]!, weights[k]!)), [0, 0])
  let field: Float64Array
  if (hyper) {
    field = study.u
    el('field').textContent = 'Log scale u'
    el('plane').textContent = 'Dirichlet polygon'
    el('legend').textContent = 'Gold cell · Pink lifts of the probe'
    tiling(canvases[1]!, study.disk, start(study.disk.z))
    stats({
      'Newton steps': study.steps,
      'Angle residual': study.norm.toExponential(1),
      'Cell sides': study.disk.polygon.length,
      'Area / π': (study.disk.area / Math.PI).toFixed(8),
      'Seam motions': study.disk.generators.length,
    })
    el('guide').textContent =
      'The hyperbolic metric depends on the surface alone. Changing t moves the zeros while the tiling stays fixed.'
  } else {
    const flat = developFlat(b, target)
    field = flat.scale
    const angle = (+control('angle').value * Math.PI) / 180
    document.querySelector('output')!.textContent = control('angle').value + '°'
    const paths = [0, 1].map((i) =>
      trace(b!, flat, h, start(flat.z), angle + (i * Math.PI) / 2, +control('distance').value),
    )
    const saddle = connection(b, flat)
    el('field').textContent = 'Flat scale |ω|'
    el('plane').textContent = 'Cut development'
    el('legend').textContent = saddle
      ? 'Pink saddle connection · Cyan cuts'
      : 'Cyan cuts · Overlaps allowed'
    if (control('leaves').checked)
      for (let i = 0; i < 80; i++) {
        const k = t.first[Math.floor((i * t.F) / 80)]!,
          p = scale(add(flat.z[k]!, add(flat.z[t.next[k]!]!, flat.z[t.prev[k]!]!)), 1 / 3)
        const a = angle + ((i % 2) * Math.PI) / 2
        for (const theta of [a, a + Math.PI])
          stroke(trace(b, flat, k, p, theta, 0.08).points, i % 2 ? 0xd8fff6 : 0xffc55c)
      }
    paths.forEach((p, i) => stroke(p.points, i ? 0xfff5d4 : 0xffa023, 1.5))
    if (saddle) stroke(saddle.points, 0xff468b, 2)
    for (const e of t.first) {
      const [x, y] = flat.step[e]!,
        [a, c] = flat.step[t.next[e]!]!
      if (x * c - y * a <= 0)
        mark(
          [0, 1, 2].map((j) =>
            [e, t.next[e]!, t.prev[e]!].reduce((s, k) => s + mesh.x[3 * t.tail[k]! + j]! / 3, 0),
          ),
          0xff2211,
          0.023,
        )
    }
    development(canvases[1]!, b, flat, paths, saddle)
    stats({
      'Fiber hits': hits.length,
      'Signed degree': hits.reduce((s, x) => s + x.sign, 0),
      'Verified cones': flat.cones.length,
      'Folded faces': flat.flipped,
      'CR ratio': b.cr.toFixed(4),
      'Saddle length': saddle?.travel.toFixed(4) ?? '—',
    })
    el('guide').textContent =
      (branch >= 0 ? 'Gold marks a predicted double zero. ' : 'Pink marks estimated zeros. ') +
      (flat.flipped ? 'Red marks folds near singularities. ' : '') +
      (hits.length !== 2 ? 'Fiber unresolved near branching. ' : '') +
      'Gold and ivory trajectories stop at ' +
      paths.map((p) => p.stop).join(' / ') +
      '.'
  }
  const lo = Math.min(...field),
    hi = Math.max(...field)
  view.show(
    mesh,
    field.map((v) => (v - lo) / (hi - lo)),
    -1,
  )
  view.render()
}
let worker: Worker | undefined
function solve() {
  worker?.terminate()
  worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  status.textContent = 'Solving periods and hyperbolic curvature…'
  el('roots').setAttribute('disabled', '')
  worker.onerror = () => (status.textContent = 'Could not load the solver.')
  worker.onmessage = ({ data }: MessageEvent<Study | string>) => {
    if (typeof data === 'string') {
      status.textContent = data
      return
    }
    study = data
    b = basis(data)
    face = 0
    branch = -1
    let max = -Infinity
    for (let i = 0; i < b.top.F; i++) {
      const j = data.mesh.faces[i * 3]! * 3,
        x = data.mesh.x[j]!,
        y = data.mesh.x[j + 1]!,
        z = data.mesh.x[j + 2]!
      const score = z - 0.38 * y - 0.4 * (x + 0.5) ** 2
      if (score > max) {
        max = score
        face = i
      }
    }
    weights = [0.31, 0.33, 0.36]
    el('values').replaceChildren()
    b.branch.forEach((p, i) => {
      const button = document.createElement('button')
      button.textContent = 'x = ' + fixed[i]!.toFixed(2) + '     →     ' + complex(p)
      button.onclick = () => {
        target = p
        branch = i
        ;(el('table') as HTMLDialogElement).close()
        update()
      }
      el('values').append(button)
    })
    el('roots').removeAttribute('disabled')
    status.textContent = ''
    update()
  }
  worker.postMessage({ h: +control('step').value, bend: +control('shape').value })
}
el('math').onclick = () => (el('explain') as HTMLDialogElement).showModal()
el('roots').onclick = () => (el('table') as HTMLDialogElement).showModal()
el('mode').onchange = el('leaves').onchange = el('angle').oninput = el('distance').oninput = schedule
el('shape').onchange = el('step').onchange = solve
el('reset').onclick = () => {
  target = [0, 0]
  branch = -1
  update()
}
function drag(e: PointerEvent) {
  const r = mapCanvas.getBoundingClientRect()
  const v = (x: number) => radius * Math.max(-1, Math.min(1, x * 2 - 1))
  target = [v((e.clientX - r.left) / r.width), -v((e.clientY - r.top) / r.height)]
  branch = -1
  schedule()
}
mapCanvas.onpointerdown = (e) => {
  mapCanvas.setPointerCapture(e.pointerId)
  drag(e)
}
mapCanvas.onpointermove = (e) => {
  if (mapCanvas.hasPointerCapture(e.pointerId)) drag(e)
}
solve()
