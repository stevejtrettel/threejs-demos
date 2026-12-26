import './style.css'
import { mapTrail } from '../../kit/three/trails.ts'
import { chooseTrail, trailPicker } from '../_shared/studies/trailPicker.ts'
import * as T from 'three-study/webgpu'
import { button, icon, rings } from '../_shared/studies/icons.ts'
import { palettes, type PaletteName } from '../_shared/studies/palettes.ts'
import { particleRenderer } from '../particles/render.ts'
import { abc, dt } from './flow.ts'

document.title = 'ABC flow · Steve Trettel'
const root = document.createElement('main')
root.className = 'dark'
const slider = (id: string, label: string, min: number, max: number, value: number) =>
  `<label><span>${label}<output id="${id}Out"></output></span>
   <input type="range" min="${min}" max="${max}" value="${value}" id="${id}"></label>`
root.innerHTML = `
<canvas id="art" aria-label="ABC flow. Drag to rotate and scroll to zoom."></canvas>
<header><div class="brand">${rings(7, 0)}Steve Trettel</div>
<div class="tools">${button('reset', 'reset', 'Reset study')}${button('mode', 'sun', 'Light mode')}${button('hide', 'expand', 'Hide controls')}
<button id="display" aria-label="Display" aria-expanded="false">${icon('settings')}<span>Display</span></button></div></header>
<section class="intro"><h1>ABC <em>flow</em></h1>
<p>Follow an incompressible flow through a periodic cube. Each face leads to the opposite side.</p>
<button id="why">${icon('info')}The mathematics</button>
<nav><button id="all">Cube</button><button id="puff">Ink drop</button><button id="shear">Shear</button></nav></section>
<section class="base">${['A', 'B', 'C'].map(id => slider(id, id, 0, 20, 10)).join('')}
<div id="stats"></div></section>
<div class="controls">${button('restart', 'reset', 'Replay')}
${slider('speed', 'Speed', 1, 40, 8)}
${slider('time', 'Trail time', 2, 128, 42)}
${slider('count', 'Paths', 0, 6, 4)}
${button('play', 'pause', 'Pause')}</div>
<aside hidden>${trailPicker}<div>Appearance</div>
${slider('width', 'Width', 1, 16, 5)}
<button id="edges">Show edges</button>
<div>Palette</div>
${Object.keys(palettes)
  .map(p => `<button data-palette="${p}"><i></i>${p}</button>`)
  .join('')}
<p>Drag to orbit. Scroll or pinch to zoom. Changing the number of paths restarts the release.</p></aside>
${button('show', 'restore', 'Show controls')}
<dialog><form method="dialog">${button('close', 'close', 'Close')}</form>
<h2>Arnold–Beltrami–Childress flow</h2>
<div class="formula">ẋ = A sin z + C cos y<br>ẏ = B sin x + A cos z<br>ż = C sin y + B cos x</div>
<p>Each velocity component is independent of its own coordinate. Their diagonal derivatives sum to zero, so the flow preserves volume. Its curl equals the velocity itself.</p>
<p>Coordinates repeat every 2π. A particle leaving one face reappears on the opposite face. Its visible trail starts again there.</p>
<p>Shear sets B and C to zero. Each horizontal layer translates in a direction determined by its height. Choose Cube to restore equal coefficients, or Ink drop to watch an initially compact sample stretch.</p>
</dialog>
<div role="status" id="status">Preparing streamlets…</div>`
document.body.append(root)
const get = (id: string) => root.querySelector<HTMLElement>('#' + id)!
const input = (id: string) => get(id) as HTMLInputElement
const val = (id: string) => input(id).valueAsNumber
const canvas = root.querySelector('canvas')!
const panel = root.querySelector('aside')!
const renderer = new T.WebGPURenderer({ canvas, alpha: true, antialias: true })
await renderer.init()
if (!('isWebGPUBackend' in renderer.backend)) {
  get('status').textContent = 'This study requires WebGPU.'
  throw new Error('WebGPU required')
}
const gpu = abc(renderer)
const art = particleRenderer(renderer, canvas, gpu.particle, mapTrail(gpu.trails, gpu.project))
const box = new T.BoxGeometry((2 * Math.PI) / 5, (2 * Math.PI) / 5, (2 * Math.PI) / 5)
const edges = new T.LineSegments(
  new T.EdgesGeometry(box),
  new T.LineBasicMaterial({ transparent: true, opacity: 0.32, depthWrite: false }),
)
box.dispose()
art.world.add(edges)
const pose = new T.Quaternion()
let palette: PaletteName = 'Lagoon',
  preset = 'all',
  zoom = 1,
  playing = true,
  previous = 0,
  frame = 0,
  ticks = 0,
  fraction = 0
