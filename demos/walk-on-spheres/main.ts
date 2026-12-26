import './style.css'
import * as T from 'three-study/webgpu'
import { button, icon, rings } from '../_shared/studies/icons.ts'
import { annulus, walk, exact, type Circle } from './model.ts'
import { walks } from './gpu.ts'
import { drawing } from './drawing.ts'

document.title = 'Walk on Spheres · Steve Trettel'
const root = document.createElement('main')
root.className = 'dark'
root.innerHTML = `
<header><div class="brand">${rings(7, 0)}Steve Trettel</div>
<div class="tools">${button('reset', 'reset', 'Reset study')}${button('mode', 'sun', 'Light mode')}</div></header>
<section class="intro"><h1>Walk on <br><em>Spheres</em></h1>
<p>Start inside the ring. Jump to a random point on the largest circle that fits. Which wall will you reach first?</p>
<button id="why">${icon('info')}The mathematics</button></section>
<section class="stage"><canvas aria-label="Harmonic measure between two circles"></canvas>
<svg viewBox="-1 -1 2 2" id="path" aria-label="Choose a starting point"></svg>
<div id="caption"></div></section>
<section class="base">
<nav id="views"><button>Estimate</button><button>Exact</button><button>Error</button></nav>
<div id="samples"></div>
<div class="values"><span>CPU probe <b id="prob"></b></span><span>Exact <b id="exact"></b></span></div>
<div id="result"></div>
</section>
<div class="controls">
<button id="again">${icon('reset')}New walk</button><button id="trace">Circles</button>
<label><span>Offset <output id="a"></output></span><input id="offset" type="range" min="0" max="75" value="48"></label>
<label><span>Walks <output id="n"></output></span><input id="count" type="range" min="0" max="9" value="9"></label>
</div>
<dialog><form method="dialog">${button('close', 'close', 'Close')}</form>
<h2>A harmonic function</h2>
<div class="formula">Δu = 0</div>
<p>The inner circle is held at 1 and the outer circle at 0. At equilibrium, temperature at the starting point equals the probability of reaching the inner circle first.</p>
<p>A harmonic function equals its average on every circle centered at the point and contained in the domain. Walk on Spheres samples that average recursively. In the plane each sphere is a circle.</p>
<p>Each jump has radius equal to the distance to the nearest wall. Stop within 0.0005 of a wall, or after 128 jumps, and take the nearer boundary value. This approximation introduces some bias.</p>
<p>The GPU estimates 256 × 256 points independently. The CPU probe averages 4,096 walks at the point you select. New walk draws one more example. The circles show possible next positions.</p>
<div class="formula">u(z) = log |(z − a)/(1 − az)| / log 0.36</div>
<p>Offset changes a. This disk automorphism maps the inner wall onto a concentric circle of radius 0.36. Exact shows the resulting solution with contours every 0.1. Error shows absolute differences from the interpolated GPU estimate. Gold means an error of 1/12 or more.</p>
</dialog><div role="status">Preparing walks…</div>`
document.body.append(root)
const el = (id: string) => root.querySelector<HTMLElement>('#' + id)!
const input = (id: string) => el(id) as HTMLInputElement
const svg = root.querySelector<SVGSVGElement>('#path')!
const canvas = root.querySelector('canvas')!
const renderer = new T.WebGPURenderer({ canvas, alpha: true })
await renderer.init()
const status = root.querySelector<HTMLElement>('[role=status]')!
if (!('isWebGPUBackend' in renderer.backend)) {
  status.textContent = 'This study requires WebGPU.'
  throw Error('WebGPU required')
}
const gpu = walks(renderer),
  draw = drawing(renderer, gpu.field)
let domain = annulus(0.48),
  x = -0.31,
  y = -0.09,
  view = 0,
  visible = true,
  frame = 0
