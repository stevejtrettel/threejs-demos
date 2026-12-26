import './style.css'
import * as T from 'three-study/webgpu'
import { button, icon, rings } from '../_shared/studies/icons.ts'
import { palettes, type PaletteName } from '../_shared/studies/palettes.ts'
import { counts, shapes, type Shape } from './model.ts'
import { renderStudy, type Mode } from './render.ts'

document.title = 'Particle study · Steve Trettel'
const root = document.createElement('main')
root.className = 'dark'
const modes: Mode[] = ['Spheres', 'Points', 'Density']
const query = new URLSearchParams(location.search)
const slider = (id: string, label: string, min: number, max: number) =>
  `<label><span><b id="${id}Label">${label}</b><output id="${id}Out"></output></span>
   <input type="range" min="${min}" max="${max}" id="${id}"></label>`
root.innerHTML = `
<canvas id="art" aria-label="Particle cloud. Drag to rotate and scroll to zoom."></canvas>
<header><div class="brand">${rings(7, 0)}Steve Trettel</div>
<div class="tools">${button('reset', 'reset', 'Reset study')}${button('mode', 'sun', 'Light mode')}${button('hide', 'expand', 'Hide controls')}
<button id="display" aria-label="Display" aria-expanded="false">${icon('settings')}<span>Display</span></button></div></header>
<section class="intro"><h1>Particle<br> <em>study</em></h1>
<p id="description"></p>
<button id="why">${icon('info')}The mathematics</button></section>
<section class="base"><div class="eyebrow">Distribution</div>
<nav>${shapes.map(s => `<button data-shape="${s}">${s}</button>`).join('')}</nav>
${slider('count', 'Particles', 0, counts.length - 1)}
<div id="stats"></div></section>
<div class="controls"><nav>${modes.map(m => `<button data-view="${m}">${m}</button>`).join('')}</nav>
${slider('size', 'Radius', 1, 40)}
${slider('gain', 'Exposure', 1, 100)}
<section class="shading"><button id="analytic">Shader</button><button id="mesh">Mesh</button></section>
${button('play', 'play', 'Turn slowly')}</div>
<aside hidden><div>Palette</div>
${Object.keys(palettes)
  .map(p => `<button data-palette="${p}"><i></i>${p}</button>`)
  .join('')}
<p>Drag to turn. Scroll or pinch to zoom. Play rotates the cloud and shows the observed frame rate.</p></aside>
${button('show', 'restore', 'Show controls')}
<dialog><form method="dialog">${button('close', 'close', 'Close')}</form>
<h2>One sample, three pictures</h2>
<p>The positions stay fixed as you change views. Increasing the count adds more samples to the same sequence. The knot and coil have Gaussian scatter around a winding curve. Shell and Ball are uniform in surface area and volume respectively.</p>
<p><b>Spheres</b> shows the nearest surface. Shader reconstructs the front hemisphere and writes its depth. Mesh draws 80 triangles per bead under the same lights. Radius is in thousandths of the unit sphere’s radius.</p>
<p><b>Points</b> adds the light from every projected point, including those behind others. More particles make a brighter image.</p>
<p><b>Density</b> divides by the particle count and smooths the projected distribution with a Gaussian. Blur gives its standard deviation in screen pixels. The center of a uniform ball looks dense because the line of sight through it is longer. A thin shell looks brightest at its rim.</p>
<p>Exposure changes the color scale. The frame rate measures browser animation frames during rotation, including display limits.</p>
</dialog>
<div role="status" id="status">Preparing particles…</div>`
document.body.append(root)
const get = (id: string) => root.querySelector<HTMLElement>('#' + id)!
const input = (id: string) => get(id) as HTMLInputElement
const canvas = root.querySelector('canvas')!
const panel = root.querySelector('aside')!
const art = await renderStudy(canvas)
const pose = new T.Quaternion()
let shape: Shape = shapes.find(s => s.toLowerCase() === query.get('shape')) ?? 'Knot'
let mode: Mode = modes.find(m => m.toLowerCase() === query.get('view')) ?? 'Spheres'
let palette: PaletteName = 'Lagoon',
  geometry = query.get('mesh') === '1'
let index = counts.indexOf(Number(query.get('count')))
if (index < 0) index = 2
const settings = {
  Spheres: {
    size: 8,
    gain: 1,
    description: 'Each particle is a solid bead. Compare analytic shading with triangular meshes.',
  },
  Points: {
    size: 2,
    gain: 36,
    description: 'Each point adds light. Overlapping strands glow where their projections cross.',
  },
  Density: {
    size: 9,
    gain: 44,
    description:
      'A smooth map of the projected cloud. Change the blur to reveal structure at different scales.',
  },
}
let spinning = false,
  zoom = 1,
  frame = 0,
  previous = 0,
  frames = 0,
  start = 0
