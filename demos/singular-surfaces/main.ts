import './style.css'
import { scene } from './scene.ts'
import { tangentCone } from './implicit.ts'
import { quartic, description } from './quartic.ts'
import type { V } from '../intersection/trace.ts'
import { path } from './maps.ts'

document.title = 'Singular surfaces · Steve Trettel'
const buttons = (id: string, names: string[]) =>
  '<nav id="' + id + '">' + names.map((s) => '<button>' + s + '</button>').join('') + '</nav>'
document.body.innerHTML = `<main><aside>
<header><a href="../atlas/#quartic">← Surface atlas</a><button id="why">The mathematics</button></header>
<h1>Singular <em>surfaces</em></h1>
${buttons('mode', ['Morse', 'Blow-up', 'Links'])}
<article>
<h2>Σ (xᵢ² − 1)² = a</h2>
<p>Follow the changing level set. Pause at a critical value to inspect the points where the gradient vanishes.</p>
<small>Critical values</small>
${buttons('critical', ['0', '1', '2', '3'])}
<p id="hessian"></p>
<label>Cutaway <output id="sliceOut"></output><input type="range" min="0" max="90" value="0" id="slice"></label>
<label><input type="checkbox" checked id="markers"> Mark cone points</label>
<button id="inspect">Inspect the local link ↗</button>
</article>
<article hidden>
<h2 id="equation"></h2>
${buttons('map', ['Double cone', 'Whitney umbrella'])}
<p id="mapText"></p>
<small>Visits to the singular set</small>
${buttons('visits', ['First visit', 'Second visit'])}
<p id="coordinate"></p>
</article>
<article hidden>
<h2>Surface ∩ sphere</h2>
<select id="center" aria-label="Center"><option>Regular point</option><option selected>Index 1 · saddle</option><option>Index 2 · saddle</option><option>Index 3 · maximum</option><option>Index 0 · minimum</option></select>
<p id="local"></p>
${buttons('fill', ['Excise', 'Reconstruct'])}
<p id="explain"></p>
<label id="quadratic"><input type="checkbox" id="cone"> Use the Hessian cone</label><label><input type="checkbox" id="sphere" checked> Show sampling sphere</label>
<label><input type="checkbox" id="mesh" checked> Show triangles</label>
</article>
</aside>
<section>
<header id="captions"><span id="left"></span><span id="right"></span></header>
<canvas id="space" aria-label="Drag to rotate and scroll to zoom"></canvas>
<div id="status"></div>
<footer><button id="play">Pause</button><label><span id="quantity"></span><output id="value"></output><input id="position" type="range"></label></footer>
</section>
<dialog><form method="dialog"><button>Close</button></form>
<h2>Where the tangent plane fails</h2>
<h3>Morse levels</h3>
<p>For F = Σ (xᵢ² − 1)² each coordinate of a critical point is 0 or ±1. The Hessian is diagonal with entries 12xᵢ² − 4. Every zero coordinate contributes one negative direction and adds one to F.</p>
<p>Eight minima give eight balls. Twelve saddles attach tubes along the edges of a cube, leaving five handles. At level two six more saddles separate the inner and outer shells. At three the inner shell shrinks to a point. Use the cutaway to see it.</p>
<p>The drawing uses a sampled scalar field, tetrahedral subdivision and Newton refinement on bracketed edges. A separate Newton search solves ∇F = 0 using a numerical Hessian. The captions use the known quartic topology. The grid includes its critical coordinates. A coarse grid can miss a small component or connect sheets incorrectly.</p>
<h3>Blowing up</h3>
<p>Substitute x = su, y = sv, z = s into x² + y² = z². Cancel s² to get a cylinder u² + v² = 1. The gold circle at s = 0 maps to the cone point. Both views follow the same white path.</p>
<p>For the Whitney umbrella substitute x = ty, cancel y² and obtain z = t². Write y = s. The map (t,s) ↦ (ts,s,t²) identifies opposite t on the line s = 0. It loses rank at the origin. The pink negative z-axis satisfies the real equation but lies outside this parametrized sheet. The image is centered vertically for display.</p>
<h3>Using the link</h3>
<p>Search latitude and longitude edges of a sphere centered at p for sign changes of F − F(p). Correct onto both equations and trace each uncovered intersection in space. A regular point has one local circle. Each ordinary cone has two. An isolated maximum has an empty link.</p>
<p>Excise leaves the central ball open. Reconstruct continues the loops inward on concentric spheres using the previous curve tangent to constrain each correction. The last rings join the marked center separately. For the saddles, switch to the cone dᵀHd = 0 using the numerical Hessian at the center. Compare the link shapes as the radius shrinks. We assume a conical neighborhood. Finite sampling can miss loops, and a change of topology within the ball can invalidate that assumption.</p>
</dialog></main>`
const el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement
const slider = input('position'),
  center = el('center') as HTMLSelectElement
