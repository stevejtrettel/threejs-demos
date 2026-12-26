import '../_shared/equations/study.css'
import './style.css'
import { evolve, shapes, sample, type Shape, type Loop } from './model.ts'

document.title = 'Curve shortening'
document.body.innerHTML = `<main>
<header><a href="../ddg/">← Surface flows</a><button id="why">The mathematics</button><a href="../geometric-flows/">Geometric flows →</a></header>
<article><h1>Curve <em>shortening</em></h1><div class="tools">
<select id="shape" aria-label="Initial curve">${shapes.map(s => '<option>' + s + '</option>').join('')}</select>
<select id="count" aria-label="Samples"><option value="128">128 points</option><option value="512" selected>512 points</option><option value="1024">1,024 points</option></select>
</div></article>
<div class="layout">
<figure><canvas id="path" aria-label="Time slices of the evolving curve"></canvas>
<div class="legend"><span>Positive curvature</span><span>Negative curvature</span><span id="exact">Exact curve</span></div>
</figure>
<aside>
<h2>Signed curvature</h2>
<canvas id="plot" aria-label="Signed curvature against fraction of arc length"></canvas>
<div class="legend">Distance along the loop →</div>
<p id="phase"></p>
<dl><dt>Area</dt><dd id="area"></dd><dt>Area error</dt><dd id="error"></dd>
<dt>Roundness</dt><dd id="ratio"></dd><dt>Longest / shortest edge</dt><dd id="spacing"></dd></dl>
<label><input type="checkbox" id="skew"> Uneven initial sampling</label>
<label><input type="checkbox" id="points"> Show vertices</label>
<label><input type="checkbox" id="normalize"> Hold displayed area fixed</label>
</aside></div>
<footer><button id="play">Play</button><input id="time" type="range" min="0" step="1" aria-label="Flow time"><output></output></footer>
<dialog><form method="dialog"><button>Close</button></form>
<h2>Following curvature</h2>
<p>Each point moves in the inward normal direction at speed equal to signed curvature. Concave arcs move outward. The thin curves record earlier times. The dot marks the start of the curvature plot.</p>
<p>For a parameter u, solve Xₜ = Xᵤᵤ / |Xᵤ|². Its tangential velocity changes sampling. Each step freezes the metric and solves a cyclic tridiagonal system. Two half steps and one full step give an extrapolated position. The slider takes smaller time steps near the start and near extinction.</p>
<p>The signed turning of a simple counterclockwise loop is 2π. Thus the smooth enclosed area falls by 2π per unit time. Area error compares polygon area with A₀ − 2πt. Roundness is 4πA / L². Holding the displayed area fixed only rescales the drawing.</p>
<p>The unit circle has radius √(1 − 2t). The Angenent oval satisfies cos x = exp(t − 3) cosh y. A dashed outline shows these exact solutions. The study stops at 96% of the predicted lifetime.</p>
</dialog></main>`
const el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement
const slider = input('time')
const mint = '#78f2d0',
  coral = '#ff8e80',
  gold = '#ffda94'
let frames: ReturnType<typeof evolve>, shape: Shape, extent: number
let running = false,
  start = 0