const picker = chooseTrail(root, update)
const count = () => 64 * 2 ** val('count')
function request() {
  if (!frame) frame = requestAnimationFrame(draw)
}
function restart() {
  previous = ticks = fraction = 0
  gpu.width.value = preset === 'puff' ? 0.12 : 1
  gpu.initialize(count())
  art.setCount(count())
  request()
}
function draw(now: number) {
  frame = 0
  if (playing) {
    if (previous) fraction += (Math.min(100, now - previous) * val('speed')) / (10000 * dt)
    const n = Math.floor(fraction)
    gpu.advance(n)
    ticks += n
    fraction -= n
    previous = now
    request()
  }
  edges.quaternion.copy(pose)
  art.draw('Trails', false, 1, 1, pose, zoom)
  get('stats').textContent = 't = ' + (ticks * dt).toFixed(2)
  get('status').hidden = true
}
function update() {
  const dark = root.classList.contains('dark')
  const p = palettes[palette][dark ? 'dark' : 'light']
  root.style.setProperty('--accent', p.accent)
  edges.material.color.set(p.accent)
  art.paint(p, dark)
  art.trails!.set(picker.show(), count(), val('time'), val('width') / 1000, 0.92)
  gpu.a.value = val('A') / 10
  gpu.b.value = val('B') / 10
  gpu.c.value = val('C') / 10
  for (const e of root.querySelectorAll('input')) {
    const id = e.id
    e.style.setProperty('--progress', (100 * (val(id) - +e.min)) / (+e.max - +e.min) + '%')
    get(id + 'Out').textContent =
      id === 'count'
        ? String(count())
        : id === 'time'
          ? (val(id) * dt).toFixed(2)
          : id === 'width'
            ? e.value
            : (val(id) / 10).toFixed(1) + (id === 'speed' ? '×' : '')
  }
  for (const el of root.querySelectorAll<HTMLButtonElement>('[data-palette],nav button'))
    el.setAttribute('aria-pressed', String(el.dataset.palette === palette || el.id === preset))
  get('edges').setAttribute('aria-pressed', String(edges.visible))
  get('play').innerHTML = icon(playing ? 'pause' : 'play')
  get('play').title = playing ? 'Pause' : 'Play'
  get('play').setAttribute('aria-label', get('play').title)
  request()
}
for (const el of root.querySelectorAll<HTMLButtonElement>('[data-palette]')) {
  const name = el.dataset.palette as PaletteName
  el.querySelector('i')!.style.background =
    'linear-gradient(90deg,' + palettes[name].dark.stops.join(',') + ')'
  el.onclick = () => {
    palette = name
    update()
  }
}
for (const el of root.querySelectorAll<HTMLButtonElement>('nav button')) {
  el.onclick = () => {
    preset = el.id
    input('A').value = '10'
    input('B').value = input('C').value = preset === 'shear' ? '0' : '10'
    update()
    restart()
  }
}
for (const el of root.querySelectorAll('input'))
  el.oninput = () => {
    if (preset === 'shear' && ['A', 'B', 'C'].includes(el.id)) preset = 'all'
    update()
    if (el.id === 'count') restart()
  }
get('edges').onclick = () => {
  edges.visible = !edges.visible
  update()
}
get('restart').onclick = restart
get('play').onclick = () => {
  playing = !playing
  previous = 0
  update()
}
get('reset').onclick = () => {
  for (const el of root.querySelectorAll('input')) el.value = el.defaultValue
  edges.visible = playing = true
  preset = 'all'
  palette = 'Lagoon'
  picker.reset()
  home()
  update()
  restart()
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
  pose.setFromEuler(new T.Euler(-1.07, 0.01, -0.5))
  zoom = 1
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
restart()
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    observer.disconnect()
    cancelAnimationFrame(frame)
    edges.geometry.dispose()
    edges.material.dispose()
    gpu.dispose()
    art.dispose()
    root.remove()
  })
