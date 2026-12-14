import { lab, tabs, slider } from '../_shared/studies/lab.ts'
import './style.css'
import { flow, models } from './models.ts'
import { grow } from './solve.ts'
import { triangulate, topology } from './mesh.ts'
import { scene } from './scene.ts'

const ui = lab({
  title: 'Surface <em>atlas</em>',
  description:
    'Start at one solution. Step out in its tangent plane and correct back onto the surface. Repeat from each new point.',
  sidebar:
    tabs(
      'model',
      'Equation',
      models.map((m) => m.name),
    ) +
    '<div id="formula"></div>' +
    tabs('mesh', 'Drawing', ['Cells', 'Triangles', 'Surface']) +
    tabs('resolution', 'Spacing', ['Coarse', 'Medium', 'Fine']) +
    '<div id="check"></div>',
  controls: slider('progress', 'Growth', 0, 1000, 1) + slider('view', 'View', 0, 100, 0),
  hint: 'Drag to rotate · scroll to zoom',
  math: `<h2>Two free directions</h2>
 <p>Each point supplies a chart. For n − 2 independent constraints in n variables, orthogonalize the Jacobian rows and choose an orthonormal tangent pair u, v in their common kernel. Predict p + su + tv. Newton correction fixes those two tangent coordinates while solving the constraints. Project the old frame into the next tangent plane to carry orientation.</p>
 <p>We try twelve directions per chart in breadth-first order. Discard crowded candidates and large corrections. Growth replays the discovery order of the finished atlas. The gold band marks recent sites.</p>
 <h3>Joining the charts</h3><p>Find triples whose equidistant point on the surface is the center of a small empty ball. Solve the original equations with two bisector planes. Join the three sites for a triangle, or connect the centers around a site for its dual cell. The ink follows straight mesh edges. The smooth drawing interpolates vertex normals.</p>
 <p>χ = vertices − edges + faces. We check that each edge has two opposite incident directions and report the largest absolute constraint value at a site. These checks describe the final triangulation. Fixed spacing, a finite search radius and one seed can miss features or other components.</p>
 <h3>Six experiments</h3><p>The unit sphere has χ = 2. Both tori have χ = 0. The Clifford torus lives in four dimensions. Rotate the xw plane before stereographic projection. Distances, neighbors and corrections stay in ℝ⁴.</p>
 <p>Flow starts with (q, p, z). Evolve q′ = p, p′ = −q³ for one time unit with z fixed. Select initial conditions whose final states lie on the unit sphere. Each evaluation differentiates 48 velocity Verlet steps. Scrub flow time to transport the same mesh to that sphere. The residual concerns this discrete flow. The endpoint gap compares final states at 48 and 384 steps over all sites. This is a convergence check, not a certified error bound.</p>
 <h3>Five and twenty-eight handles</h3><p><a style="color:var(--accent)" href="../singular-surfaces/">Explore the singular levels of the quartic ↗</a></p>
 <p>Write the equation as Σ f(xᵢ)² = 3/2. For the quartic take f(t) = t² − 1. For the sextic take f(t) = (t³ − 3t)/2. Each squared term has wells of height zero and barriers of height one. Below level one, each combination of wells gives a separate ball. Passing one joins neighboring balls by tubes. The next critical level is two.</p>
 <p>The quartic thickens the edges of a cube, with 8 balls and 12 tubes. The sextic thickens a 3 × 3 × 3 lattice, with 27 balls and 54 tubes. A spanning tree uses V − 1 tubes. Each remaining tube adds a handle, so the genus is 5 or 28. The cutaway clips the drawing only. Mesh diagnostics always describe the full surface.</p>`,
})
const view = await scene(ui.canvas, ui.invalidate)
function selectedModel() {
  const found = models.findIndex((m) => '#' + m.name.toLowerCase() === location.hash)
  return found < 0 ? 4 : found
}
let index = selectedModel(),
  resolution = 1,
  mode = 0,
  progress = 0