const views = Array.from(root.querySelectorAll<HTMLButtonElement>('#views button'))
function request() {
  if (!frame) frame = requestAnimationFrame(render)
}
function render() {
  frame = 0
  const target = 2 ** input('count').valueAsNumber
  if (gpu.count < target) gpu.advance(Math.min(4, target - gpu.count))
  draw(domain, gpu.count, view)
  status.hidden = true
  el('samples').textContent =
    view === 1
      ? 'Exact contours · spacing 0.1'
      : view === 2
        ? 'Absolute error · gold ≥ 0.083'
        : gpu.count + ' GPU walks per point'
  if (gpu.count < target) request()
}
function circle(x: number, y: number, r: number, style: string) {
  return `<circle cx="${x}" cy="${y}" r="${r}" class="${style}"/>`
}
function example() {
  const path: Circle[] = []
  const hot = walk(domain, x, y, Math.random, path)
  const end = path.at(-1)!
  svg.innerHTML =
    circle(0, 0, 1, 'outer') +
    circle(domain.c, 0, domain.r, 'inner') +
    (visible
      ? path.map(p => circle(p.x, p.y, p.r, 'jump')).join('') +
        `<polyline points="${path.map(p => p.x + ',' + p.y).join(' ')}"/>` +
        circle(end.x, end.y, 0.018, 'end')
      : '') +
    circle(x, y, 0.024, 'start')
  el('result').textContent = visible
    ? path.length - 1 + ' jumps · ' + (hot ? 'inner wall (1)' : 'outer wall (0)')
    : 'Select a point in the ring'
  el('trace').setAttribute('aria-pressed', String(visible))
}
function probe() {
  let hits = 0
  for (let i = 0; i < 4096; i++) hits += walk(domain, x, y, Math.random)
  el('prob').textContent = (hits / 4096).toFixed(3)
  el('exact').textContent = exact(domain, x, y).toFixed(3)
  example()
}
function update() {
  views.forEach((b, i) => b.setAttribute('aria-pressed', String(i === view)))
  el('caption').textContent = 'Choose a starting point · outer 0 / inner 1'
  el('a').textContent = domain.a.toFixed(2)
  el('n').textContent = String(2 ** input('count').valueAsNumber)
  for (const s of root.querySelectorAll('input'))
    s.style.setProperty('--progress', (100 * s.valueAsNumber) / +s.max + '%')
  request()
}
function reset() {
  domain = annulus(input('offset').valueAsNumber / 100)
  if (Math.hypot(x - domain.c, y) <= domain.r) {
    x = -0.51
    y = 0
  }
  gpu.reset(domain)
  probe()
  update()
}
views.forEach(
  (b, i) =>
    (b.onclick = () => {
      view = i
      update()
    }),
)
input('offset').oninput = reset
input('count').oninput = () => {
  if (2 ** input('count').valueAsNumber < gpu.count) gpu.reset(domain)
  update()
}
svg.onpointerdown = e => {
  const rect = svg.getBoundingClientRect()
  const u = (2 * (e.clientX - rect.left)) / rect.width - 1,
    v = (2 * (e.clientY - rect.top)) / rect.height - 1
  if (Math.hypot(u, v) >= 1 || Math.hypot(u - domain.c, v) <= domain.r) return
  x = u
  y = v
  probe()
}
el('again').onclick = () => {
  visible = true
  example()
}
el('trace').onclick = () => {
  visible = !visible
  example()
}
el('reset').onclick = () => {
  x = -0.31
  y = -0.09
  view = 0
  visible = true
  input('offset').value = '48'
  input('count').value = '9'
  reset()
}
el('why').onclick = () => root.querySelector('dialog')!.showModal()
el('mode').onclick = () => {
  const dark = root.classList.toggle('dark')
  el('mode').innerHTML = icon(dark ? 'sun' : 'moon')
  el('mode').title = dark ? 'Light mode' : 'Dark mode'
  el('mode').setAttribute('aria-label', el('mode').title)
}
new ResizeObserver(request).observe(canvas)
reset()
