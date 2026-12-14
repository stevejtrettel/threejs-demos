import './style.css'
import {
  system,
  seeds,
  follow,
  chart,
  read,
  kind,
  groups,
  agree,
  abs,
  type C,
  type P,
  type Path,
  type System,
} from './solver.ts'
import { examples } from './examples.ts'
import { complex, real, palette } from './plot.ts'

document.title = 'Homotopy continuation · Steve Trettel'
document.body.innerHTML = `<main>
<aside>
<header><a href="../blow-ups/">← Blow-ups</a><button id="why">The mathematics</button></header>
<h1>Homotopy <em>continuation</em></h1>
<select aria-label="Example" id="example">${examples.map((e) => '<option>' + e[0] + '</option>').join('')}<option disabled>Custom system</option></select>
<form id="edit">
<label>F <input id="f" spellcheck="false" maxlength="220" aria-label="First polynomial"></label>
<label>G <input id="g" spellcheck="false" maxlength="220" aria-label="Second polynomial"></label>
<div><button type="button" id="reroute">Change γ</button><span id="phase"></span><button>Track paths</button></div>
<small id="warning" role="alert"></small></form>
<header>Real target <span>t = 1</span></header>
<canvas id="target" aria-label="Real plane target curves with finite real intersections"></canvas>
<div id="result"></div><small id="check"></small>
</aside>
<section>
<header><div><small id="bound"></small><h2 id="title"></h2></div>
<nav aria-label="Denominator"><button>W</button><button>X</button><button>Y</button></nav></header>
<div id="plots"><div><canvas id="a"></canvas><b></b></div><div><canvas id="b"></canvas><b></b></div></div>
<div id="keys"></div>
<div id="details"></div>
<footer><button id="play">Pause</button><label>Homotopy <output id="value"></output><input type="range" min="0" max="10000" step="1" value="0" id="time"></label><button id="end">Endpoints</button></footer>
</section>
<dialog><form method="dialog"><button>Close</button></form>
<h2>Follow the intersections</h2>
<p>Enter two real polynomials of degree 1–4 using x, y and explicit multiplication. Each expression is set equal to zero. Coefficients must scale to small integers. A resultant test excludes shared components.</p>
<h3>The start system</h3>
<p>For degrees d and e, homogenize the target with W and normalize each coefficient vector. Start with Xᵈ = exp(0.74i) Wᵈ and Yᵉ = exp(−1.23i) Wᵉ. Their roots of unity, rotated by the phases, give d × e known solutions. Bézout’s theorem counts that many projective intersections of the target over ℂ with multiplicity.</p>
<p>H(t) = (1 − t) γ S + t (F, G) with γ on the unit circle. Changing γ reroutes the paths while preserving the start and target. A generic phase helps avoid singularities on the way.</p>
<h3>Predict and correct</h3>
<p>Fix the largest homogeneous coordinate. Solve J p′ = −Hₜ in the other two complex coordinates. Predict along this tangent, then use Newton corrections at the new t. Reduce the step if the correction is large. Switch patches between steps and approach t = 1 with progressively smaller steps. The final correction allows extra iterations for multiple roots.</p>
<h3>Reading the disks</h3>
<p>Each color follows one solution in both complex planes. Choose W for X/W and Y/W, or switch denominators. The solver chooses its own patch independently. Positive real points lie to the right and positive imaginary points above. Radii are compressed by r/√(1+r²). The rings mark ½, 1 and 2. Hollow dots mark starts and limiting positions at chart poles. A projection crossing need not be a collision.</p>
<p>The real target inset is fixed throughout. Counts describe distinct numerical endpoints. Infinity means W ≈ 0. Endpoint clusters use projective distance below 2 × 10⁻⁶. Several paths can meet at a singular solution, and numerical tracking can also lose paths or jump between them. Small residuals alone cannot certify completeness. A second run with another γ and smaller steps compares endpoint clusters and their path counts. Change γ to see another route.</p>
<p>For numerical functions and flows, try <a href="../continuation/">Pseudo-arclength continuation →</a>.</p>
</dialog></main>`
const el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement
const canvas = (id: string) => el(id) as HTMLCanvasElement
const select = el('example') as HTMLSelectElement,
  time = input('time')
const tabs = document.querySelectorAll<HTMLButtonElement>('nav button')
const names = ['X', 'Y', 'W']
const angles = [1.17, 2.55, 0.31, 4.6, 1.89, 5.7]
let phase = 0,
  active = -1,
  den: 0 | 1 | 2 = 2,
  playing = true,
  progress = 0,
  dirty = true
let sys: System,
  paths: Path[],
  eq: string[] = []
