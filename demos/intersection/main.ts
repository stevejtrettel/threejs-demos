import './style.css'
import { examples, model, vivianiLift, blowDown } from './models.ts'
import { correct, trace, add, distance, norm, dot, type V } from './trace.ts'
import { scene } from './scene.ts'

document.title = 'Surface intersections · Steve Trettel'
document.body.innerHTML = `<main>
<aside>
<header><a href="../find-curve/">← Find a curve</a><button id="why">The mathematics</button></header>
<h1>Surface <em>intersections</em></h1>
<select id="example" aria-label="Example">${examples.map((e) => '<option>' + e.name + '</option>').join('')}</select>
<div id="sheets"><label><input type="checkbox" checked id="f"><span></span></label><label><input type="checkbox" checked id="g"><span></span></label></div>
<label>Parameter <i>a</i> <output id="amount"></output><input type="range" id="a" step=".01"></label>
<label>Max step <output id="size"></output><input type="range" id="h" min=".015" max=".2" step=".005" value=".08"></label>
<div class="row"><b>Projection</b><nav>${['xy', 'xz', 'yz'].map((name) => '<button>' + name + '</button>').join('')}</nav></div>
<canvas id="flat" aria-label="Projected trace. Click the curve to seek."></canvas>
<p id="note"></p><label id="liftOption" hidden><input id="lift" type="checkbox"> Continue through tangency · v = y/z</label><div id="jump"></div>
</aside>
<section>
<header><span id="status">Preparing scene…</span><button id="reset">Reset view</button></header>
<canvas id="space" aria-label="Intersection of two surfaces. Drag to orbit and scroll to zoom."></canvas>
<footer>
<div class="row"><label><input type="checkbox" id="frame">Normals &amp; tangent</label><span id="angle"></span></div>
<div class="row"><button id="play">Pause</button><input id="time" aria-label="Distance along trace" type="range" min="0" max="1" step="any"><button id="step">Step →</button></div>
<div class="row data"><span id="point"></span><span id="error"></span></div>
</footer></section>
<dialog><form method="dialog"><button>Close</button></form>
<h2>Following two equations</h2><p><a href="../atlas/">Explore two-dimensional continuation ↗</a></p>
<p>At a regular intersection of F = 0 and G = 0, the cross product ∇F × ∇G gives the tangent direction. Switch on the frame to see both unit normals and the gold tangent. The acute angle between the tangent planes reaches zero when the normals become parallel.</p>
<p>Predict a step along the unit tangent. Newton’s method solves both surface equations in the plane through the prediction perpendicular to that tangent. Shorten steps when the correction is large, the tangent turns sharply or the sine of the angle changes rapidly. Step visits accepted samples. During playback we interpolate by chord length and correct back onto both surfaces.</p>
<p>Closure requires a return to the initial normal plane near the seed with aligned tangents. Rank loss is a numerical warning near tangency. Each run follows one seeded component, with no guarantee of finding others. The translucent meshes are independent drawings of the equations.</p>
<h3>Three experiments</h3>
<p>Eliminate z from the lifted cubic to get y² = x²(x + a). Where x ≠ 0, z = y/x is the blow-up coordinate. The white rings mark the two lifts of the node. Move a through zero and compare xy with xz. The trace ends at x = 1.</p>
<p>For the sphere and saddle, start on the equator at (1, 0, 0). Follow the loop through its height extrema without using height as a parameter.</p>
<p>For Viviani’s curve set a = 1. At (1, 0, 0) the normals align. Subtracting the two equations gives x = 1 − z², then y² = z²(1 − z²). Enable continuation to set v = y/z. Solve x = 1 − z² and v² = x in (x, v, z), then draw (x, zv, z). At z = 0 the two values v = ±1 give distinct spatial tangents. The angle and residual always refer to the original surfaces. Try a just above and below 1.</p></dialog></main>`

const el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement
const flat = el('flat') as HTMLCanvasElement,
  ctx = flat.getContext('2d')!
const example = el('example') as HTMLSelectElement
const nav = document.querySelectorAll<HTMLButtonElement>('nav button')
const a = input('a'),
  h = input('h'),
  time = input('time')
