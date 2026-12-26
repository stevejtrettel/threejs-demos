import '../_shared/equations/study.css'
import '../ddg/style.css'
import './style.css'
import * as T from 'three-study/webgpu'
import { triangleMesh } from 'kit/mesh-fields'
import { meshView } from '../_shared/studies/mesh-view.ts'
import { torus } from '../ddg/mesh.ts'
import { shorten, geodesicLength, R, r, type Winding } from './loop.ts'
import type { Result } from './worker.ts'

const winds: Winding[] = [
  [1, 0],
  [0, 1],
  [1, 1],
  [2, 1],
  [2, 3],
]
document.title = 'Geometric flows'
document.body.innerHTML = `<main>
<header><a href="../curve-shortening/">← Plane curves</a><button id="why">The mathematics</button><a href="../intrinsic-mesh/">Intrinsic meshes →</a></header>
<div class="study"><aside><h1>Geometric <em>flows</em></h1>
<select id="view" aria-label="Flow"><option value="Loop">Curve on a torus</option><option value="Ordinary">Mean curvature</option><option value="Normalized">Area-normalized mean curvature</option><option>Willmore</option></select>
<div id="loops">
<div class="tools"><select id="metric" aria-label="Metric"><option>Revolution</option><option>Flat</option></select>
<select id="wind" aria-label="Winding">${winds.map(w => '<option>(' + w.join(', ') + ')</option>').join('')}</select></div>
<label><input type="checkbox" id="wave" checked> Wavy start</label>
<label><input type="checkbox" id="ghost" checked> Show initial loop</label>
</div>
<div id="surfaces" hidden><div class="tools"><select id="shape" aria-label="Surface"><option>Torus</option><option>Sphere</option></select><select id="level" aria-label="Resolution"><option>Medium</option><option selected>Fine</option></select></div>
<label><input type="checkbox" id="ripple" checked> Rippled surface</label>
<label><input type="checkbox" id="mesh"> Triangles</label></div>
<div id="tune"><button id="play">Play</button><output></output><input id="amount" type="range" aria-label="Flow step" min="0" step="1"></div>
<div id="result" role="status"></div>
<div id="reference"></div><div id="caption"></div><canvas id="chart"></canvas>
<p id="hint"></p>
</aside><canvas id="world" aria-label="Evolving geometry"></canvas></div>
<dialog><form method="dialog"><button>Close</button></form><h2>What moves?</h2>
<p>For a curve on a fixed surface, use geodesic curvature in the tangent plane. In angular coordinates, solve Xₜ = (X″ + Γ(X′, X′)) / |X′|² with the metric of your choice. The revolution metric is (0.9 + 0.38 cos v)² du² + 0.38² dv². Flat replaces the first coefficient by 0.9². Both drawings use the same embedded torus.</p>
<p>Lift the loop to the angle plane. The endpoints differ by 2π(p, q). The displacement is periodic, so that difference survives every step. The gold line is the current curve, the pale one is its start. The horizontal axis follows u around the hole and the vertical follows v around the tube. Playback slows down the early evolution. The geodesic reference uses the flat straight line, the inner equator, or an independent integration of Clairaut’s relation for winding around the tube.</p>
<p>For surfaces the ordinary flow uses velocity −2H n. Normalized flow rescales about the area centroid after each step and recomputes the metric. This fixes total area while volume is free to change.</p>
<p>Willmore flow descends the discrete energy W = Σ Aᵢ Hᵢ². Differentiate both the cotangent operator and barycentric vertex areas. Two shifted solves stabilize the fourth-order evolution. Backtracking checks energy decrease. Time is a numerical step parameter. Mesh bias can put W below smooth bounds. All surfaces retain their original connectivity.</p></dialog></main>`
const el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement
const index = (id: string) => (el(id) as HTMLSelectElement).selectedIndex
const slider = input('amount'),
  play = el('play') as HTMLButtonElement
