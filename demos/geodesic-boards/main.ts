import './style.css'
import { button, icon, rings } from '../_shared/studies/icons.ts'
import { palettes, type PaletteName } from '../_shared/studies/palettes.ts'
import license from '../../kit/math/integrate/dop853-license.txt?raw'
import { board, middle, type Rays, type Terrain, type Pattern } from './model.ts'
import { scene } from './scene.ts'
import type { Pair } from 'kit/math'

document.title = 'Geodesic board · Steve Trettel'
const root = document.createElement('main')
root.className = 'dark'
const names = Object.keys(palettes) as PaletteName[]
const slider = (id: string, label: string, min: number, max: number, value: number) =>
  `<label><span>${label}<output id="${id}Out" for="${id}"></output></span>
    <input id="${id}" aria-label="${label}" type="range" min="${min}" max="${max}" value="${value}"></label>`
root.innerHTML = `
<canvas id="art" tabindex="0" aria-label="Geodesic board. Drag the gold ring to move the source. Drag elsewhere or use arrow keys to orbit."></canvas>
<header>
  <div class="brand">${rings(7, 0)}Steve Trettel</div>
  <div class="tools">${button('reset', 'reset', 'Reset board')}${button('mode', 'sun', 'Light mode')}${button('hide', 'expand', 'Hide controls')}
    <button id="display" aria-label="Display" aria-expanded="false" aria-controls="options">${icon('settings')}<span>Display</span></button>
  </div>
</header>
<section class="intro">
  <h1>Geodesic<br> <em>board</em></h1>
  <p id="subtitle"></p>
  <button id="why">${icon('info')}The mathematics</button>
  <nav aria-label="Surface"><button data-board="ridge">Hills</button><button data-board="hill">Dome</button><button data-board="plane">Plane</button></nav>
</section>
<section class="base">
  <div class="heading">Signed separation <i>j(s)</i></div>
  <svg id="plot" viewBox="0 0 240 92" aria-label="Transverse Jacobi field on the central geodesic">
    <path id="zero"/><path id="trace"/><circle id="focus" r="4"/><circle id="cursor" r="4"/>
  </svg>
  <div id="caption"></div>
  <button id="jump">Jump to focus</button>
</section>
<div class="controls">
  <nav aria-label="Launch">
    <button id="stripes"><svg viewBox="0 0 32 32"><path d="M3 9Q16 2 29 9M3 16Q16 9 29 16M3 23Q16 16 29 23"/></svg>Stripes</button>
    <button id="fan"><svg viewBox="0 0 32 32"><path d="M29 4Q12 4 3 16H29M3 16Q12 28 29 28"/></svg>Fan</button>
  </nav>
  ${slider('angle', 'Angle', -38, 38, 6)}
  ${slider('spread', 'Spread', 10, 96, 78)}
  ${slider('distance', 'Distance', 0, 1000, 1000)}
  ${button('play', 'play', 'Play')}
</div>
<aside id="options" hidden>
  <div>Shading</div>
  <section class="shading"><button id="real">Realistic</button><button id="toon">Cartoon</button></section>
  <div>Palette</div>
  ${names.map(name => `<button data-palette="${name}"><i></i>${name}</button>`).join('')}
  <button id="lines">Contour lines</button><button id="foci">Mark first foci</button>
  <p>Drag the gold ring to move the source. Drag elsewhere to orbit. Scroll to zoom.</p>
</aside>
${button('show', 'restore', 'Show controls')}
<div role="status" id="status">Preparing the board…</div>
<dialog>
  <form method="dialog">${button('close', 'close', 'Close')}</form>
  <h2>When do geodesics meet?</h2>
  <p>Each path goes straight ahead in the geometry of the surface. Its speed is one, so the distance slider measures arc length along the path. Each path ends at the board’s edge.</p>
  <p><b>Stripes</b> start equally spaced by arc length along the left edge. One direction is carried along that edge by parallel transport. The angle is measured from the first coordinate direction at the edge midpoint.</p>
  <p><b>Fan</b> launches from a single point at equal angles in its tangent plane. Drag the gold ring or click on the surface to move the source.</p>
  <p>The pale central ray carries a signed transverse separation <i>j</i>. It measures how quickly neighboring geodesics move across that ray as we vary the starting distance along the edge or the angle in radians.</p>
  <div class="formula">j″(s) + K(s) j(s) = 0</div>
  <p>Here <i>K</i> is Gaussian curvature. Positive curvature bends the graph toward zero. A zero after launch marks a focus of the infinitesimal family. The nearby drawn paths approximate this behavior. On the plane, the graph is constant for stripes and linear for a fan.</p>
  <details><summary>DOP853 solver license</summary><pre></pre></details>
</dialog>`
document.body.append(root)
const get = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>('#' + id)!
const input = (id: string) => get<HTMLInputElement>(id)
const svg = (id: string) => root.querySelector<SVGElement>('#' + id)!
const canvas = get<HTMLCanvasElement>('art'),
  dialog = root.querySelector('dialog')!
