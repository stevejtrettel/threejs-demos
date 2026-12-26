import './style.css'
import { button, icon, rings } from '../_shared/studies/icons.ts'
import { palettes } from '../_shared/studies/palettes.ts'
import { board, type Terrain } from '../geodesic-boards/model.ts'
import { scene } from '../geodesic-boards/scene.ts'
import { billiards, ds } from './flow.ts'
import { drawing } from './drawing.ts'
import type { Pair } from 'kit/math'

document.title = 'Geodesic billiards · Steve Trettel'
const root = document.createElement('main')
root.className = 'dark'
const slider = (id: string, label: string, min: number, max: number, value: number) =>
  `<label><span>${label}<output id="${id}Out"></output></span>
   <input type="range" min="${min}" max="${max}" value="${value}" id="${id}"></label>`
root.innerHTML = `
<canvas id="art" aria-label="Geodesic billiards. Click to release, drag to orbit."></canvas>
<header><div class="brand">${rings(7, 0)}Steve Trettel</div>
<div class="tools">${button('reset', 'reset', 'Reset study')}${button('mode', 'sun', 'Light mode')}${button('hide', 'expand', 'Hide controls')}
<button id="display" aria-label="Display" aria-expanded="false">${icon('settings')}<span>Display</span></button></div></header>
<section class="intro"><h1>Geodesic<br> <em>billiards</em></h1>
<p>Release a tiny cloud on a curved board. Watch nearby paths separate with each bounce.</p>
<button id="why">${icon('info')}The mathematics</button>
<nav><button data-board="ridge">Hills</button><button data-board="hill">Dome</button><button data-board="plane">Plane</button></nav></section>
<section class="base">${slider('angle', 'Heading', -180, 180, 18)}${slider('fan', 'Angular spread', 0, 757, 301)}
<div id="stats"></div></section>
<div class="controls">${button('restart', 'reset', 'Release again')}
${slider('speed', 'Speed', 1, 100, 32)}
${slider('trail', 'Trail', 0, 80, 28)}
${slider('life', 'Lifetime', 0, 60, 0)}
${button('play', 'pause', 'Pause')}</div>
<aside hidden><div>Release</div>
${slider('count', 'Particles', 0, 6, 3)}
${slider('spread', 'Disk radius', 0, 501, 0)}
<button id="contours">Contour lines</button>
<p>Click to move the source. Drag to orbit and scroll to zoom. Set lifetime to zero to keep every trajectory.</p></aside>
${button('show', 'restore', 'Show controls')}
<dialog><form method="dialog">${button('close', 'close', 'Close')}</form>
<h2>Reflections on a surface</h2>
<p>Each particle travels at unit speed in the metric of the graph z = f(u,v). Its state consists of two chart coordinates and their velocities. The drawing lifts these to the board.</p>
<div class="formula">q″ = −∇f D²f[q′, q′] / (1 + |∇f|²)</div>
<p>At the edge we keep the component along the wall and reverse the component perpendicular to it within the surface. Try a flat board with zero angular spread, then repeat on the hills.</p>
<p>Click anywhere to launch. Disk radius in Display defaults to zero, so all particles start at exactly the same point. Angular spread is the total width of the launch fan, from 0.00001° to 360°, with zero at the left stop. At the smallest widths, single precision can round several directions to the same velocity. Heading is measured in the local orthonormal frame. Trail length and lifetime are measured in distance traveled. The first lifetimes are staggered between half and full length. Later releases use the full lifetime.</p>
</dialog><div role="status" id="status">Preparing the board…</div>`
document.body.append(root)
const get = (id: string) => root.querySelector<HTMLElement>('#' + id)!
const input = (id: string) => get(id) as HTMLInputElement
const value = (id: string) => input(id).valueAsNumber
const canvas = root.querySelector('canvas')!,
  panel = root.querySelector('aside')!
const view = await scene(canvas)
if (!('isWebGPUBackend' in view.renderer.backend)) {
  get('status').textContent = 'This study requires WebGPU.'
  throw new Error('WebGPU required')
}
const flow = billiards(view.renderer),
  art = drawing(flow)
view.world.add(art.group)
let terrain: Terrain = 'ridge',
  model = board(terrain),
  origin: Pair = [-2.4, -1.1]
let az = -1.22,
  el = 0.88,
  zoom = 1,
  dark = true,
  lines = true,
  clean = false
let frame = 0,
  last = 0,
  ticks = 0,
  remaining = 0,
  playing = true