const view = await scene(el('space') as HTMLCanvasElement)
let lifted = false
let side = 1,
  axes = 0,
  playing = true,
  dirty = true,
  progress = 0
let coordinates: V[]
let m: ReturnType<typeof model>, path: ReturnType<typeof trace>, lengths: number[], length: number

function play(on: boolean) {
  playing = on
  el('play').textContent = on ? 'Pause' : 'Play'
}
function seek(t: number) {
  progress = t
  dirty = true
  play(false)
}
function rebuild() {
  const index = example.selectedIndex
  m = model(index, +a.value, side)
  const singular = index === 2 && +a.value === 1
  el('liftOption').hidden = !singular
  lifted = singular && input('lift').checked
  path = trace(lifted ? vivianiLift : m.pair, m.seed, {
    step: +h.value,
    sections: lifted ? [-2, 0, 2] : m.sections,
  })
  const { samples, ends } = path
  const projected = lifted ? samples.map((s) => ({ ...s, ...blowDown(s) })) : samples
  coordinates = projected.map((s) => s.p)
  lengths = [0]
  for (let i = 1; i < samples.length; i++)
    lengths.push(lengths[i - 1]! + distance(coordinates[i - 1]!, coordinates[i]!))
  length = lengths.at(-1)!
  const events: number[] = []
  const jump = el('jump')
  jump.replaceChildren()
  function action(text: string, run: () => void) {
    const button = document.createElement('button')
    button.textContent = text
    button.onclick = run
    jump.append(button)
    return button
  }
  if (index === 0 && +a.value > 0) {
    for (const z of m.sections.slice(1, -1)) {
      const i = samples.findIndex((s) => Math.abs(s.p[2] - z) < 1e-9)
      if (i < 0) continue
      events.push(i)
      action('z = ' + z.toFixed(3), () => seek(lengths[i]! / length))
    }
  }
  if (lifted) {
    samples.forEach(({ p }, i) => {
      if (Math.abs(p[2]) < 1e-9) action('v = ' + Math.sign(p[1]), () => seek(lengths[i]! / length))
    })
  } else if (index === 2)
    for (const pole of [1, -1]) {
      action(pole > 0 ? 'North seed' : 'South seed', () => {
        side = pole
        progress = 0
        rebuild()
      }).setAttribute('aria-pressed', String(side === pole))
    }
  if (index === 2 && !singular)
    action('a = 1', () => {
      a.value = '1'
      rebuild()
    })
  view.build(m, projected, ends.includes('closed'), events)
  document.querySelectorAll('#sheets span').forEach((s, i) => (s.textContent = m.equations[i]!))
  el('note').textContent = lifted
    ? 'The lifted curve closes. Its two passes through (1, 0, 0) have different tangents.'
    : m.note
  el('status').textContent =
    [...new Set(ends)].join(' / ') +
    '  ·  ' +
    (samples.length - 1) +
    ' steps  ·  length ' +
    length.toFixed(3)
  el('amount').textContent = (+a.value).toFixed(2)
  el('size').textContent = (+h.value).toFixed(3)
  dirty = true
}
function select() {
  const preset = examples[example.selectedIndex]!
  a.min = String(preset.min)
  a.max = String(preset.max)
  a.value = String(preset.a)
  side = 1
  progress = 0
  rebuild()
}
function project(p: V) {
  const w = flat.clientWidth,
    height = flat.clientHeight,
    s = Math.min(w, height) / (2.18 * m.radius)
  return [w / 2 + p[axes === 2 ? 1 : 0] * s, height / 2 - p[axes === 0 ? 1 : 2] * s] as const
}
function plot(point: V) {
  const w = flat.clientWidth,
    height = flat.clientHeight
  const ratio = Math.min(2, devicePixelRatio)
  if (flat.width !== Math.round(w * ratio) || flat.height !== Math.round(height * ratio)) {
    flat.width = Math.round(w * ratio)
    flat.height = Math.round(height * ratio)
  }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.clearRect(0, 0, w, height)
  ctx.strokeStyle = '#b7e2ff32'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(0, height / 2)
  ctx.lineTo(w, height / 2)
  ctx.moveTo(w / 2, 0)
  ctx.lineTo(w / 2, height)
  ctx.stroke()
  ctx.fillStyle = '#bdd4df'
  ctx.font = 'italic 16px Georgia'
  const label = nav[axes]!.textContent!
  ctx.fillText(label[0]!, w - 17, height / 2 - 7)
  ctx.fillText(label[1]!, w / 2 + 7, 16)
  ctx.beginPath()
  for (const p of coordinates) ctx.lineTo(...project(p))
  ctx.strokeStyle = '#ffbf59'
  ctx.lineWidth = 2.5
  ctx.lineJoin = 'round'
  ctx.stroke()
  const [x, y] = project(point)
  ctx.beginPath()
  ctx.arc(x, y, 5, 0, 2 * Math.PI)
  ctx.fillStyle = '#fffbea'
  ctx.strokeStyle = '#162431'
  ctx.stroke()
  ctx.fill()
}
function render() {
  const { samples } = path
  const s = length * progress
  const i = Math.max(
    1,
    lengths.findIndex((d) => d >= s),
  )
  const u = samples[i - 1]!,
    v = samples[i]!
  const fraction = (s - lengths[i - 1]!) / (lengths[i]! - lengths[i - 1]!)
  const p = add(u.p, add(v.p, u.p, -1), fraction)
  const current =
    fraction < 1e-9 ? u : fraction > 1 - 1e-9 ? v : (correct(lifted ? vivianiLift : m.pair, p, u.t) ?? u)
  const { p: point, t } = lifted ? blowDown(current) : current
  const [f, n] = m.pair[0](point),
    [g, b] = m.pair[1](point)
  view.draw(point, input('frame').checked ? [n, b, t] : [], [input('f').checked, input('g').checked])
  plot(point)
  time.value = String(progress)
  el('point').textContent =
    '(' + point.map((x) => (Math.abs(x) < 0.0005 ? 0 : x).toFixed(3)).join(', ') + ')'
  el('error').textContent = 'Residual ' + Math.hypot(f, g).toExponential(1)
  el('angle').textContent =
    'Plane angle ' +
    ((Math.acos(Math.min(1, Math.abs(dot(n, b)) / (norm(n) * norm(b)))) * 180) / Math.PI).toFixed(2) +
    '°'
}
nav.forEach(
  (btn, i) =>
    (btn.onclick = () => {
      axes = i
      nav.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)))
      dirty = true
    }),
)
flat.onclick = (e) => {
  let best = Infinity
  coordinates.forEach((p, i) => {
    const [x, y] = project(p)
    const d = Math.hypot(x - e.offsetX, y - e.offsetY)
    if (d < best) {
      best = d
      seek(lengths[i]! / length)
    }
  })
}
input('lift').onchange = () => {
  progress = 0
  rebuild()
}
a.oninput = h.oninput = rebuild
example.onchange = select
el('reset').onclick = () => {
  view.reset()
  dirty = true
}
el('play').onclick = () => {
  if (progress >= 1) progress = 0
  play(!playing)
}
el('step').onclick = () => seek((lengths.find((d) => d > progress * length + 1e-10) ?? 0) / length)
time.oninput = () => seek(+time.value)
el('why').onclick = () => {
  play(false)
  document.querySelector('dialog')!.showModal()
}
view.onChange(() => (dirty = true))
for (const id of ['frame', 'f', 'g']) input(id).oninput = () => (dirty = true)
new ResizeObserver(() => (dirty = true)).observe(el('space'))
nav[0]!.click()
select()
let last = performance.now()
function animate(now: number) {
  if (playing) {
    progress += Math.min(0.05, (now - last) / 1000) / 13
    if (progress >= 1) {
      if (path.ends.includes('rank loss')) {
        progress = 1
        dirty = true
        play(false)
      } else progress %= 1
    }
  }
  last = now
  if (playing || dirty) {
    render()
    dirty = false
  }
  requestAnimationFrame(animate)
}
requestAnimationFrame(animate)