const num = (x: number) => (Math.abs(x) < 0.0005 ? '0' : String(+x.toFixed(3)))
function fmt([x, y]: C) {
  return Math.abs(y) < 0.0005 ? num(x) : num(x) + (y > 0 ? ' + ' : ' − ') + num(Math.abs(y)) + 'i'
}
function point(p: P) {
  const k = abs(p[den]) < 1e-7 ? undefined : den
  return '[ ' + chart(p, k).map(fmt).join(' : ') + ' ]'
}
function play(on: boolean) {
  playing = on
  el('play').textContent = on ? 'Pause' : 'Play'
}
function choosePath(i: number) {
  active = i
  Array.from(el('keys').children).forEach((btn, j) =>
    btn.setAttribute('aria-pressed', String(j === i + 1)),
  )
  real(canvas('target'), eq, paths, active)
  dirty = true
}
function load(a: string, b: string) {
  try {
    const next = system(a, b, angles[phase])
    const tracked = seeds(next).map((p) => follow(next, p))
    const alternate = system(a, b, angles[(phase + 1) % angles.length])
    const check = seeds(alternate).map((p) => follow(alternate, p, 0.012))
    el('check').textContent = agree(tracked, check)
      ? 'Endpoints agree across two phases'
      : 'Inconclusive cross-check · try another γ'
    sys = next
    paths = tracked
    eq = [a, b]
    el('warning').textContent = ''
  } catch (e) {
    el('warning').textContent = (e as Error).message
    return false
  }
  const sets = groups(paths),
    counts = { real: 0, complex: 0, infinity: 0 }
  const unresolved = paths.filter((p) => p.reason !== 'arrived').length
  for (const set of sets) counts[kind(paths[set[0]!]!.samples.at(-1)!.p)]++
  el('bound').textContent =
    'Bézout count  ·  ' + sys[0].degree + ' × ' + sys[1].degree + ' = ' + paths.length
  el('title').textContent =
    paths.length +
    (paths.length === 1 ? ' path · ' : ' paths · ') +
    sets.length +
    ' distinct ' +
    (sets.length === 1 ? 'endpoint' : 'endpoints')
  el('phase').textContent = 'arg γ = ' + angles[phase]!.toFixed(2)
  const clusters = sets.filter((s) => s.length > 1)
  el('result').textContent =
    counts.real +
    ' real · ' +
    counts.complex +
    ' nonreal · ' +
    counts.infinity +
    ' at infinity' +
    (clusters.length ? ' · ' + clusters.map((s) => s.length + ' paths together').join(', ') : '') +
    (unresolved ? ' · ' + unresolved + ' unresolved' : '')
  el('keys').replaceChildren()
  for (let i = -1; i < paths.length; i++) {
    const btn = document.createElement('button')
    btn.textContent = i < 0 ? 'All' : String(i + 1)
    btn.style.setProperty('--ink', palette[i] ?? '#e7f5fd')
    btn.onclick = () => choosePath(i === active ? -1 : i)
    el('keys').append(btn)
  }
  choosePath(-1)
  progress = 0
  play(true)
  return true
}
function example() {
  const [, a, b] = examples[select.selectedIndex]!
  input('f').value = a
  input('g').value = b
  phase = 0
  history.replaceState(null, '', select.selectedIndex ? '#' + select.selectedIndex : location.pathname)
  load(a, b)
}
select.onchange = example
function submit(nextPhase: number) {
  const old = phase,
    a = input('f').value,
    b = input('g').value
  const changed = a !== eq[0] || b !== eq[1]
  phase = nextPhase
  if (!load(a, b)) {
    phase = old
    return
  }
  if (changed) {
    select.selectedIndex = examples.length
    history.replaceState(null, '', location.pathname)
  }
}
el('edit').onsubmit = (e) => {
  e.preventDefault()
  submit(phase)
}
el('reroute').onclick = () => submit((phase + 1) % angles.length)
tabs.forEach(
  (button, i) =>
    (button.onclick = () => {
      den = ([2, 0, 1] as const)[i]!
      tabs.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)))
      dirty = true
    }),
)
el('play').onclick = () => {
  if (progress === 1) progress = 0
  play(!playing)
}
el('end').onclick = () => {
  progress = 1
  play(false)
  dirty = true
}
time.oninput = () => {
  progress = +time.value / 10000
  play(false)
  dirty = true
}
el('why').onclick = () => {
  play(false)
  document.querySelector('dialog')!.showModal()
}
function preset() {
  const i = Number(location.hash.slice(1))
  select.selectedIndex = examples[i] ? i : 0
  example()
}
window.addEventListener('hashchange', preset)
preset()
tabs[0]!.click()
new ResizeObserver(() => choosePath(active)).observe(canvas('a'))
function draw() {
  const t = 1 - (1 - progress) ** 2
  const samples = paths.map((path) => read(sys, path, t))
  const coords = [0, 1, 2].filter((i) => i !== den)
  coords.forEach((i, j) => {
    const text = names[i] + ' / ' + names[den]
    const plot = canvas(j ? 'b' : 'a')
    plot.parentElement!.querySelector('b')!.textContent = text
    plot.setAttribute('aria-label', 'Complex ' + text)
    complex(plot, i, den, paths, samples, active)
  })
  const max = Math.max(...samples.map((s) => s.error)).toExponential(1)
  const s = samples[active]
  el('details').textContent = s
    ? 'Path ' +
      (active + 1) +
      '  ·  ' +
      point(s.p) +
      '  ·  |J| ' +
      s.jacobian.toExponential(1) +
      (s.t < t ? ' · stopped at ' + s.t.toPrecision(5) : '')
    : 'Select a path number to isolate it  ·  Max residual ' + max
  time.value = String(Math.round(progress * 10000))
  el('value').textContent = 't = ' + (t === 1 ? '1' : t > 0.99999 ? t.toFixed(8) : t.toFixed(5))
}
let last = performance.now()
function tick(now: number) {
  if (playing) {
    progress = Math.min(1, progress + Math.min(70, now - last) / 15000)
    if (progress === 1) play(false)
    dirty = true
  }
  last = now
  if (dirty) {
    draw()
    dirty = false
  }
  requestAnimationFrame(tick)
}
requestAnimationFrame(tick)
