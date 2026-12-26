import { encodeMeshFields } from 'kit/mesh-fields'
import './style.css'
import { compare, evolve, unitSphere, error } from './model.ts'
import { flip, patch } from './edit.ts'
import { draw } from './draw.ts'

document.title = 'Heat on a sphere · Steve Trettel'
const root = document.createElement('main')
root.innerHTML = `
<header><div><small>Geometric analysis &nbsp; / &nbsp; Heat equation</small>
<h1>Heat on a <i>sphere</i></h1></div>
<div class="equation">u(0) = x &nbsp; → &nbsp; u(t) = e<sup>−2t</sup> x</div></header>
<div class="layout">
<section class="figures">
<div class="pair">
<figure><h2>Temperature</h2><canvas aria-label="Piecewise linear temperature"></canvas>
<div class="legend"><span>−0.60</span><span>0</span><span>+0.60</span></div></figure>
<figure><h2 id="difference">Spatial error</h2><canvas aria-label="Difference from time-discretized sphere"></canvas>
<div class="legend"><span id="min"></span><span>0</span><span id="max"></span></div></figure>
</div>
<div class="probe"><label><input type="checkbox" checked> Mesh</label><span id="reading"></span></div>
<div class="metrics">
<div>Space RMS<strong id="space"></strong></div>
<div>Time RMS<strong id="time"></strong></div>
<div>Total RMS<strong id="total"></strong></div>
<div>Heat drift<strong id="drift"></strong></div>
</div>
</section>
<aside><div>
<small>01 &nbsp; Discretization</small>
<div class="label">Vertices<span id="triangles"></span></div>
<div id="level" class="group"></div>
<div class="label">Time steps<span id="dt"></span></div>
<div id="steps" class="group"></div>
<p>Run to <i>t</i> = 0.4 with backward Euler. Refine the mesh or halve the time step independently.</p>
</div><div>
<small>02 &nbsp; Flip the marked edge</small>
<div id="policy" class="group"></div>
<p id="explain"></p>
<dl><dt>Patch quality</dt><dd id="quality"></dd>
<dt>Transfer drift</dt><dd id="mass"></dd>
<dt>Vertex change · RMS</dt><dd id="change"></dd></dl>
<button id="save">Save fields ↓</button> · <a href="../sphere-heat-replay/">Open replay</a>
</div></aside></div>
<details><summary>Measuring the errors</summary>
<p>The smooth solution is e<sup>−2t</sup>x. Backward Euler on the smooth sphere gives (1 + 2Δt)<sup>−n</sup>x.
Subtract this second reference from the computed field to isolate the spatial discrepancy, including any transfer.
The right sphere rescales to the largest absolute nodal discrepancy.</p>
<p>Time RMS compares the two references. Total RMS compares the field with the smooth solution.
All three norms weight vertices by their lumped mass and divide the squared norm by surface area.
Their magnitudes need not add. Heat drift compares the final integral with the initial integral.</p>
<p>The flip happens after the last time step. The four vertices stay fixed, but two triangles change.
Quality is the smaller of their area scores 4√3 A / Σℓ², with 1 for an equilateral triangle.</p>
<p id="work"></p></details>`
document.body.append(root)
const get = (id: string) => root.querySelector<HTMLElement>('#' + id)!
const show = (id: string, value: string) => (get(id).textContent = value)
const format = (x: number) => (x === 0 ? '0' : x.toExponential(2).replace('e-', 'e−'))
const wire = root.querySelector('input')!
const [left, right] = Array.from(root.querySelectorAll('canvas'))

let level = 2,
  steps = 16,
  policy: 'original' | 'interpolate' | 'conserve' = 'original'
let S = unitSphere(level)
let edit = flip(S, patch(S))
let run = evolve(S, 0.4, steps)

