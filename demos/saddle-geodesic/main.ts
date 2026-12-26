import './style.css'
import license from '../../kit/math/integrate/dop853-license.txt?raw'
import { plane, saddle, study, type Clock, type Geometry, type Slope } from './model.ts'
import type { Surface, Triple } from 'kit/math'
import { samplePath, svgPath, type PathSamples } from 'kit/paths'

document.title = 'Geodesics on a saddle · Steve Trettel'
const root = document.createElement('main')
root.innerHTML = `
<header>
  <div><small>DIFFERENTIAL GEOMETRY &nbsp; / &nbsp; GEODESICS</small>
  <h1>Two clocks on a <i>saddle</i></h1></div>
  <p>Launch a geodesic and a straight chart line with the same velocity. Can you make their markers agree by changing the clock?</p>
</header>
<form>
  <fieldset><legend>Initial velocity</legend>
    <label><input type="radio" name="velocity" value="1" checked><span>(1, 1)</span></label>
    <label><input type="radio" name="velocity" value="2"><span>(1, 2)</span></label>
  </fieldset>
  <fieldset><legend>Metric</legend>
    <label><input type="radio" name="metric" value="induced" checked><span>Induced</span></label>
    <label><input type="radio" name="metric" value="flat"><span>Flat</span></label>
  </fieldset>
  <fieldset><legend>Compare at equal</legend>
    <label><input type="radio" name="clock" value="time" checked><span>Time</span></label>
    <label><input type="radio" name="clock" value="distance"><span>Arc length</span></label>
  </fieldset>
</form>
<section class="views">
  <figure><figcaption><b>Chart</b> <i>(u, v)</i></figcaption><svg id="chart" viewBox="0 0 440 300" role="img" aria-label="Paths in the parameter plane"></svg></figure>
  <figure><figcaption><b>Lift</b> <i>(u, v, uv)</i></figcaption><svg id="surface" viewBox="0 0 440 300" role="img" aria-label="The same paths on the saddle, in oblique projection"></svg></figure>
</section>
<div class="key"><span><em></em>Geodesic</span><span><em></em>Straight chart line</span></div>
<div class="scrub">
  <button type="button" id="play">Play</button>
  <label for="time">Time <i>t</i> = <output id="now">1.000</output></label>
  <input id="time" type="range" min="0" max="1" value="1" step=".001">
</div>
<section class="explain">
  <div><h2></h2><p id="explanation"></p></div>
  <table><thead><tr><th>Path</th><th><i>u</i></th><th><i>v</i></th><th>Length</th></tr></thead>
    <tbody><tr><th>Geodesic</th><td id="u"></td><td id="v"></td><td id="s"></td></tr>
    <tr><th>Chart line</th><td id="a"></td><td id="b"></td><td id="l"></td></tr></tbody>
  </table>
</section>
<details><summary>Equations and numerical checks</summary>
  <p>The chart line is (r, br), where b is the second component of the initial velocity. Equal time sets r = t. Equal arc length chooses r so the length of the chart line matches the geodesic length √(1 + b²) t in the selected metric.</p>
  <p>The induced metric is du² + dv² + (v du + u dv)². The affine geodesic equation is (u″, v″) = −2 u′ v′ (v, u) / (1 + u² + v²). In the flat metric both accelerations vanish. Both views use one recorded DOP853 integration. The surface used for display stays fixed.</p>
  <p id="check"></p>
  <details><summary>DOP853 license</summary><pre></pre></details>
</details>`
document.body.append(root)
root.querySelector('pre')!.textContent = license
const el = (id: string) => document.getElementById(id)!
const slider = root.querySelector<HTMLInputElement>('#time')!
const form = root.querySelector('form')!
const play = el('play')
type XY = readonly [number, number]
type Study = ReturnType<typeof study>
let run = study(1, 'induced')
let clock: Clock = 'time'

