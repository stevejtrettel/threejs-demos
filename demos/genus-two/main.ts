import '../_shared/equations/study.css'
import '../harmonic-map/style.css'
import './style.css'
import * as T from 'three-study/webgpu'
import { attribute, uniform, fract, smoothstep, abs, min, fwidth, color, mix } from 'three-study/tsl'
import { scene } from '../ddg/scene.ts'
import type { Result } from './worker.ts'
document.title = 'Genus two · Periods'
document.body.innerHTML = `<main>
<header><a href="../torus-lattice/">← Conformal tori</a><button id="why">The mathematics</button><a href="../chart-atlas/">Interactive atlas →</a></header>
<article><h1>Periods of a <em>double torus</em></h1><div class="tools">
<select id="shape" aria-label="Surface"><option value="0">Symmetric</option><option value="0.55">Sheared</option></select>
<select id="step" aria-label="Mesh spacing"><option>.095</option><option>.070</option><option selected>.050</option><option>.035</option></select></div></article>
<section><div><h3>Harmonic coordinates <span>Drag to rotate · Click to probe</span></h3>
<canvas aria-label="Surface"></canvas></div>
<div id="data"><h3>Period matrix Ω <span>Marked basis</span></h3>
<div id="matrix"></div>
<h3>Jacobian coordinates <span>Opposite edges identified</span></h3>
<div class="pairs">${[1, 2].map((n) => `<div><div class="plot"><canvas aria-label="Coordinate pair ${n}"></canvas><i></i></div><div class="read"></div></div>`).join('')}</div>
</div></section>
<div class="tools panel"><label>Grid<select id="grid"><option>Left · u₁, v₁</option><option>Right · u₂, v₂</option><option>Both angles · u₁, u₂</option><option>Both meridians · v₁, v₂</option></select></label>
<label><input type="checkbox" id="wire">Triangles</label><div id="guide">The same pink point appears in both projections. Each shows two of its four periodic coordinates.</div></div>
<div role="status"></div><dl></dl>
<dialog><form method="dialog"><button>Close</button></form><h2>Two sheets, three rims</h2>
<p>Set A = 1 − (x/1.35)² − (y/0.84)² and B, C = (x ± 0.62)² + y² − 0.31². Our equation is</p>
<p>(z − bxy)² (B + 0.34)(C + 0.34) = 0.32 ABC.</p>
<p>The two sheets meet along the ellipse and both inner circles. Doubling a disk with two holes gives Euler characteristic −2. The shear b = 0.55 changes the induced metric while preserving genus.</p>
<h2>Four periods</h2>
<p>Measure an angle around each hole and another around each tube. Unwrap the angles on each triangle and minimize the energy of each field while preserving its integer windings. The resulting four harmonic differentials integrate to u₁, u₂, v₁, v₂ modulo one.</p>
<p>We check their intersection pairing, then correct the energy matrix to be compatible with it. The displayed defect measures the discrepancy before correction. Compare mesh spacings to check convergence.</p>
<p>In genus two the Abel–Jacobi map takes values in a four-real-dimensional torus. Its complex coordinates are u + Ωv modulo integer shifts and columns of Ω. The two squares show the projected triangulation in real coordinate pairs. They can fold and overlap. Neither gives a global conformal chart. The off-diagonal entries couple the handles in this basis.</p></dialog></main>`
const el = (id: string) => document.getElementById(id)!
const select = (id: string) => el(id) as HTMLSelectElement
const status = document.querySelector('[role=status]')!
const plots = document.querySelectorAll<HTMLCanvasElement>('.plot canvas')
const mod = (x: number) => x - Math.floor(x)
let result: Result | undefined
const marker = new T.Mesh(
  new T.SphereGeometry(0.034, 24, 16),
  new T.MeshBasicNodeMaterial({ color: 0xff4689 }),
)
function probe(f: number, w: T.Vector3, p: T.Vector3) {
  marker.position.copy(p)
  const coord = (j: number) =>
    mod([0, 1, 2].reduce((a, i) => a + w.getComponent(i) * result!.coords[12 * f + 4 * i + j]!, 0))
  plots.forEach((canvas, j) => {
    const u = coord(j),
      v = coord(j + 2),
      dot = canvas.nextElementSibling as HTMLElement
    dot.style.left = u * 100 + '%'
    dot.style.bottom = v * 100 + '%'
    document.querySelectorAll('.read')[j]!.textContent =
      (j ? 'u₂, v₂' : 'u₁, v₁') + ' · ' + u.toFixed(3) + ', ' + v.toFixed(3)
  })
  viewer.render()
}
const viewer = await scene(document.querySelector('canvas')!, (_, f, p) => {
  if (!result) return
  const pos = viewer.mesh.geometry.getAttribute('position')
  const corner = (i: number) => new T.Vector3().fromBufferAttribute(pos, 3 * f + i)
  const w = T.Triangle.getBarycoord(p, corner(0), corner(1), corner(2), new T.Vector3())
  if (w) probe(f, w, p)
})
viewer.camera.position.set(0.25, -2.8, 6)
viewer.camera.lookAt(0, 0, 0)
viewer.world.add(marker)
marker.visible = false
const first = uniform(new T.Vector4(1, 0, 0, 0)),
  second = uniform(new T.Vector4(0, 0, 1, 0)),
  wire = uniform(0)