function group<T>(
  id: string,
  options: readonly T[],
  active: T,
  label: (t: T) => string,
  change: (t: T) => void,
) {
  const container = get(id)
  for (const value of options) {
    const button = document.createElement('button')
    button.textContent = label(value)
    button.setAttribute('aria-pressed', String(value === active))
    button.onclick = () => {
      if (button.getAttribute('aria-pressed') === 'true') return
      for (const b of container.querySelectorAll('button'))
        b.setAttribute('aria-pressed', String(b === button))
      change(value)
      display()
    }
    container.append(button)
  }
}
group(
  'level',
  [1, 2, 3, 4],
  level,
  l => String(10 * 4 ** l + 2),
  l => {
    level = l
    S = unitSphere(level)
    edit = flip(S, patch(S))
    run = evolve(S, 0.4, steps)
  },
)
group('steps', [1, 2, 4, 8, 16, 32, 64], steps, String, n => {
  steps = n
  run = evolve(S, 0.4, steps)
})
group(
  'policy',
  ['original', 'interpolate', 'conserve'] as const,
  policy,
  p => p[0]!.toUpperCase() + p.slice(1),
  p => {
    policy = p
  },
)

let redraw: () => void
function display() {
  const original = policy === 'original'
  const field = policy === 'original' ? run.field : edit.transfer(run.field, policy)
  const A = original ? S : edit.after
  const { difference, spaceError, timeError, totalError } = original
    ? run
    : compare(A, field, run.time, steps)
  get('save').onclick = () => {
    const file = new Blob([encodeMeshFields({ temperature: field, difference })])
    const link = document.createElement('a')
    link.href = URL.createObjectURL(file)
    link.download = 'sphere-' + level + '-' + steps + '-' + policy + '.ktmf'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
  const max = difference.coefficients().reduce((m, x) => Math.max(m, Math.abs(x)), 0)
  const edge = original ? edit.oldEdge : edit.newEdge
  show('min', '−' + format(max))
  show('max', '+' + format(max))
  show('difference', original ? 'Spatial error' : 'Space + transfer error')
  show('space', format(spaceError))
  show('time', format(timeError))
  show('total', format(totalError))
  show('drift', format(A.integral(field) - S.integral(run.initial)))
  show('triangles', A.mesh.triangles + ' faces')
  show('dt', 'Δt = ' + run.report.dt)
  show('quality', edit.oldQuality.toFixed(3) + (original ? '' : ' → ' + edit.newQuality.toFixed(3)))
  show('mass', original ? '—' : format(A.integral(field) - S.integral(run.field)))
  show('change', original ? '—' : format(error(A, field, edit.transfer(run.field, 'interpolate'))))
  show(
    'explain',
    {
      original:
        'The dark edge belongs to two triangles. Flip their diagonal to compare two ways of transferring the temperature.',
      interpolate:
        'Keep every vertex reading. The triangles now carry different areas, so the total heat changes.',
      conserve:
        'Adjust the four corner readings by a common offset to restore the integral with the smallest weighted change.',
    }[policy],
  )
  show(
    'work',
    run.report.iterations +
      ' CG iterations in ' +
      steps +
      ' steps. Maximum relative residual ' +
      format(run.report.maxResidual) +
      '. Solver workspace ' +
      run.workspaceBytes.toLocaleString() +
      ' bytes.',
  )
  const hint = () => show('reading', 'Point at either sphere to read the field')
  redraw = () => {
    hint()
    for (const canvas of [left!, right!]) {
      const pick =
        canvas === left
          ? draw(canvas, field, 0.6, edge, wire.checked)
          : draw(canvas, difference, max || 1, edge, wire.checked)
      canvas.onpointerleave = hint
      canvas.onpointermove = event => {
        const p = pick(event)
        if (!p) return hint()
        show(
          'reading',
          'Face ' +
            p.face +
            ' · u = ' +
            field.evaluate(p).toFixed(5) +
            ' · δ = ' +
            format(difference.evaluate(p)),
        )
      }
    }
  }
  redraw()
}
display()
wire.onchange = () => redraw()
new ResizeObserver(() => redraw()).observe(root.querySelector('.pair')!)