function compute() {
  const model = models[index]!,
    h = model.h * [1.2, 1, 0.8][resolution]!
  const { charts, limited, rejected } = grow(model.system, model.seed, h)
  const { faces, dual } = triangulate(model.system, charts, h)
  const { chi, open, bad, unused, components, pinched } = topology(charts.length, faces)
  const residual = Math.max(...charts.flatMap((c) => model.system(c.p).map(([f]) => Math.abs(f))))
  ui.el('formula').textContent = model.formula
  const paired = !(limited || open || bad || unused || pinched || components !== 1)
  const status = paired
    ? 'Edges paired'
    : `Open ${open}, bad ${bad}, pinched ${pinched}, components ${components}, unused ${unused}${limited ? ', budget' : ''}`
  ui.el('check').textContent = `χ = ${chi} · ${status} · Residual ${residual.toExponential(1)}`
  if (model.cutaway)
    ui.el('check').append(
      document.createElement('br'),
      (paired ? 'Genus ' + (1 - chi / 2) + ' · ' : '') + rejected + ' rejected predictions',
    )
  if (index === 3) {
    const gap = Math.max(
      ...charts.map(({ p: [x = 0, y = 0] }) => {
        const coarse = flow(x, y),
          fine = flow(x, y, 1, 384)
        return Math.hypot(coarse.q - fine.q, coarse.p - fine.p)
      }),
    )
    ui.el('check').append(
      document.createElement('br'),
      'Endpoint gap · 48 vs 384 steps · ' + gap.toExponential(1),
    )
  }
  return { model, charts, faces, dual }
}
let data = compute()
function rebuild() {
  const { charts, faces, dual, model } = data
  const t = ui.value('view') / 100
  view.build(charts, faces, dual, (p) => model.view(p, t), mode, index === 3 ? 1.24 : undefined)
  ui.input('view').disabled = index < 2
  ui.input('view').closest('label')!.hidden = index < 2
  ui.input('view').parentElement!.querySelector('span')!.firstChild!.textContent = model.cutaway
    ? 'Cutaway'
    : index === 2
      ? '4D rotation'
      : 'Flow time'
  ui.output(
    'view',
    model.cutaway
      ? ui.value('view') + '%'
      : index === 2
        ? ((ui.value('view') * 0.42) / 100).toFixed(2) + ' rad'
        : (ui.value('view') / 100).toFixed(2),
  )
  ui.invalidate()
}
function restart() {
  progress = 0
  ui.toggle(true)
}
ui.bind(
  'model',
  (i) => {
    index = i
    history.replaceState(null, '', '#' + models[i]!.name.toLowerCase())
    ui.input('view').value = '0'
    data = compute()
    rebuild()
    restart()
  },
  index,
)
window.addEventListener('hashchange', () => {
  const next = selectedModel()
  if (next !== index) ui.el('model').querySelectorAll('button')[next]!.click()
})
ui.bind('mesh', (i) => {
  mode = i
  rebuild()
})
ui.bind(
  'resolution',
  (i) => {
    resolution = i
    data = compute()
    rebuild()
  },
  resolution,
)
ui.input('view').oninput = () => {
  if (data.model.cutaway) ui.output('view', ui.value('view') + '%')
  else rebuild()
}
ui.input('progress').oninput = () => {
  progress = ui.value('progress') / 1000
  ui.toggle(false)
}
ui.el('reset').onclick = restart
ui.el('play').addEventListener('click', () => {
  if (progress === 1) restart()
})
rebuild()
ui.start((dt) => {
  progress = Math.min(1, progress + dt / 10)
  const n = data.charts.length,
    count = Math.max(1, Math.round(progress * n))
  ui.input('progress').value = String(Math.round(1000 * progress))
  ui.output('progress', count + ' / ' + n)
  ui.el('hint').textContent = 'Drag to rotate'
  ui.el('stats').textContent = data.faces.length + ' triangles · final mesh'
  view.draw(count, data.model.cutaway ? ui.value('view') / 100 : 0)
  if (progress === 1 && dt) ui.toggle(false)
})