let dirty = true,
  update = true,
  playing = true,
  mode = 0,
  umbrella = false,
  fill = true
const view = await scene(el('space') as HTMLCanvasElement, () => (dirty = true))
// Pick representative roots from the survey, favoring the positive octant.
const selectedRoots = [1, 2, 3, 0].map((a) => {
  const candidates = view.roots.filter((q) => Math.abs(q.value - a) < 1e-8)
  const score = ([x, y, z]: V) => x + 2 * y + 2 * z - 10 * Math.abs(x - (a === 2 ? 1 : 0))
  return candidates.sort((u, v) => score(v.p) - score(u.p))[0]!
})
const centers: V[] = [[Math.SQRT2, 1, 1], ...selectedRoots.map((root) => root.p)]
const positions = [0.65, 0.12, 0.32]
let direction = 1,
  hold = 0
function mark(id: string, i: number) {
  el(id)
    .querySelectorAll('button')
    .forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)))
}
function bind(id: string, fn: (i: number) => void) {
  el(id)
    .querySelectorAll('button')
    .forEach(
      (b, i) =>
        (b.onclick = () => {
          fn(i)
          update = true
        }),
    )
}
function play(on: boolean) {
  playing = on
  el('play').textContent = on ? 'Pause' : 'Play'
}
function seek(v: number) {
  hold = 0
  play(false)
  positions[mode] = v
  update = true
}
function choose(i: number) {
  mode = i
  hold = 0
  direction = 1
  document.querySelectorAll('article').forEach((a, j) => (a.hidden = i !== j))
  mark('mode', i)
  slider.min = i === 2 ? '0.08' : '0'
  slider.max = ['3.4', '1', '.48'][i]!
  slider.step = i === 1 ? '.001' : '.01'
  el('quantity').textContent = ['Level a', 'Path', 'Radius'][i]!
  slider.setAttribute('aria-label', el('quantity').textContent!)
  play(i !== 2)
  update = true
}
bind('mode', (i) => {
  history.replaceState(null, '', '#' + ['morse', 'blow-up', 'links'][i])
  choose(i)
})
bind('critical', seek)
bind('visits', (i) => seek(i / 2))
bind('map', (i) => {
  umbrella = !!i
  positions[1] = 0.12
  play(true)
})
bind('fill', (i) => (fill = !!i))
el('inspect').onclick = () => {
  const a = Math.round(positions[0]! * 100) / 100
  input('cone').checked = false
  center.selectedIndex = a === 0 ? 4 : a
  history.replaceState(null, '', '#links')
  choose(2)
}
el('why').onclick = () => {
  play(false)
  document.querySelector('dialog')!.showModal()
}
el('play').onclick = () => {
  hold = 0
  play(!playing)
}
slider.oninput = () => seek(+slider.value)
center.onchange = () => {
  update = true
}
for (const id of ['slice', 'markers', 'cone', 'sphere', 'mesh'])
  input(id).oninput = () => {
    update = true
  }