// Both figures are linear projections of the retained lifts. The saddle
// projection is one-to-one on this patch so no hidden-line rule is needed.
function diagram(
  view: 'chart' | 'surface',
  patch: Surface,
  model: Study,
  geodesic: PathSamples<XY>,
  reference: PathSamples<XY>,
) {
  const chart = view === 'chart'
  const svg = root.querySelector<SVGSVGElement>('#' + view)!
  const low = -0.12,
    high = 1.16,
    top = model.b + 0.16
  const project = ([x, y, z]: Triple): XY =>
    chart ? [x, y] : [x - 0.56 * y, 0.32 * x + 0.48 * y + 0.52 * z]
  const raw = (u: number, v: number) => project(patch.evaluate(u, v))
  const corners = [raw(low, low), raw(high, low), raw(high, top), raw(low, top)]
  const xs = corners.map(p => p[0]),
    ys = corners.map(p => p[1])
  const xmin = Math.min(...xs),
    xmax = Math.max(...xs),
    ymin = Math.min(...ys),
    ymax = Math.max(...ys)
  const k = Math.min(370 / (xmax - xmin), 247 / (ymax - ymin))
  const screen = ([x, y]: XY): XY => [
    216 + k * (x - (xmin + xmax) / 2),
    156 - k * (y - (ymin + ymax) / 2),
  ]
  const at = (u: number, v: number) => screen(raw(u, v))
  const field = (u0: number, v0: number, u1: number, v1: number) =>
    '<path d="M' + at(u0, v0) + 'L' + at(u1, v1) + '"/>'
  // Coordinate lines on the saddle are straight rulings.
  let net = ''
  for (let i = 1; i / 8 < high; i++) net += field(i / 8, low, i / 8, top)
  for (let j = 1; j / 8 < top; j++) net += field(low, j / 8, high, j / 8)
  const label = (p: XY, text: string, dx: number, dy: number) =>
    '<text x="' + (p[0] + dx) + '" y="' + (p[1] + dy) + '">' + text + '</text>'
  const trace = (path: PathSamples<XY>) => svgPath(path, ([u, v]) => at(u, v))
  svg.innerHTML = `
    <polygon points="${corners.map(screen).join(' ')}"/>
    <g class="grid">${net}</g>
    <g class="axes">${field(0, low, 0, top)}${field(low, 0, high, 0)}</g>
    ${label(at(high, 0), 'u', 10, 5)}${label(at(0, top), 'v', -4, -9)}
    ${label(at(0, 0), '0', -13, 15)}
    ${label(at(1, 0), '1', -3, 17)}${label(at(0, model.b), String(model.b), -17, 4)}
    <path class="geo" d="${trace(geodesic)}"/>
    <path class="line" d="${trace(reference)}"/>
    <line class="gap"/>
    <circle class="ring" r="9"/>
    <circle class="dot" r="5.6"/>`
  const dot = svg.querySelector('.dot')!,
    ring = svg.querySelector('.ring')!,
    gap = svg.querySelector('.gap')!
  return (q: ReturnType<Study['compare']>) => {
    const [x, y] = at(q.u, q.v)
    const [a, b] = at(...q.linePoint)
    dot.setAttribute('cx', String(x))
    dot.setAttribute('cy', String(y))
    ring.setAttribute('cx', String(a))
    ring.setAttribute('cy', String(b))
    gap.setAttribute('x1', String(x))
    gap.setAttribute('y1', String(y))
    gap.setAttribute('x2', String(a))
    gap.setAttribute('y2', String(b))
  }
}

function figures() {
  const geodesic = samplePath([0, 1], t => run.curve.at(t).point, { segments: 160 })
  const reference = samplePath([0, 1], r => run.line.at(r).point, { segments: 160 })
  return [
    diagram('chart', plane, run, geodesic, reference),
    diagram('surface', saddle, run, geodesic, reference),
  ]
}
let markers = figures()
function explain() {
  const flat = run.geometry === 'flat',
    diagonal = run.b === 1
  const distance = clock === 'distance'
  const [title, body] = flat
    ? [
        'A straight line in the flat metric',
        'The chart line is now a geodesic at constant speed. Its lift still looks curved because the display surface has stayed the same.',
      ]
    : diagonal
      ? distance
        ? [
            'One path, one clock',
            'The markers coincide everywhere. Reflection across the diagonal preserves the saddle and fixes this geodesic. Try the second velocity.',
          ]
        : [
            'One path, two clocks',
            'Both paths follow the diagonal. The chart line speeds up as it climbs while the geodesic keeps constant speed. Switch to equal arc length.',
          ]
      : [
          'Two distinct paths',
          distance
            ? 'The markers have travelled the same intrinsic distance. A gap remains because the straight chart line bends away from the geodesic.'
            : 'Away from the symmetry line the paths separate. Compare at equal arc length to remove the effect of their different speeds.',
        ]
  root.querySelector('h2')!.textContent = title
  el('explanation').textContent = body
  el('check').textContent =
    (flat
      ? 'Here u = t and v = bt.'
      : diagonal
        ? 'On the diagonal, twice the arc length to (u,u) is u √(2 + 4u²) + asinh(√2 u).'
        : 'Near launch, v − 2u = 2t³ + O(t⁵). A straight chart line would give zero.') +
    ' The solver accepted ' +
    run.report.stats.accepted +
    ' steps with relative tolerance 10⁻¹² and absolute tolerance 10⁻¹³.'
}

function update() {
  const t = slider.valueAsNumber
  const q = run.compare(t, clock)
  for (const move of markers) move(q)
  el('now').textContent = t.toFixed(3)
  const [a, b] = q.linePoint
  for (const [id, value] of Object.entries({
    u: q.u,
    v: q.v,
    s: q.distance,
    a,
    b,
    l: q.lineDistance,
  }))
    el(id).textContent = value.toFixed(4)
}
form.onchange = () => {
  const data = new FormData(form)
  const b = Number(data.get('velocity')) as Slope
  const geometry = data.get('metric') as Geometry
  clock = data.get('clock') as Clock
  if (run.b !== b || run.geometry !== geometry) {
    run = study(b, geometry)
    markers = figures()
  }
  explain()
  update()
}
let frame = 0,
  started = 0
function pause() {
  cancelAnimationFrame(frame)
  frame = 0
  play.textContent = 'Play'
}
function tick(now: number) {
  const t = Math.min(1, Math.max(0, (now - started) / 6000))
  slider.valueAsNumber = t
  update()
  if (t >= 1) pause()
  else frame = requestAnimationFrame(tick)
}
slider.oninput = () => {
  pause()
  update()
}
play.onclick = () => {
  if (frame) return pause()
  if (slider.valueAsNumber >= 1) slider.value = '0'
  started = performance.now() - 6000 * slider.valueAsNumber
  play.textContent = 'Pause'
  frame = requestAnimationFrame(tick)
}
explain()
update()
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    pause()
    root.remove()
  })