dialog.querySelector('pre')!.textContent = license
const events = new AbortController(),
  { signal } = events
const view = await scene(canvas).catch(error => {
  get('status').textContent = 'Could not load the board.'
  throw error
})
const home = { az: -1.15, el: 0.81, zoom: 1 }
let camera = { ...home },
  origin: Pair = [-2.5, 0],
  pattern: Pattern = 'stripes',
  terrain: Terrain = 'ridge'
let model = board(terrain),
  rays: Rays,
  limit = 1,
  amount = 1
let palette: PaletteName = 'Lagoon',
  dark = true,
  clean = false,
  lines = true,
  foci = false,
  toon = false
let frame = 0,
  playing = false,
  last = 0,
  dirty = true
let yOf = (j: number) => j
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
function progress(id: string, label: string) {
  const el = input(id)
  el.style.setProperty(
    '--progress',
    (100 * (el.valueAsNumber - Number(el.min))) / (Number(el.max) - Number(el.min)) + '%',
  )
  get(id + 'Out').textContent = label
  el.setAttribute('aria-valuetext', label)
}
function label(id: string, glyph: Parameters<typeof icon>[0], text: string) {
  const b = get(id)
  b.innerHTML = icon(glyph)
  b.title = text
  b.setAttribute('aria-label', text)
}
function press(b: HTMLElement, on: boolean) {
  b.setAttribute('aria-pressed', String(on))
}
function paint() {
  const p = palettes[palette][dark ? 'dark' : 'light']
  root.classList.toggle('dark', dark)
  root.classList.toggle('cartoon', toon)
  root.style.setProperty('--accent', p.accent)
  root.style.setProperty('--curve', p.curve)
  for (const b of root.querySelectorAll<HTMLButtonElement>('[data-palette]')) {
    const name = b.dataset.palette as PaletteName
    press(b, name === palette)
    b.querySelector('i')!.style.background =
      'linear-gradient(100deg,' + palettes[name][dark ? 'dark' : 'light'].stops.join(',') + ')'
  }
  press(get('real'), !toon)
  press(get('toon'), toon)
  press(get('lines'), lines)
  press(get('foci'), foci)
  get<HTMLButtonElement>('lines').disabled = toon
  label('mode', dark ? 'sun' : 'moon', dark ? 'Light mode' : 'Dark mode')
  view.style(p, dark, toon, lines)
  invalidate()
}
function drawBoard() {
  view.build(model)
  for (const b of root.querySelectorAll<HTMLButtonElement>('[data-board]'))
    press(b, b.dataset.board === terrain)
  paint()
  update()
}
function dot(id: string, x: number, y: number) {
  svg(id).setAttribute('cx', String(x))
  svg(id).setAttribute('cy', String(y))
}
function plot() {
  const central = rays[middle]!
  const points = Array.from(
    { length: 161 },
    (_, i) => central.trajectory.evaluate(central.length * (i / 160))[3]!,
  )
  const lo = Math.min(-0.15, ...points),
    hi = Math.max(0.15, ...points)
  yOf = j => 82 - (72 * (j - lo)) / (hi - lo)
  svg('zero').setAttribute('d', 'M5 ' + yOf(0) + 'H235')
  svg('trace').setAttribute(
    'd',
    points.map((j, i) => (i ? 'L' : 'M') + (5 + (230 * i) / 160) + ' ' + yOf(j)).join(''),
  )
  const focus = central.foci[0]
  svg('focus').style.display = focus ? '' : 'none'
  get('jump').hidden = !focus
  if (focus) dot('focus', 5 + (230 * focus) / central.length, yOf(0))
  get('caption').textContent = focus
    ? 'First focus at s = ' + focus.toFixed(3)
    : 'No focus before ' + (central.edge ? 'the edge' : 's = ' + central.length.toFixed(2))
}
function compute() {
  const stripe = pattern === 'stripes',
    angle = input('angle').valueAsNumber,
    width = input('spread').valueAsNumber / 100
  press(get('stripes'), stripe)
  press(get('fan'), !stripe)
  get('subtitle').textContent = stripe
    ? 'Start parallel paths at equal distances along a curved edge.'
    : 'Send paths out from one point at equal angles.'
  progress('angle', angle + '°')
  progress('spread', stripe ? Math.round(width * 100) + '%' : (360 * width).toFixed(1) + '°')
  rays = model.launch(pattern, origin, angle, width)
  limit = Math.max(...rays.map(r => r.length))
  view.setRays(rays)
  plot()
  dirty = false
}
function invalidate() {
  if (!frame) frame = requestAnimationFrame(draw)
}
function update() {
  dirty = true
  invalidate()
}
function play(value: boolean) {
  playing = value
  if (value && amount >= 1) amount = 0
  last = performance.now()
  label('play', value ? 'pause' : 'play', value ? 'Pause' : 'Play')
  invalidate()
}
function draw(now: number) {
  frame = 0
  if (dirty) compute()
  if (playing) {
    amount = Math.min(1, amount + clamp(now - last, 0, 75) / 9000)
    last = now
    if (amount === 1) play(false)
    else invalidate()
  }
  const s = amount * limit,
    ray = rays[middle]!,
    t = Math.min(s, ray.length)
  view.reveal(s, foci)
  dot('cursor', 5 + (230 * t) / ray.length, yOf(ray.trajectory.evaluate(t)[3]!))
  input('distance').valueAsNumber = Math.round(1000 * amount)
  progress('distance', s.toFixed(2))
  view.draw(camera.az, camera.el, camera.zoom, clean)
  get('status').hidden = true
}
function menu(on: boolean) {
  get('options').hidden = !on
  get('display').setAttribute('aria-expanded', String(on))
}
function hide() {
  clean = !clean
  menu(false)
  root.classList.toggle('clean', clean)
  invalidate()
}
get('hide').onclick = get('show').onclick = hide
get('display').onclick = () => menu(get('options').hidden)
get('mode').onclick = () => {
  dark = !dark
  paint()
}
get('real').onclick = get('toon').onclick = e => {
  toon = e.currentTarget === get('toon')
  paint()
}
get('lines').onclick = () => {
  lines = !lines
  paint()
}
get('foci').onclick = () => {
  foci = !foci
  paint()
}
get('why').onclick = () => {
  play(false)
  dialog.showModal()
}
get('play').onclick = () => play(!playing)
get('jump').onclick = () => {
  amount = rays[middle]!.foci[0]! / limit
  play(false)
}
input('distance').oninput = () => {
  amount = input('distance').valueAsNumber / 1000
  play(false)
}
input('angle').oninput = input('spread').oninput = update
get('stripes').onclick = get('fan').onclick = e => {
  const next = e.currentTarget === get('fan') ? 'fan' : 'stripes'
  if (next === pattern) return
  pattern = next
  input('spread').value = pattern === 'fan' ? '34' : '78'
  update()
}
for (const b of root.querySelectorAll<HTMLButtonElement>('[data-board]'))
  b.onclick = () => {
    terrain = b.dataset.board as Terrain
    model = board(terrain)
    drawBoard()
  }