new ResizeObserver(() => (dirty = true)).observe(el('space'))
function show() {
  const v = mode === 1 ? positions[mode]! : Math.round(positions[mode]! * 100) / 100
  slider.value = String(v)
  el('value').textContent = mode === 1 ? Math.round(v * 100) + '%' : v.toFixed(2)
  el('right').textContent = mode === 1 ? 'Image' : 'Drag to rotate'
  if (mode === 0) {
    const a = v,
      slice = +input('slice').value
    view.morse(a, slice / 100, input('markers').checked)
    mark('critical', a)
    const roots = view.roots.filter((c) => Math.abs(c.value - a) < 1e-8)
    el('left').textContent = 'Quartic · ' + view.roots.length + ' critical points in space'
    el('status').textContent = description(a)
    el('sliceOut').textContent = slice + '%'
    el('hessian').textContent = roots.length
      ? roots.length +
        ' on this level · Hessian (' +
        roots[0]!.hessian
          .map((row, i) => Math.round(row[i]!))
          .sort((x, y) => x - y)
          .join(', ') +
        ')'
      : 'Regular level · no stationary points'
    el('inspect').hidden = !Number.isInteger(a)
  } else if (mode === 1) {
    view.resolve(umbrella, v)
    mark('map', +umbrella)
    el('left').textContent = umbrella ? 'Parameter plane' : 'Cylinder'
    el('equation').textContent = umbrella ? 'x² = y²z' : 'x² + y² = z²'
    el('mapText').textContent = umbrella
      ? 'The gold line folds onto a ray. Opposite points meet above the pinch. The pink handle has no preimage here.'
      : 'The entire gold circle collapses to a point. Compare the pink marker in the two views as it crosses the circle.'
    const [t, s] = path(umbrella, v)
    el('coordinate').textContent = (umbrella ? 't = ' : 'θ = ') + t.toFixed(2) + ' · s = ' + s.toFixed(2)
    el('status').textContent = umbrella ? '(t, s) ↦ (ts, s, t²)' : '(θ, s) ↦ (s cos θ, s sin θ, s)'
  } else {
    const i = center.selectedIndex,
      p = centers[i]!
    const saddle = i === 1 || i === 2
    el('quadratic').hidden = !saddle
    const cone = saddle && input('cone').checked
    const field = cone ? tangentCone(selectedRoots[i - 1]!) : quartic
    const { count, faces, failures, stopped } = view.links(
      field,
      p,
      v,
      fill,
      input('sphere').checked,
      input('mesh').checked,
    )
    mark('fill', +fill)
    el('left').textContent = (cone ? 'Hessian cone' : 'Local mesh') + ' · ' + faces + ' triangles'
    el('local').textContent =
      'Center ' +
      (i === 0 ? '(√2, 1, 1)' : '(' + p.map((x) => Math.round(x)).join(', ') + ')') +
      ' · level ' +
      (i === 0 ? 1 : i % 4)
    el('explain').textContent = !count
      ? 'No loops detected. At this extremum the level has an isolated point.'
      : fill
        ? 'Continue each loop inward and join its last ring to the center.'
        : 'Remove the central ball. The colored curves are the open boundaries.'
    el('status').textContent =
      count +
      ' closed ' +
      (count === 1 ? 'loop' : 'loops') +
      ' · ' +
      (failures || stopped
        ? failures + ' search failures, ' + stopped + ' stopped rings'
        : count === 2
          ? 'two local sheets'
          : count
            ? 'one local sheet'
            : 'isolated point')
  }
}
const fromHash = () => choose(location.hash === '#links' ? 2 : location.hash === '#blow-up' ? 1 : 0)
window.addEventListener('hashchange', fromHash)
fromHash()
let last = performance.now()
function tick(now: number) {
  const dt = Math.min(0.08, (now - last) / 1000)
  last = now
  if (playing && hold <= now) {
    const old = positions[mode]!,
      lo = +slider.min,
      hi = +slider.max
    let v = old + direction * dt * [0.27, 0.09, 0.085][mode]!
    if (mode === 1) v %= 1
    else if (v >= hi || v <= lo) {
      v = Math.min(hi, Math.max(lo, v))
      direction *= -1
      hold = now + 700
    } else if (mode === 0 && Math.floor(old) !== Math.floor(v) && !Number.isInteger(old)) {
      v = Math.round(v)
      hold = now + 1800
    }
    positions[mode] = v
    update ||= mode === 1 || Math.round(old * 100) !== Math.round(v * 100) || v === Math.round(v)
  }
  if (update) {
    show()
    update = false
    dirty = true
  }
  if (dirty) {
    view.draw()
    dirty = false
  }
  requestAnimationFrame(tick)
}
requestAnimationFrame(tick)