const q = attribute('periods', 'vec4')
const a = q.dot(first).mul(10),
  b = q.dot(second).mul(10)
function line(x: typeof a) {
  const width = fwidth(x)
  return smoothstep(0.18, 1, abs(fract(x.add(0.5)).sub(0.5)).div(width.max(0.00001)))
    .oneMinus()
    .mul(smoothstep(0.00001, 0.0002, width))
}
const bary = attribute('bary', 'vec3'),
  px = bary.div(fwidth(bary).max(0.00001))
const edges = smoothstep(0.1, 1, min(px.x, min(px.y, px.z))).oneMinus()
const base = mix(
  color('#284079'),
  color('#148b97'),
  a
    .mul(Math.PI * 0.2)
    .cos()
    .mul(0.5)
    .add(0.5),
)
viewer.mesh.material.colorNode = mix(
  mix(mix(base, color('#86ffdc'), line(a)), color('#ffe1a2'), line(b)),
  color('#081631'),
  edges.mul(wire),
)
// Draw translated copies of each lifted triangle that cross the square's seams.
function draw(canvas: HTMLCanvasElement, j: number) {
  const c = canvas.getContext('2d')!,
    N = (canvas.width = canvas.height = 640)
  c.setTransform(N, 0, 0, -N, 0, N)
  const coords = result!.coords
  c.strokeStyle = j ? '#ffd08299' : '#61f5dc99'
  c.lineWidth = 0.002
  c.beginPath()
  for (let i = j; i < coords.length; i += 12) {
    const u = [0, 4, 8].map((k) => coords[i + k]!),
      v = [0, 4, 8].map((k) => coords[i + k + 2]!)
    for (let x = Math.floor(Math.min(...u)); x <= Math.floor(Math.max(...u)); x++)
      for (let y = Math.floor(Math.min(...v)); y <= Math.floor(Math.max(...v)); y++) {
        c.moveTo(u[0]! - x, v[0]! - y)
        c.lineTo(u[1]! - x, v[1]! - y)
        c.lineTo(u[2]! - x, v[2]! - y)
        c.closePath()
      }
  }
  c.stroke()
}
let worker: Worker | undefined
function solve() {
  worker?.terminate()
  worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  status.textContent = 'Growing the surface and solving four harmonic fields…'
  el('data').style.opacity = '.4'
  worker.onerror = () => {
    status.textContent = 'Worker failed to load.'
  }
  worker.onmessage = ({ data }: MessageEvent<Result | string>) => {
    if (typeof data === 'string') {
      status.textContent = data
      return
    }
    result = data
    const { X, Y, mesh, closure, residual, defect } = data
    viewer.show(mesh, new Float64Array(mesh.x.length / 3), -1)
    viewer.mesh.geometry.setAttribute('periods', new T.Float32BufferAttribute(data.coords, 4))
    el('data').style.opacity = '1'
    status.textContent = ''
    el('matrix').innerHTML = X.flat()
      .map(
        (x, i) =>
          `<span>${x.toFixed(5)} ${Y.flat()[i]! < 0 ? '−' : '+'} <em>${Math.abs(Y.flat()[i]!).toFixed(5)}i</em></span>`,
      )
      .join('')
    document.querySelector('dl')!.innerHTML = Object.entries({
      Faces: mesh.faces.length / 3,
      'Euler χ': data.chi,
      Genus: data.genus,
      Closure: closure.toExponential(1),
      'Solve residual': residual.toExponential(1),
      'Hodge defect': defect.toExponential(2),
    })
      .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`)
      .join('')
    plots.forEach(draw)
    const pos = viewer.mesh.geometry.getAttribute('position')
    let k = 0
    for (let i = 1; i < pos.count; i++)
      if (pos.getZ(i) - 0.4 * pos.getY(i) > pos.getZ(k) - 0.4 * pos.getY(k)) k = i
    marker.visible = true
    probe(
      Math.floor(k / 3),
      new T.Vector3().setComponent(k % 3, 1),
      new T.Vector3().fromBufferAttribute(pos, k),
    )
  }
  worker.postMessage({ h: +select('step').value, bend: +select('shape').value })
}
el('why').onclick = () => document.querySelector('dialog')!.showModal()
select('shape').onchange = select('step').onchange = solve
select('grid').onchange = el('wire').onchange = () => {
  const indices = [
    [0, 2],
    [1, 3],
    [0, 1],
    [2, 3],
  ][select('grid').selectedIndex]!
  ;[first, second].forEach((v, i) => v.value.setScalar(0).setComponent(indices[i]!, 1))
  wire.value = (el('wire') as HTMLInputElement).checked ? 0.7 : 0
  viewer.render()
}
solve()
