import './style.css'
import { study } from './study.ts'
import type { Pair } from 'kit/math'

document.title = 'Area of a stable norm ball · Steve Trettel'
const root = document.createElement('main')
root.innerHTML = `
<header><div><small>HYPERBOLIC GEOMETRY &nbsp; / &nbsp; PUNCTURED TORUS</small>
<h1>Area of a <i>stable norm ball</i></h1></div>
<p>How much can a finite polygon tell us? Refine the set of slopes and watch the second derivative of the area change sign.</p></header>
<div class="controls">
 <label>Cutoff <output id="n"></output><input id="cutoff" type="range" min="1" max="10" step="1" value="8"></label>
 <label><i>a</i><output id="da"></output><input id="a" type="range" min="-.25" max=".25" step=".005" value="0"></label>
 <label><i>b</i><output id="db"></output><input id="b" type="range" min="-.25" max=".25" step=".005" value="0"></label>
 <button id="reset">Symmetric point</button>
</div>
<section>
 <figure><h2>Marked slopes <span id="vertices"></span></h2>
 <svg id="ball" viewBox="-220 -186 440 372" role="img" aria-label="Polygon of length-normalized primitive slopes with opposite vertices">
  <defs><pattern id="grid" width="40" height="69.282" patternUnits="userSpaceOnUse">
   <path d="M0 0L40 69.282M40 0L0 69.282M0 0H40M0 34.641H40" stroke="#d2dfda" fill="none" stroke-width=".7"/>
  </pattern></defs>
  <rect x="-220" y="-186" width="440" height="372" fill="url(#grid)"/>
  <path id="hull" fill="#96d1c0" fill-opacity=".67" stroke="#165b59" stroke-width="1.8"/>
  <path id="coarse" stroke="#5f817c" stroke-dasharray="5 4" stroke-width="1.6" fill="none"/>
  <path d="M-191 0H191M-95.5 -165.4L95.5 165.4M-95.5 165.4L95.5 -165.4" stroke="#769893" stroke-width=".8"/>
  <path id="caps" fill="#efb64e" fill-opacity=".6" stroke="#b5791e" stroke-width="1"/>
  <g id="nodes" fill="#155e5d"></g>
  <g id="missing" stroke="#ba4b23" stroke-width="2"></g>
  <text x="193" y="-6">(1, 0)</text><text x="-98" y="-171">(0, 1)</text><text x="98" y="-171">(1, 1)</text>
 </svg>
 <div id="key"></div>
 </figure>
 <article>
  <h2>Area estimates <span>Float64 · uncertified</span></h2>
  <div class="areas"><div>Inner polygon<output id="inner"></output></div>
    <div>Outer estimate<output id="outer"></output></div></div>
  <div id="status" role="status"></div>
  <h2>Second partial <i>∂² Aₙ / ∂a²</i> <output id="aa"></output></h2>
  <div id="bars" role="group" aria-label="Second partial by cutoff"></div>
  <div class="caption">Select a cutoff to inspect its polygon.</div>
 </article>
</section>
<footer><details><summary>What is being differentiated?</summary>
<p>Each vertex is a marked primitive class (p, q) divided by its hyperbolic length. Keep slopes with p² − pq + q² ≤ N². The picture uses an area-preserving change of basis so the six shortest classes at the symmetric point form a regular hexagon.</p>
<p>For each cutoff N, the chart coordinates a and b vary the marked trace triple near (3, 3, 3). The fan stays fixed as we differentiate the inner polygon area Aₙ. A small gap in area gives no error bound on derivatives of the limiting ball.</p>
<p id="hessian"></p>
<p>Neighboring support lines estimate the area beyond each edge. If cancellation makes either support difference too small to trust, the outer estimate is withheld. Opposite caps are counted together.</p>
</details><button id="save">Save calculation ↓</button></footer>`
document.body.append(root)
const el = (id: string) => document.getElementById(id)!
const slider = (id: string) => root.querySelector<HTMLInputElement>('#' + id)!
const num = (id: string) => slider(id).valueAsNumber
const experiment = study()
let rows = experiment.compare([0, 0])
type Row = (typeof rows)[number]

// det = 1 before reflection into SVG coordinates.
const scale = Math.sqrt(2 / Math.sqrt(3))
function screen([p, q]: Pair) {
  return [247 * scale * (p - q / 2), (-247 * q) / scale] as const
}
const path = (ball: Row['ball']) =>
  'M' + ball.polygon.map(v => screen(v.point).join(',')).join('L') + 'Z'
const signed = (v: number, digits: number) => (v < 0 ? '−' : '+') + Math.abs(v).toFixed(digits)

