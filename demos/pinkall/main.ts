import './style.css'
import { button, icon, rings } from '../_shared/studies/icons.ts'
import { palettes, type PaletteName } from '../_shared/studies/palettes.ts'
import license from '../../kit/math/integrate/dop853-license.txt?raw'
import { model } from './model.ts'
import { scene } from './scene.ts'

document.title = 'Pinkall’s Hopf tori · Steve Trettel'
const root = document.createElement('main')
root.className = 'dark'
const modes = ['Lattice', 'Fibers', 'Disks']
const slider = (id: string, name: string, min: number, max: number, value: number) =>
  `<label><span>${name}<output id="${id}Out"></output></span>
  <input aria-label="${name}" type="range" id="${id}" min="${min}" max="${max}" value="${value}"></label>`
root.innerHTML = `
<canvas id="art" aria-label="Hopf torus. Drag to rotate and scroll to zoom."></canvas>
<header><div class="brand">${rings(7, 0)}Steve Trettel</div>
<div class="tools">${button('reset', 'reset', 'Reset')}${button('mode', 'sun', 'Light mode')}${button('hide', 'expand', 'Hide controls')}
<button id="display" aria-expanded="false">${icon('settings')}<span>Display</span></button></div></header>
<section class="intro"><h1>Pinkall’s<br> <em>Hopf tori</em></h1>
<p>Each point on a spherical curve lifts to a circle. Together the circles form a torus.</p>
<button id="why">${icon('info')}The mathematics</button></section>
<section class="base">
<svg id="diagram" viewBox="0 0 320 160" aria-label="Base curve and marked period lattice"></svg>
<div class="caption" id="period"></div>
<button id="trace">Trace a fiber</button></section>
<div class="controls"><nav>${modes.map(m => `<button data-pattern="${m}">${m}</button>`).join('')}</nav>
${slider('wave', 'Wave', 0, 40, 27)}${slider('lobes', 'Lobes', 1, 8, 3)}${slider('tilt', 'Window', -11, 11, 3)}</div>
<aside hidden><div>Palette</div>
${Object.keys(palettes)
  .map(p => `<button data-palette="${p}"><i></i>${p}</button>`)
  .join('')}
${slider('latitude', 'Latitude', -17, 17, 0)}${slider('density', 'Divisions', 8, 48, 24)}
<p>Drag to rotate. Scroll to zoom. Drag across the diagram to select a fiber.</p></aside>
${button('show', 'restore', 'Show controls')}
<dialog><form method="dialog">${button('close', 'close', 'Close')}</form>
<h2>From a curve to a torus</h2>
<p>Follow the curve on the unit sphere for one trip of length <i>L</i>. Its horizontal lift to the unit 3-sphere travels half as far and ends with a phase shift <i>H</i>. Moving back by that phase closes the second side of the flat lattice.</p>
<div class="formula">ω₁ = 2π &nbsp; · &nbsp; ω₂ = −H + i L/2</div>
<p><b>Lattice</b> draws parallel subdivisions of those two sides. Their angle survives stereographic projection. <b>Fibers</b> keeps only the horizontal family of circles. <b>Disks</b> marks equal round disks in the flat metric. Zoom in to compare their local shapes and sizes.</p>
<p>Set Wave and Latitude to zero for the Clifford torus. Its marked parallelogram can be rearranged into a square. Window moves the projection pole while the lattice stays fixed.</p>
<details><summary>DOP853 license</summary><pre></pre></details></dialog>`
document.body.append(root)
const get = (id: string) => root.querySelector<HTMLElement>('#' + id)!
const dialog = root.querySelector('dialog')!
dialog.querySelector('pre')!.textContent = license
const panel = root.querySelector('aside')!
const diagram = root.querySelector<SVGSVGElement>('#diagram')!
const inputs = root.querySelectorAll('input')
function read(id: string) {
  const value = (get(id) as HTMLInputElement).valueAsNumber
  get(id + 'Out').textContent = value + (['wave', 'tilt', 'latitude'].includes(id) ? '°' : '')
  return value
}
const rad = Math.PI / 180
const build = () => model(read('wave') * rad, read('lobes'), read('latitude') * rad)
const preset = new URLSearchParams(location.search).get('pattern')
let torus = build(),
  pattern = modes.find(m => m.toLowerCase() === preset) ?? 'Lattice',
  palette: PaletteName = 'Lagoon'
let v = 0.17,
  tracing = false,
  playing = false,
  animation = 0
const art = await scene(root.querySelector('canvas')!)
const { shader } = art