const mode = () => input('view').value
const chart = el('chart') as HTMLCanvasElement
const canvas = el('world') as HTMLCanvasElement
let viewer: Awaited<ReturnType<typeof meshView>>
const gold = 0xffc15c
function tube(color: number, opacity: number) {
  return new T.Mesh(
    new T.BufferGeometry(),
    new T.MeshStandardNodeMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.45,
      transparent: opacity < 1,
      opacity,
    }),
  )
}
const current = tube(gold, 1),
  ghost = tube(0xd4e7ff, 0.48)
function embed(object: typeof current, x: Float64Array, width: number) {
  const pts: T.Vector3[] = []
  for (let i = 0; i < x.length; i += 2) {
    const u = x[i]!,
      v = x[i + 1]!,
      radius = R + r * Math.cos(v)
    pts.push(new T.Vector3(radius * Math.cos(u), radius * Math.sin(u), r * Math.sin(v)))
  }
  object.geometry.dispose()
  object.geometry = new T.TubeGeometry(
    new T.CatmullRomCurve3(pts, true),
    pts.length * 2,
    width,
    10,
    true,
  )
}
let curves: ReturnType<typeof shorten> = []
let result: Result | undefined
let worker: Worker | undefined
let playing = 0
function stop() {
  cancelAnimationFrame(playing)
  playing = 0
  play.textContent = 'Play'
}
function reset() {
  stop()
  worker?.terminate()
  worker = undefined
  if (!viewer) return
  const loop = mode() === 'Loop'
  el('loops').hidden = !loop
  el('surfaces').hidden = loop
  current.visible = ghost.visible = false
  result = undefined
  curves = []
  slider.disabled = play.disabled = true
  el('reference').textContent = ''
  el('caption').textContent = ''
  el('hint').textContent = ''
  document.querySelector('output')!.textContent = ''
  chart.width = chart.width
  el('result').textContent = 'Solving…'
  canvas.style.opacity = '.4'
  if (loop) {
    const surface = triangleMesh(torus(96))
    const scalar = Float64Array.from(
      { length: surface.vertices },
      (_, i) => 0.2 + 0.13 * Math.cos((2 * Math.PI * Math.floor(i / 192)) / 96),
    )
    viewer.show(surface, { vertex: { scalar } })
    el('reference').textContent =
      'Reference geodesic · ' +
      geodesicLength(winds[index('wind')]!, index('metric') === 1).toFixed(5)
    curves = shorten(winds[index('wind')]!, index('metric') === 1, input('wave').checked ? 0.68 : 0)
    embed(ghost, curves[0]!.x, 0.009)
    ready(curves.length)
  } else {
    const w = (worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }))
    w.onmessage = (e: MessageEvent<Result>) => {
      if (worker !== w) return
      result = e.data
      w.terminate()
      ready(result.frames.length)
    }
    w.onerror = e => {
      if (worker === w) el('result').textContent = e.message
    }
    w.postMessage({
      mode: mode(),
      ring: !index('shape'),
      fine: !!index('level'),
      ripple: input('ripple').checked,
    })
  }
}
function ready(n: number) {
  slider.disabled = play.disabled = false
  slider.max = String(n - 1)
  slider.value = String(Math.round((n - 1) * (curves.length ? 0.07 : 0.18)))
  canvas.style.opacity = '1'
  draw()
}
function plot(j: number) {
  const w = chart.clientWidth,
    h = chart.clientHeight
  if (!w || !h) return
  chart.width = w * 2
  chart.height = h * 2
  const c = chart.getContext('2d')!
  c.scale(2, 2)
  const line = (xy: number[], color: string, width: number) => {
    c.beginPath()
    c.strokeStyle = color
    c.lineWidth = width
    for (let k = 0; k < xy.length; k += 2) c.lineTo(xy[k]!, xy[k + 1]!)
    c.stroke()
  }
  if (curves.length) {
    const [p, q] = winds[index('wind')]!,
      t = 2 * Math.PI
    const left = -0.5,
      right = p + 0.5,
      bottom = -0.35,
      top = q + 0.65
    const X = (u: number) => 6 + ((w - 12) * (u - left)) / (right - left)
    const Y = (v: number) => h - 6 - ((h - 12) * (v - bottom)) / (top - bottom)
    for (let a = 0; a <= p; a++) line([X(a), 0, X(a), h], '#ffffff40', 1)
    for (let a = 0; a <= q; a++) line([0, Y(a), w, Y(a)], '#ffffff40', 1)
    for (const k of input('ghost').checked ? [0, j] : [j]) {
      const x = curves[k]!.x,
        xy = []
      for (let i = 0; i < x.length; i += 2) xy.push(X(x[i]! / t), Y(x[i + 1]! / t))
      xy.push(X(x[0]! / t + p), Y(x[1]! / t + q))
      line(xy, k === j ? '#ffcb71' : '#bfd7eb80', k === j ? 2.5 : 1.5)
    }
  } else if (result) {
    const energies = result.frames.map(f => f.energy)
    const lo = Math.min(...energies),
      range = Math.max(1e-8, Math.max(...energies) - lo)
    const xy = energies.flatMap((v, i) => [
      6 + ((w - 12) * i) / (energies.length - 1),
      h - 8 - ((h - 16) * (v - lo)) / range,
    ])
    line(xy, '#ffffff50', 1.5)
    line(xy.slice(0, 2 * j + 2), '#7deed4', 2)
    c.fillStyle = '#ffcb71'
    c.beginPath()
    c.arc(xy[2 * j]!, xy[2 * j + 1]!, 4, 0, 7)
    c.fill()
  }
}
function draw() {
  if (slider.disabled || !viewer) return
  const j = +slider.value
  let time: number
  if (curves.length) {
    const f = curves[j]!
    time = f.time
    current.visible = true
    ghost.visible = input('ghost').checked
    embed(current, f.x, 0.018)
    el('result').textContent =
      'Length ' + curves[0]!.length.toFixed(4) + ' → ' + f.length.toFixed(4)
    el('caption').textContent = 'Unwrapped angles · grid spacing 2π'
    el('hint').textContent = index('metric')
      ? 'A straight line in these angles can look curved in space.'
      : 'Gold follows geodesic curvature. The winding counts turns around the hole and around the tube.'
    viewer.style({})
  } else if (result) {
    const f = result.frames[j]!,
      first = result.frames[0]!
    time = f.time
    viewer.show(triangleMesh({ x: f.x, faces: result.faces }), {
      vertex: { scalar: f.mean.map(v => Math.min(1, v / 3)) },
    })
    viewer.style({ edges: input('mesh').checked, contours: true })
    el('result').textContent = 'Area ' + first.area.toFixed(4) + ' → ' + f.area.toFixed(4)
    el('caption').textContent =
      'Discrete bending · ' + first.energy.toFixed(3) + ' → ' + f.energy.toFixed(3)
    el('hint').textContent =
      'Color shows |H| from 0 to 3. ' +
      (mode() === 'Willmore'
        ? 'Watch the energy descend.'
        : 'Compare area and bending energy as the surface moves.')
  } else return
  document.querySelector('output')!.textContent = 't = ' + time.toFixed(4)
  plot(j)
}
play.onclick = () => {
  if (playing) return stop()
  if (slider.value === slider.max) slider.value = '0'
  const max = +slider.max,
    start = performance.now() - (8000 * Number(slider.value)) / max
  play.textContent = 'Pause'
  function tick(now: number) {
    const i = Math.min(max, Math.floor((max * (now - start)) / 8000))
    if (i !== +slider.value) {
      slider.value = String(i)
      draw()
    }
    if (i === max) stop()
    else playing = requestAnimationFrame(tick)
  }
  playing = requestAnimationFrame(tick)
}
slider.oninput = () => {
  stop()
  draw()
}
for (const id of ['view', 'wind', 'metric', 'wave', 'ripple', 'level', 'shape'])
  el(id).onchange = reset
for (const id of ['mesh', 'ghost']) el(id).onchange = draw
el('why').onclick = () => {
  stop()
  document.querySelector('dialog')!.showModal()
}
new ResizeObserver(() => plot(+slider.value)).observe(chart)
play.disabled = slider.disabled = true
meshView(canvas)
  .then(v => {
    viewer = v
    v.world.add(current, ghost)
    reset()
  })
  .catch(e => (el('result').textContent = String(e)))