for (const b of root.querySelectorAll<HTMLButtonElement>('[data-palette]'))
  b.onclick = () => {
    palette = b.dataset.palette as PaletteName
    paint()
  }
get('reset').onclick = () => {
  camera = { ...home }
  origin = [-2.5, 0]
  amount = 1
  pattern = 'stripes'
  input('angle').value = '6'
  input('spread').value = '78'
  play(false)
  terrain = 'ridge'
  model = board(terrain)
  drawBoard()
}
let drag: { x: number; y: number; id: number; moving: boolean; moved: boolean } | undefined
function moveSource(x: number, y: number) {
  const p = view.pick(x, y)
  if (p) {
    origin = [pattern === 'fan' ? clamp(p[0], -3.6, 3.6) : origin[0], clamp(p[1], -2.55, 2.55)]
    update()
  }
}
canvas.onpointerdown = e => {
  canvas.setPointerCapture(e.pointerId)
  drag = {
    x: e.clientX,
    y: e.clientY,
    id: e.pointerId,
    moving: view.nearGrip(e.clientX, e.clientY),
    moved: false,
  }
}
canvas.onpointermove = e => {
  if (!drag) {
    canvas.style.cursor = view.nearGrip(e.clientX, e.clientY) ? 'move' : 'grab'
    return
  }
  if (drag.id !== e.pointerId) return
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y
  if (!drag.moved && Math.hypot(dx, dy) < 3) return
  drag.moved = true
  if (drag.moving && pattern === 'stripes') {
    origin = [origin[0], view.alongEdge(model, e.clientX, e.clientY)]
    update()
  } else if (drag.moving) moveSource(e.clientX, e.clientY)
  else {
    camera.az -= dx * 0.008
    camera.el = clamp(camera.el + dy * 0.007, 0.22, 1.565)
    invalidate()
  }
  drag.x = e.clientX
  drag.y = e.clientY
}
canvas.onpointerup = e => {
  if (drag && !drag.moved) moveSource(e.clientX, e.clientY)
  drag = undefined
}
canvas.onlostpointercapture = () => {
  drag = undefined
}
canvas.onwheel = e => {
  e.preventDefault()
  camera.zoom = clamp(camera.zoom * Math.exp(-e.deltaY * 0.001), 0.5, 3)
  invalidate()
}
window.addEventListener(
  'pointerdown',
  e => {
    if (!(e.target as Element).closest('#display,#options')) menu(false)
  },
  { signal },
)
window.addEventListener(
  'keydown',
  e => {
    if (dialog.open || e.ctrlKey || e.altKey || e.metaKey) return
    if (e.key === 'Escape') {
      if (clean) hide()
      else menu(false)
    }
    if (e.key === ' ' && !(e.target as Element).closest('button')) {
      e.preventDefault()
      play(!playing)
    }
    if (e.target !== canvas || !e.key.startsWith('Arrow')) return
    e.preventDefault()
    camera.az += 0.1 * (Number(e.key === 'ArrowLeft') - Number(e.key === 'ArrowRight'))
    camera.el = clamp(
      camera.el + 0.1 * (Number(e.key === 'ArrowUp') - Number(e.key === 'ArrowDown')),
      0.22,
      1.565,
    )
    invalidate()
  },
  { signal },
)
const observer = new ResizeObserver(() => {
  view.resize()
  if (rays) view.setRays(rays)
  invalidate()
})
observer.observe(canvas)
view.resize()
drawBoard()
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    observer.disconnect()
    cancelAnimationFrame(frame)
    events.abort()
    view.dispose()
    root.remove()
  })