function stats(rate = '') {
  get('stats').textContent =
    art.backend +
    '  ·  ' +
    (mode === 'Spheres'
      ? (counts[index]! * (geometry ? 80 : 2)).toLocaleString('en-US') + ' triangles'
      : mode === 'Density'
        ? 'Projected density'
        : 'Additive light') +
    rate
}
function draw(time: number) {
  frame = 0
  if (spinning) {
    if (!previous) start = time
    const angle = Math.min(60, time - (previous || time)) * 0.00033
    pose.premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), angle))
    if (time - start > 700) {
      stats('  ·  ' + Math.round((1000 * frames) / (time - start)) + ' fps')
      frames = 0
      start = time
    }
    previous = time
    frames++
    request()
  }
  const s = settings[mode]
  art.draw(mode, geometry, s.size, s.gain / 40, pose, zoom)
  get('status').hidden = true
}
function request() {
  if (!frame) frame = requestAnimationFrame(draw)
}
function setSlider(id: string, value: number, label: string, max: number, text: string) {
  const el = input(id)
  el.max = String(max)
  el.value = String(value)
  el.style.setProperty('--progress', (100 * (value - +el.min)) / (max - +el.min) + '%')
  get(id + 'Label').textContent = label
  get(id + 'Out').textContent = text
}
function update() {
  const count = counts[index]!,
    dark = root.classList.contains('dark')
  const p = palettes[palette][dark ? 'dark' : 'light']
  root.style.setProperty('--accent', p.accent)
  art.paint(p, dark)
  art.load(shape, count)
  const { size, gain, description } = settings[mode]
  get('description').textContent = description
  setSlider('count', index, 'Particles', counts.length - 1, count.toLocaleString('en-US'))
  setSlider(
    'size',
    size,
    mode === 'Density' ? 'Blur' : mode === 'Points' ? 'Width' : 'Radius',
    mode === 'Points' ? 8 : 40,
    mode === 'Spheres' ? String(size) : size + ' px',
  )
  setSlider('gain', gain, 'Exposure', 100, (gain / 40).toFixed(2))
  input('gain').parentElement!.hidden = mode === 'Spheres'
  root.querySelector<HTMLElement>('.shading')!.hidden = mode !== 'Spheres'
  for (const el of root.querySelectorAll<HTMLButtonElement>(
    '[data-view],[data-shape],[data-palette],#analytic,#mesh',
  )) {
    const d = el.dataset
    el.setAttribute(
      'aria-pressed',
      String(
        d.view === mode ||
          d.shape === shape ||
          d.palette === palette ||
          el.id === (geometry ? 'mesh' : 'analytic'),
      ),
    )
  }
  get('play').innerHTML = icon(spinning ? 'pause' : 'play')
  get('play').title = spinning ? 'Pause rotation' : 'Turn slowly'
  get('play').setAttribute('aria-label', get('play').title)
  previous = frames = 0
  stats()
  request()
}
for (const el of root.querySelectorAll<HTMLButtonElement>(
  '[data-view],[data-shape],[data-palette]',
)) {
  const d = el.dataset
  if (d.palette)
    el.querySelector('i')!.style.background =
      'linear-gradient(90deg,' + palettes[d.palette as PaletteName].dark.stops.join(',') + ')'
  el.onclick = () => {
    if (d.shape) shape = d.shape as Shape
    if (d.view) mode = d.view as Mode
    if (d.palette) palette = d.palette as PaletteName
    update()
  }
}
input('count').oninput = () => {
  index = input('count').valueAsNumber
  update()
}
for (const id of ['size', 'gain'] as const)
  input(id).oninput = () => {
    settings[mode][id] = input(id).valueAsNumber
    update()
  }
get('analytic').onclick = () => {
  geometry = false
  update()
}
get('mesh').onclick = () => {
  geometry = true
  update()
}
get('play').onclick = () => {
  spinning = !spinning
  update()
}
get('mode').onclick = () => {
  const dark = root.classList.toggle('dark')
  get('mode').innerHTML = icon(dark ? 'sun' : 'moon')
  get('mode').title = dark ? 'Light mode' : 'Dark mode'
  get('mode').setAttribute('aria-label', get('mode').title)
  update()
}
get('why').onclick = () => root.querySelector('dialog')!.showModal()
function options(show: boolean) {
  panel.hidden = !show
  get('display').setAttribute('aria-expanded', String(show))
}
get('display').onclick = () => options(panel.hidden)
root.onpointerdown = e => {
  if (!(e.target as Element).closest('aside,#display')) options(false)
}
function resize() {
  art.resize(root.classList.contains('clean'))
  request()
}
get('show').onclick = get('hide').onclick = () => {
  root.classList.toggle('clean')
  resize()
}
function home() {
  pose.setFromEuler(new T.Euler(0.35, -0.21, 0.5))
  zoom = 1
}
get('reset').onclick = () => {
  home()
  shape = 'Knot'
  mode = 'Spheres'
  index = 2
  geometry = spinning = false
  palette = 'Lagoon'
  settings.Spheres.size = 8
  settings.Points.size = 2
  settings.Points.gain = 36
  settings.Density.size = 9
  settings.Density.gain = 44
  update()
}
const fingers = new Map<number, T.Vector2>()
function scale(factor: number) {
  zoom = T.MathUtils.clamp(zoom * factor, 0.35, 8)
  request()
}
canvas.onwheel = e => {
  e.preventDefault()
  scale(Math.exp(-e.deltaY * 0.001))
}
canvas.onpointerdown = e => {
  canvas.setPointerCapture(e.pointerId)
  fingers.set(e.pointerId, new T.Vector2(e.clientX, e.clientY))
}
canvas.onlostpointercapture = e => fingers.delete(e.pointerId)
canvas.onpointermove = e => {
  const a = fingers.get(e.pointerId)
  if (!a) return
  const b = new T.Vector2(e.clientX, e.clientY),
    other = [...fingers.values()].find(p => p !== a)
  if (other) scale(b.distanceTo(other) / Math.max(1, a.distanceTo(other)))
  else
    pose.premultiply(
      new T.Quaternion().setFromEuler(new T.Euler(0.007 * (b.y - a.y), 0.007 * (b.x - a.x), 0)),
    )
  a.copy(b)
  request()
}
const observer = new ResizeObserver(resize)
observer.observe(root)
home()
resize()
update()
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    observer.disconnect()
    cancelAnimationFrame(frame)
    art.dispose()
    root.remove()
  })