function polygon({ ball }: Row) {
  const { polygon, caps, report, areaEstimate } = ball
  el('vertices').textContent = polygon.length + ' vertices'
  el('hull').setAttribute('d', path(ball))
  el('coarse').setAttribute('d', report.cutoff > 1 ? path(rows[0]!.ball) : '')
  const r = polygon.length > 80 ? 1.6 : polygon.length > 20 ? 2.3 : 3.5
  el('nodes').innerHTML = polygon
    .map(({ point, slope, length }) => {
      const [x, y] = screen(point)
      return `<circle cx="${x}" cy="${y}" r="${r}"><title>(${slope.join(', ')}) · ℓ = ${length.toFixed(6)}</title></circle>`
    })
    .join('')
  let tips = '',
    ticks = ''
  for (const cap of caps) {
    const [x, y] = screen(polygon[cap.index]!.point)
    const [u, v] = screen(polygon[cap.index + 1]!.point)
    for (const sign of [1, -1]) {
      if (cap.kind === 'estimated') {
        const [a, b] = screen(cap.tip)
        tips += `M${sign * x},${sign * y}L${sign * a},${sign * b}L${sign * u},${sign * v}Z`
      } else {
        const a = (sign * (x + u)) / 2,
          b = (sign * (y + v)) / 2
        ticks += `<line x1="${a}" y1="${b}" x2="${1.055 * a}" y2="${1.055 * b}"/>`
      }
    }
  }
  el('caps').setAttribute('d', tips)
  el('missing').innerHTML = ticks
  el('key').textContent = areaEstimate.unresolved
    ? 'Orange ticks mark unresolved support caps.'
    : report.cutoff === 1
      ? 'Gold triangles show the estimated support caps.'
      : 'The dashed hexagon uses only the first six slopes.'
}

function select() {
  const n = num('cutoff'),
    row = rows[n - 1]!
  el('n').textContent = 'N = ' + n
  polygon(row)
  const { inner, outer, unresolved } = row.ball.areaEstimate
  el('inner').textContent = inner.toFixed(11)
  el('outer').textContent = outer === undefined ? 'Withheld' : outer.toFixed(11)
  el('status').classList.toggle('warning', !!unresolved)
  el('status').textContent =
    outer === undefined
      ? unresolved +
        ' unresolved cap ' +
        (unresolved === 1 ? 'pair' : 'pairs') +
        ' · inner polygon retained'
      : 'Estimated gap  ' + (outer - inner).toExponential(4)
  el('aa').textContent = signed(row.aa, 8)
  el('hessian').textContent =
    'Other Hessian entries at this cutoff   ∂²Aₙ/∂a∂b = ' +
    signed(row.ab, 8) +
    '   ·   ∂²Aₙ/∂b² = ' +
    signed(row.bb, 8)
  for (const [i, button] of Array.from(el('bars').querySelectorAll('button')).entries())
    button.setAttribute('aria-pressed', String(i === n - 1))
}

function graph() {
  el('da').textContent = num('a').toFixed(3)
  el('db').textContent = num('b').toFixed(3)
  const upper = Math.max(0.04, ...rows.map(r => r.aa)) + 0.008
  const lower = Math.min(-0.04, ...rows.map(r => r.aa)) - 0.008
  const factor = 100 / (upper - lower),
    baseline = upper * factor
  el('bars').style.setProperty('--zero', baseline + '%')
  el('bars').replaceChildren(
    ...rows.map(({ aa }, i) => {
      const button = document.createElement('button')
      button.title = 'N = ' + (i + 1) + '   ' + signed(aa, 8)
      button.setAttribute('aria-label', button.title)
      button.innerHTML = `<span style="top:${baseline - Math.max(aa, 0) * factor}%;height:${Math.abs(aa) * factor}%;background:${aa < 0 ? '#c75b32' : '#227974'}"></span><b>${i + 1}</b>`
      button.onclick = () => {
        slider('cutoff').valueAsNumber = i + 1
        select()
      }
      return button
    }),
  )
  select()
}
function move() {
  rows = experiment.compare([num('a'), num('b')])
  graph()
}
slider('a').oninput = slider('b').oninput = move
slider('cutoff').oninput = select
el('reset').onclick = () => {
  slider('a').value = slider('b').value = '0'
  move()
}
el('save').onclick = () => {
  const row = rows[num('cutoff') - 1]!
  const anchor = document.createElement('a')
  const data = JSON.stringify({ study: 'stable-area', version: 1, ...row }, null, 2)
  anchor.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
  anchor.download = 'stable-area-N' + row.ball.report.cutoff + '.json'
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(anchor.href), 1000)
}
graph()
if (import.meta.hot) import.meta.hot.dispose(() => root.remove())