function context(id: string) {
  const canvas = el(id) as HTMLCanvasElement
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    dpr = Math.min(2, window.devicePixelRatio)
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
  }
  const c = canvas.getContext('2d')!
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  c.clearRect(0, 0, w, h)
  return { c, w, h }
}
function draw() {
  const j = +slider.value,
    f = frames[j]!
  const { c, w, h } = context('path')
  const normalized = input('normalize').checked
  const zoom = (0.435 * Math.min(w, h)) / extent
  const scale = (area: number) => zoom * (normalized ? Math.sqrt(frames[0]!.area / area) : 1)
  c.translate(w / 2, h / 2)
  c.scale(1, -1)
  c.lineJoin = 'round'
  function outline(x: Loop, z: number) {
    c.beginPath()
    for (let i = 0; i < x.length; i += 2) c.lineTo(z * x[i]!, z * x[i + 1]!)
    c.closePath()
  }
  c.lineWidth = 1
  for (let i = 0; i < j; i += 12) {
    const past = frames[i]!
    outline(past.x, scale(past.area))
    c.strokeStyle = i === 0 ? '#b6d2ed91' : '#85cdea35'
    c.stroke()
  }
  const z = scale(f.area)
  outline(f.x, z)
  c.fillStyle = '#58f4cc10'
  c.fill()
  c.lineWidth = 3
  c.lineCap = 'round'
  const n = f.curvature.length
  for (let i = 0; i < n; i++) {
    const k = (i + 1) % n
    c.strokeStyle = f.curvature[i]! + f.curvature[k]! < 0 ? coral : mint
    c.beginPath()
    c.moveTo(z * f.x[2 * i]!, z * f.x[2 * i + 1]!)
    c.lineTo(z * f.x[2 * k]!, z * f.x[2 * k + 1]!)
    c.stroke()
  }
  const exact = shape === 'Circle' || shape === 'Angenent oval'
  el('exact').hidden = !exact
  if (exact) {
    outline(sample(shape, 512, 0, f.time), z)
    c.setLineDash([5, 5])
    c.strokeStyle = '#162337'
    c.lineWidth = 1.5
    c.stroke()
    c.setLineDash([])
  }
  for (let i = 0; i < (input('points').checked ? n : 1); i++) {
    c.beginPath()
    c.arc(z * f.x[2 * i]!, z * f.x[2 * i + 1]!, i ? 1.6 : 4.5, 0, 2 * Math.PI)
    c.fillStyle = i ? '#173047' : gold
    c.fill()
  }
  const { c: g, w: width, h: height } = context('plot')
  const min = Math.min(...f.curvature),
    max = Math.max(...f.curvature)
  const top = Math.max(0, max),
    bottom = Math.min(min, 0)
  const y = (k: number) => 14 + ((height - 28) * (top - k)) / (top - bottom)
  g.font = '12px system-ui'
  g.fillStyle = '#bdd4e0'
  for (const k of new Set([top, 0, bottom])) {
    if (k && Math.abs(y(k) - y(0)) < 14) continue
    g.fillText(k.toFixed(2), 0, y(k) + 4)
    g.strokeStyle = k ? '#ffffff22' : '#ffffff66'
    g.beginPath()
    g.moveTo(40, y(k))
    g.lineTo(width, y(k))
    g.stroke()
  }
  const gradient = g.createLinearGradient(0, 0, 0, height)
  gradient.addColorStop(y(0) / height, mint)
  gradient.addColorStop(y(0) / height, coral)
  g.strokeStyle = gradient
  g.lineWidth = 2
  g.beginPath()
  for (let i = 0; i <= n; i++)
    g.lineTo(40 + ((width - 42) * f.arc[i]!) / f.length, y(f.curvature[i % n]!))
  g.stroke()
  el('phase').textContent =
    min < 0 ? 'Concave arcs move outward.' : 'Every sampled turn is nonnegative.'
  el('phase').style.color = min < 0 ? coral : mint
  el('area').textContent = f.area.toFixed(5)
  el('error').textContent = f.areaError.toExponential(2)
  el('ratio').textContent = f.roundness.toFixed(5)
  el('spacing').textContent = f.spacing.toFixed(2)
  document.querySelector('output')!.textContent = 't = ' + f.time.toFixed(4)
}
function stop() {
  running = false
  el('play').textContent = 'Play'
}
function reset() {
  stop()
  shape = input('shape').value as Shape
  frames = evolve(shape, +input('count').value, input('skew').checked ? 0.65 : 0)
  extent = Math.max(...frames[0]!.x.map(Math.abs))
  slider.max = String(frames.length - 1)
  slider.value = '55'
  draw()
}
let animation = 0
function tick(now: number) {
  if (!running) return
  const j = Math.min(frames.length - 1, Math.floor((now - start) / 22))
  slider.value = String(j)
  draw()
  if (j === frames.length - 1) stop()
  else animation = requestAnimationFrame(tick)
}
el('play').onclick = () => {
  if (running) return stop()
  cancelAnimationFrame(animation)
  if (slider.value === slider.max) slider.value = '0'
  start = performance.now() - 22 * Number(slider.value)
  running = true
  el('play').textContent = 'Pause'
  animation = requestAnimationFrame(tick)
}
slider.oninput = () => {
  stop()
  draw()
}
for (const id of ['shape', 'count', 'skew']) el(id).onchange = reset
for (const id of ['normalize', 'points']) el(id).onchange = draw
el('why').onclick = () => {
  stop()
  document.querySelector('dialog')!.showModal()
}
reset()
new ResizeObserver(draw).observe(el('path'))