// Oblique orthographic sphere and a Euclidean copy of the marked cell.
function globe(t: number) {
  const [x, y, z] = torus.loop(t).point
  return [51 + 46 * x, 80 - 46 * (0.72 * y + 0.694 * z)] as const
}
function diagramView() {
  const [a, b] = torus.modulus,
    scale = Math.min(202 / (1 - a), 146 / b)
  const point = (u: number, w: number) => [
    115 + scale * (u + a * (w - 1)),
    80 + scale * b * (0.5 - w),
  ]
  const line = (x: number[], y: number[]) => `<path d="M${x} L${y}"/>`
  const n = read('density'),
    m = Math.round(b * n)
  let lines = ''
  for (let i = 0; i <= n; i++) lines += line(point(i / n, 0), point(i / n, 1))
  for (let j = 0; j <= m; j++) lines += line(point(0, j / m), point(1, j / m))
  diagram.innerHTML = `<circle cx="51" cy="80" r="46" opacity=".45"/>
    <ellipse cx="51" cy="80" rx="46" ry="33" opacity=".3" stroke-dasharray="3 4"/>
    <path stroke-width="2.6" d="M${Array.from({ length: 361 }, (_, i) => globe(i / 360)).join(' L')}"/>
    <g opacity=".63" stroke-width=".8">${lines}</g>
    <polygon stroke-width="2" points="${[point(0, 0), point(1, 0), point(1, 1), point(0, 1)].join(' ')}"/>
    <g id="mark" stroke="#ffa632" stroke-width="3"></g>`
  get('period').textContent = `τ = ${a.toFixed(3)} + ${b.toFixed(3)} i`
  mark()
}
function mark() {
  shader.cursor.value = v
  shader.highlight.value = Number(tracing)
  const [x, y] = globe(torus.fiber(v).t)
  const [a, b] = torus.modulus,
    s = Math.min(202 / (1 - a), 146 / b)
  get('mark').innerHTML = tracing
    ? `<circle cx="${x}" cy="${y}" r="4" fill="#ffa632"/>
    <path d="M${115 + s * a * (v - 1)} ${80 + s * b * (0.5 - v)}h${s}"/>`
    : ''
  get('trace').textContent = playing ? 'Pause fiber' : tracing ? 'Clear fiber' : 'Trace a fiber'
  art.draw()
}
function animate() {
  let last = performance.now()
  function tick(now: number) {
    v = (v + (now - last) / 12000) % 1
    last = now
    mark()
    animation = requestAnimationFrame(tick)
  }
  animation = requestAnimationFrame(tick)
}
get('trace').onclick = () => {
  cancelAnimationFrame(animation)
  if (playing) playing = false
  else if (tracing) tracing = false
  else {
    playing = tracing = true
    animate()
  }
  mark()
}
function select(e: PointerEvent) {
  const box = diagram.getBoundingClientRect(),
    [a, b] = torus.modulus
  const x = ((e.clientX - box.left) * 320) / box.width,
    y = ((e.clientY - box.top) * 160) / box.height
  if (x < 104) {
    let best = Infinity,
      t = 0
    for (let i = 0; i < 360; i++) {
      const [X, Y] = globe(i / 360),
        dist = Math.hypot(X - x, Y - y)
      if (dist < best) {
        best = dist
        t = i / 360
      }
    }
    let lo = 0,
      hi = 1
    for (let j = 0; j < 15; j++) {
      v = (lo + hi) / 2
      if (torus.fiber(v).t < t) lo = v
      else hi = v
    }
  } else v = Math.min(1, Math.max(0, 0.5 + (80 - y) / (b * Math.min(202 / (1 - a), 146 / b))))
  cancelAnimationFrame(animation)
  playing = false
  tracing = true
  mark()
}
diagram.onpointerdown = e => {
  diagram.setPointerCapture(e.pointerId)
  select(e)
}
diagram.onpointermove = e => {
  if (diagram.hasPointerCapture(e.pointerId)) select(e)
}
function paint() {
  const dark = root.classList.contains('dark'),
    p = palettes[palette][dark ? 'dark' : 'light']
  root.style.setProperty('--accent', p.accent)
  shader.paint(p, pattern)
  root.querySelectorAll<HTMLButtonElement>('[data-pattern],[data-palette]').forEach(el => {
    const { pattern: m, palette: name } = el.dataset
    el.setAttribute('aria-pressed', String(m === pattern || name === palette))
    if (name)
      el.querySelector('i')!.style.background =
        'linear-gradient(90deg,' + palettes[name as PaletteName].dark.stops.join(',') + ')'
    el.onclick = () => {
      if (m) pattern = m
      else palette = name as PaletteName
      paint()
    }
  })
  art.draw()
}
function update(id = '') {
  for (const input of inputs)
    input.style.setProperty(
      '--progress',
      (100 * (+input.value - +input.min)) / (+input.max - +input.min) + '%',
    )
  if (id !== 'tilt' && id !== 'density') torus = build()
  if (id !== 'density') art.shape(torus, rad * read('tilt'))
  shader.divisions.value = read('density')
  diagramView()
}
inputs.forEach(input => (input.oninput = () => update(input.id)))
get('mode').onclick = () => {
  const dark = root.classList.toggle('dark')
  get('mode').innerHTML = icon(dark ? 'sun' : 'moon')
  get('mode').title = dark ? 'Light mode' : 'Dark mode'
  get('mode').setAttribute('aria-label', get('mode').title)
  paint()
}
get('why').onclick = () => dialog.showModal()
function options(show: boolean) {
  panel.hidden = !show
  get('display').setAttribute('aria-expanded', String(show))
}
get('display').onclick = () => options(panel.hidden)
root.onpointerdown = e => {
  if (!(e.target as Element).closest('aside,#display')) options(false)
}
const resize = () => art.resize(root.classList.contains('clean'))
get('show').onclick = get('hide').onclick = () => {
  root.classList.toggle('clean')
  resize()
}
get('reset').onclick = () => {
  cancelAnimationFrame(animation)
  tracing = playing = false
  inputs.forEach(input => (input.value = input.defaultValue))
  pattern = 'Lattice'
  art.reset()
  update()
  paint()
}
const observer = new ResizeObserver(resize)
observer.observe(root)
resize()
update()
paint()
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    cancelAnimationFrame(animation)
    observer.disconnect()
    art.dispose()
    root.remove()
  })
