import '../_shared/equations/study.css'
import './style.css'
import { chartPoint } from './model.ts'
import { view, grid, wire } from './view.ts'
import type { Result } from './worker.ts'

document.title = 'Harmonic maps'
document.body.innerHTML = `<main>
<header><a href="../surface-charts/">← Surface charts</a><button id="why">The mathematics</button><a href="../ddg/">Discrete geometry →</a></header>
<article><h1>Harmonic <em>maps</em></h1><div class="tools">
<select id="shape" aria-label="Surface"><option value="cap">Hemisphere</option><option value="saddle">Saddle</option><option value="waves">Rippled disk</option><option value="plane">Flat disk</option></select>
<select id="weights" aria-label="Weights"><option>Cotangent weights</option><option>Uniform weights</option></select>
<select id="rings" aria-label="Resolution"><option value="8">8 rings</option><option value="16">16 rings</option><option selected value="32">32 rings</option><option value="64">64 rings</option></select></div></article>
<section><div><h3>Surface <span>Drag to rotate</span></h3><canvas aria-label="Surface with harmonic coordinates"></canvas></div>
<div><h3>Parameter disk <span>Fixed circular rim</span></h3><canvas aria-label="Planar harmonic map"></canvas></div></section>
<div class="tools panel">
<label>Boundary warp <output>0.00</output><input type="range" min="-90" max="90" value="0" step="5" id="warp"></label>
<select id="field" aria-label="Display"><option>Coordinate grid</option><option>Angle distortion</option><option>Relative area</option></select>
<label><input type="checkbox" id="grid" checked> Grid</label>
<label><input type="checkbox" id="wire"> Triangles</label>
<button id="reset">Reset</button></div>
<div id="guide"></div><div id="legend"></div><div role="status"></div><dl></dl>
<dialog><form method="dialog"><button>Close</button></form><h2>Two Dirichlet problems</h2>
<p>Click either drawing to follow a point. Each vertex gets two coordinates (u, v) in the disk. Interpolate them inside each triangle to sample a texture or draw the disk’s straight grid lines on the curved surface.</p>
<p>Try Flat disk, zero warp and Uniform weights. The triangles connect like a hexagonal lattice stretched to fit a circle. Equal neighbor weights preserve that sixfold pattern even under refinement. Cotangent weights use the physical triangle angles and recover the identity map on this disk.</p>
<p>Walk along the rim by arc length, scaled to one turn. Assign angle θ + w sin θ on the unit circle. Changing w crowds the boundary points on one side without changing their order.</p>
<p>Hold these values fixed and solve for two harmonic coordinates. Cotangent weights minimize the piecewise linear Dirichlet energy on the surface. Uniform weights average neighboring vertices and depend only on connectivity in the interior.</p>
<p>On the hemisphere with zero warp, compare to the exact map (x,y)/(1+z). The square grid pulls back to orthogonal curves in the smooth limit. The local area scale still changes from ¼ at the pole to 1 at the rim.</p>
<p>In each triangle use an orthonormal source frame. K is the ratio of the larger to the smaller singular value of the map. K = 1 preserves angles locally for an orientation-preserving map. Relative area divides the signed Jacobian by the mean area scale. Pink flags reversed or collapsed faces. The energy is half the integral of the squared gradient norms of both coordinates.</p></dialog>
</main>`
const el = (id: string) => document.getElementById(id)!
const select = (id: string) => el(id) as HTMLSelectElement
const input = (id: string) => el(id) as HTMLInputElement
const status = document.querySelector('[role=status]')!
el('why').onclick = () => document.querySelector('dialog')!.showModal()
const panels = await Promise.all(
  Array.from(document.querySelectorAll('canvas'), (c, i) =>
    view(c, i === 1, (p) => {
      if (!latest) return
      for (const panel of panels) panel.mark(p)
      const [u, v] = chartPoint(latest, p)
      el('guide').textContent =
        'Selected (u, v) = (' +
        u.toFixed(4) +
        ', ' +
        v.toFixed(4) +
        '). Rotate the surface if the point is hidden.'
    }),
  ),
)
let latest: Result | undefined, worker: Worker | undefined
function draw() {
  el('legend').textContent = [
    'The same grid on both surfaces. Pink marks flipped or collapsed faces.',
    'Teal K = 1   ·   amber K ≥ 2   ·   pink invalid',
    'Violet ≤ ½×   ·   teal 1×   ·   amber ≥ 2×   ·   pink invalid',
  ][select('field').selectedIndex]!
  if (latest) for (const p of panels) p.show(latest, select('field').selectedIndex)
}
function solve() {
  worker?.terminate()
  const w = (worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }))
  status.textContent = 'Solving…'
  w.onerror = (e) => {
    status.textContent = e.message
  }
  w.onmessage = ({ data }: MessageEvent<Result | string>) => {
    if (w !== worker) return
    if (typeof data === 'string') {
      status.textContent = data
      return
    }
    latest = data
    for (const panel of panels) panel.clear()
    el('guide').textContent =
      'Click either view to match a point. ' +
      (select('weights').selectedIndex === 1
        ? 'Uniform weights follow the six sectors of this mesh. Try the flat disk to see the kinks.'
        : 'Cotangent weights use the angles of the surface triangles.')
    const { metrics: m, chart: c, error } = data
    const stats = {
      Triangles: m.area.length.toLocaleString(),
      Energy: m.energy.toFixed(6),
      'RMS log K': m.rms.toFixed(4),
      'Flipped / collapsed': m.flips + ' / ' + m.collapsed,
      'CG residual': c.residual.toExponential(1),
      ...(error === null
        ? {}
        : {
            [select('shape').value === 'plane' ? 'Max identity gap' : 'Max stereo gap']:
              error.toExponential(2),
          }),
    }
    document.querySelector('dl')!.innerHTML = Object.entries(stats)
      .map(([k, v]) => '<div><dt>' + k + '</dt><dd>' + v + '</dd></div>')
      .join('')
    status.textContent = ''
    draw()
  }
  w.postMessage({
    shape: select('shape').value,
    n: Number(select('rings').value),
    uniform: select('weights').selectedIndex === 1,
    warp: Number(input('warp').value) / 100,
  })
}
for (const k of ['shape', 'weights', 'rings', 'warp']) el(k).onchange = solve
input('warp').oninput = () => {
  document.querySelector('output')!.value = (Number(input('warp').value) / 100).toFixed(2)
}
el('field').onchange = draw
function style() {
  grid.value = Number(input('grid').checked)
  wire.value = Number(input('wire').checked)
  panels.forEach((p) => p.render())
}
for (const id of ['grid', 'wire']) el(id).onchange = style
el('reset').onclick = () => {
  for (const id of ['shape', 'weights', 'field']) select(id).selectedIndex = 0
  select('rings').value = '32'
  input('warp').value = '0'
  document.querySelector('output')!.value = '0.00'
  input('grid').checked = true
  input('wire').checked = false
  panels.forEach((p) => p.reset())
  style()
  solve()
}
solve()