const count = () => [1, 32, 128, 512, 1024, 4096, 8192][value('count')]!
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))
function request() {
  if (!frame) frame = requestAnimationFrame(draw)
}
function draw(time: number) {
  frame = 0
  if (playing) {
    if (last) remaining += (Math.min(80, time - last) * value('speed')) / (10000 * ds)
    const n = Math.floor(remaining)
    remaining -= n
    flow.advance(n)
    ticks += n
    last = time
    request()
  }
  get('stats').textContent =
    's = ' + (ticks * ds).toFixed(2) + ' · ' + count().toLocaleString('en-US') + ' particles'
  view.draw(az, el, zoom, clean)
  get('status').hidden = true
}
// One hundred slider positions per decade plus exact zero.
function logarithmic(id: string) {
  const n = value(id)
  if (!n) return 0
  if (id === 'fan' && n === 757) return 360
  return Number((10 ** ((n - 1) / 100 - 5)).toPrecision(3))
}
function update() {
  const labels: Record<string, string> = {
    angle: value('angle') + '°',
    fan: logarithmic('fan') + '°',
    count: String(count()),
    speed: (value('speed') / 10).toFixed(1) + '×',
    trail: (value('trail') * ds).toFixed(2),
    spread: String(logarithmic('spread')),
    life: value('life') ? String(value('life')) : '∞',
  }
  for (const [id, text] of Object.entries(labels)) {
    const e = input(id)
    e.style.setProperty('--progress', (100 * (value(id) - +e.min)) / (+e.max - +e.min) + '%')
    get(id + 'Out').textContent = text
  }
  flow.lifetime.value = Math.round(value('life') / ds)
  art.style(count(), value('trail'))
  get('play').innerHTML = icon(playing ? 'pause' : 'play')
  get('play').title = playing ? 'Pause' : 'Play'
  get('play').setAttribute('aria-label', get('play').title)
  request()
}
function release() {
  last = ticks = remaining = 0
  const r = logarithmic('spread')
  origin = [clamp(origin[0], -3.69 + r, 3.69 - r), clamp(origin[1], -2.59 + r, 2.59 - r)]
  flow.source.value.set(...origin)
  flow.angle.value = (value('angle') * Math.PI) / 180
  flow.fan.value = (logarithmic('fan') * Math.PI) / 180
  flow.spread.value = r
  const [x, y, z] = model.xyz(...origin)
  view.source(x, y, z + 0.05)
  flow.initialize(count())
  update()
}
function paint() {
  root.classList.toggle('dark', dark)
  view.style(palettes.Lagoon[dark ? 'dark' : 'light'], dark, false, lines)
  get('contours').setAttribute('aria-pressed', String(lines))
  get('mode').innerHTML = icon(dark ? 'sun' : 'moon')
  request()
}
function build() {
  model = board(terrain)
  flow.terrain(terrain)
  view.build(model)
  for (const el of root.querySelectorAll<HTMLButtonElement>('[data-board]'))
    el.setAttribute('aria-pressed', String(el.dataset.board === terrain))
  paint()
  release()
}
for (const el of root.querySelectorAll<HTMLButtonElement>('[data-board]'))
  el.onclick = () => {
    terrain = el.dataset.board as Terrain
    build()
  }
for (const id of ['angle', 'fan', 'spread', 'count']) input(id).oninput = release
for (const id of ['speed', 'trail', 'life']) input(id).oninput = update
get('restart').onclick = release
get('why').onclick = () => root.querySelector('dialog')!.showModal()
get('play').onclick = () => {
  playing = !playing
  last = 0
  update()
}
get('reset').onclick = () => {
  for (const e of root.querySelectorAll('input')) e.value = e.defaultValue
  az = -1.22
  el = 0.88
  zoom = 1
  playing = true
  origin = [-2.4, -1.1]
  terrain = 'ridge'
  build()
}
get('mode').onclick = () => {
  dark = !dark
  paint()
}
get('contours').onclick = () => {
  lines = !lines
  paint()
}
get('show').onclick = get('hide').onclick = () => {
  clean = root.classList.toggle('clean')
  request()
}
function menu(on: boolean) {
  panel.hidden = !on
  get('display').setAttribute('aria-expanded', String(on))
}
get('display').onclick = () => menu(panel.hidden)
root.onpointerdown = e => {
  if (!(e.target as Element).closest('aside,#display')) menu(false)
}
let drag: { x: number; y: number; moved: boolean } | undefined
canvas.onpointerdown = e => {
  canvas.setPointerCapture(e.pointerId)
  drag = { x: e.clientX, y: e.clientY, moved: false }
}
canvas.onpointermove = e => {
  if (!drag) return
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y
  if (!drag.moved && Math.hypot(dx, dy) < 3) return
  az -= dx * 0.008
  el = clamp(el + dy * 0.007, 0.22, 1.565)
  drag = { x: e.clientX, y: e.clientY, moved: true }
  request()
}
canvas.onpointerup = e => {
  const p = view.pick(e.clientX, e.clientY)
  if (drag && !drag.moved && p) {
    origin = p
    release()
  }
  drag = undefined
}
canvas.onlostpointercapture = () => {
  drag = undefined
}
canvas.onwheel = e => {
  e.preventDefault()
  zoom = clamp(zoom * Math.exp(-e.deltaY * 0.001), 0.5, 3)
  request()
}
const observer = new ResizeObserver(() => {
  view.resize()
  request()
})
observer.observe(canvas)
view.resize()
build()
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    observer.disconnect()
    cancelAnimationFrame(frame)
    flow.dispose()
    art.dispose()
    view.dispose()
    root.remove()
  })
