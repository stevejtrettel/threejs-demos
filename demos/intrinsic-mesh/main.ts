import '../_shared/equations/study.css'
import '../ddg/style.css'
import './style.css'
import { scene } from '../ddg/scene.ts'
import { example, field, Intrinsic, transfer } from './model.ts'
import { length } from '../ddg/mesh.ts'

document.title = 'Intrinsic triangulation'
document.body.innerHTML = `<main>
<header><a href="../geometric-flows/">← Geometric flows</a><button id="why">The mathematics</button><a href="../half-edge/">Half-edge lab →</a></header>
<div class="study"><aside>
<h1>Intrinsic <em>meshes</em></h1>
<select id="view" aria-label="Surface"><option>Folded patch</option><option selected>Twisted torus</option><option>Ellipsoid</option></select>
<div id="tune"><button id="play">Replay</button><output></output><input id="amount" aria-label="Flips applied" type="range" min="0" step="1"></div>
<dl id="metrics"></dl>
<div id="fold" hidden><label>Fold angle <output id="degrees"></output><input id="angle" type="range" min="0" max="104" value="76"></label><span id="chord"></span></div>
<label><input type="checkbox" id="now" checked> Current edges · dark</label>
<label><input type="checkbox" id="old"> Original edges · ivory</label>
<label><input type="checkbox" id="lines"> Field contours</label>
<select id="field" aria-label="Scalar field"><option>Original field</option><option>Keep vertex values</option><option selected>L² projection</option></select>
<div id="result" role="status"></div>
<p id="hint">Drag to orbit. Compare the two triangulations on the same surface.</p>
</aside><canvas aria-label="Common subdivision of the two meshes"></canvas></div>
<dialog><form method="dialog"><button>Close</button></form>
<h2>Change the triangles, keep the metric</h2>
<p>Unfold the faces on either side of an edge. If the opposite angles sum to more than π, the sum of their cotangents is negative. Replace the shared edge with the other diagonal when the unfolded patch is convex and that diagonal is free. Recheck its neighbors.</p>
<p>On the folded patch, turn on both edge sets. The new edge crosses the original crease. Its length comes from the unfolded triangles. The straight chord through space is shorter.</p>
<p>Each piece of the common subdivision has coordinates in both meshes. Dark and ivory lines use those two sets of coordinates. The triangle count in the solver stays constant. The renderer cuts triangles into smaller pieces to preserve the creases.</p>
<p>Keeping the same vertex values changes the interpolant between them. L² projection minimizes integrated squared error against the original piecewise linear field. It preserves the integral up to solver tolerance and can overshoot the original range. Here the field error is the square root of the integrated squared difference.</p></dialog></main>`
const el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement
const index = (id: string) => (el(id) as HTMLSelectElement).selectedIndex
const slider = input('amount')
const play = el('play') as HTMLButtonElement
let viewer: Awaited<ReturnType<typeof scene>>
let initial: Intrinsic, values: Float64Array, base: ReturnType<Intrinsic['stats']>
let animation = 0
function stop() {
  cancelAnimationFrame(animation)
  animation = 0
  play.textContent = index('view') ? 'Replay' : +slider.value ? 'Undo flip' : 'Flip edge'
}
function reset() {
  if (!viewer) return
  initial = new Intrinsic(example(index('view'), (+input('angle').value * Math.PI) / 360))
  values = field(initial.mesh)
  base = initial.stats(values)
  slider.value = slider.max = String(new Intrinsic(initial.mesh).delaunay())
  input('old').checked = !index('view')
  stop()
  draw()
}
function draw() {
  if (!initial) return
  const tri = new Intrinsic(initial.mesh)
  const count = tri.delaunay(+slider.value)
  document.querySelector('output')!.textContent = count + ' / ' + slider.max + ' flips'
  const stats = tri.stats(values)
  const { parts, projected, compare } = transfer(tri, values)
  const mode = index('field')
  const target = mode === 2 ? projected : values
  const { error, drift } = compare(target)
  const size = 3 * parts.length
  const x = new Float64Array(3 * size),
    scalar = new Float64Array(size)
  const old = new Float32Array(x.length),
    now = new Float32Array(x.length)
  let j = 0
  for (const { source, ids, corners } of parts) {
    for (const p of corners) {
      old.set(p.old, 3 * j)
      now.set(p.now, 3 * j)
      for (let k = 0; k < 3; k++) {
        const a = source[k]!
        scalar[j] = scalar[j]! + (mode === 0 ? p.old[k]! * values[a]! : p.now[k]! * target[ids[k]!]!)
        for (let l = 0; l < 3; l++) x[3 * j + l] = x[3 * j + l]! + p.old[k]! * tri.mesh.x[3 * a + l]!
      }
      j++
    }
  }
  const faces = Uint32Array.from({ length: size }, (_, i) => i)
  viewer.show({ x, faces }, scalar, -1, { old, now })
  style()
  function row(name: string, a: number, b: number, suffix = '') {
    return '<dt>' + name + '</dt><dd>' + a + suffix + ' → ' + b + suffix + '</dd>'
  }
  el('metrics').innerHTML =
    row('Negative weights', base.negative, stats.negative) +
    row('Smallest angle', +base.minAngle.toFixed(2), +stats.minAngle.toFixed(2), '°') +
    row('Surface area', +base.area.toFixed(5), +stats.area.toFixed(5))
  el('result').textContent =
    mode === 0
      ? 'Original interpolant on ' + parts.length + ' pieces'
      : 'L² error ' + error.toPrecision(3) + ' · integral drift ' + drift.toExponential(1)
  el('fold').hidden = !!index('view')
  if (!index('view')) {
    const e = initial.inspect(initial.key(0, 1))!
    el('degrees').textContent = input('angle').value + '°'
    el('chord').textContent =
      'Replacement edge ' + e.diagonal.toFixed(3) + ' · chord ' + length(tri.mesh.x, e.c, e.d).toFixed(3)
  }
}
function style() {
  viewer?.style(input('now').checked, input('lines').checked, 0, input('old').checked)
}
play.onclick = () => {
  if (animation) return stop()
  if (!index('view')) {
    slider.value = +slider.value ? '0' : '1'
    stop()
    draw()
    return
  }
  if (slider.max === slider.value) slider.value = '0'
  const start = performance.now() - (6000 * Number(slider.value)) / Number(slider.max)
  play.textContent = 'Pause'
  function tick(now: number) {
    const j = Math.min(+slider.max, Math.floor((+slider.max * (now - start)) / 6000))
    if (j !== +slider.value) {
      slider.value = String(j)
      draw()
    }
    if (j === +slider.max) stop()
    else animation = requestAnimationFrame(tick)
  }
  animation = requestAnimationFrame(tick)
}
slider.oninput = () => {
  stop()
  draw()
}
el('view').onchange = reset
el('angle').oninput = () => {
  initial = new Intrinsic(example(0, (+input('angle').value * Math.PI) / 360))
  draw()
}
el('field').onchange = draw
for (const id of ['now', 'old', 'lines']) el(id).onchange = style
el('why').onclick = () => {
  stop()
  document.querySelector('dialog')!.showModal()
}
play.disabled = slider.disabled = true
scene(document.querySelector('canvas')!, () => {}, true)
  .then((v) => {
    viewer = v
    play.disabled = slider.disabled = false
    reset()
  })
  .catch((e) => (el('result').textContent = String(e)))
