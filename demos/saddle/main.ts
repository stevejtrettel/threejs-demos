import './style.css'
import { createScene } from './scene.ts'
import { palettes, type PaletteName } from '../_shared/studies/palettes.ts'

document.title = 'Lines on a saddle · Steve Trettel'
const icons = {
  reset: '<path d="M3 4v6h6"/><path d="M3.5 9a9 9 0 1 1 1.4 9"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4L19 5"/>',
  moon: '<path d="M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14Z"/>',
  expand: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  restore: '<path d="M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4"/>',
  settings:
    '<path d="M3 7h4m5 0h9M3 17h9m5 0h4"/><circle cx="9.5" cy="7" r="2.5"/><circle cx="14.5" cy="17" r="2.5"/>',
  play: '<path fill="currentColor" d="M7 4.9a.8.8 0 0 1 1.2-.7l11 7.1a.8.8 0 0 1 0 1.4l-11 7.1a.8.8 0 0 1-1.2-.7z"/>',
  pause: '<path stroke-width="4" d="M8 5v14M16 5v14"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.5"/>',
  orbit:
    '<ellipse cx="12" cy="12" rx="11" ry="5.5" transform="rotate(-25 12 12)"/><circle cx="12" cy="12" r="3"/>',
}
const icon = (name: keyof typeof icons) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`
const button = (id: string, glyph: keyof typeof icons, title: string) =>
  `<button id="${id}" aria-label="${title}" title="${title}">${icon(glyph)}</button>`
const mark = Array.from({ length: 10 }, (_, i) => {
  const t = i / 9
  return `<path d="M${2 + 16 * t} ${10 + 23 * t}L${22 + 16 * t} ${5 + 9 * t} M${2 + 20 * t} ${10 - 5 * t}L${18 + 20 * t} ${33 - 19 * t}"/>`
}).join('')
const names = Object.keys(palettes) as PaletteName[]
const root = document.createElement('main')
root.innerHTML = `
  <canvas tabindex="0" aria-label="Saddle surface. Drag or use arrow keys to orbit. Scroll to zoom."></canvas>
  <header>
    <div class="brand"><svg viewBox="0 0 40 38" aria-hidden="true">${mark}</svg>Steve Trettel</div>
    <div class="tools">
      ${button('reset', 'reset', 'Reset view')}
      ${button('mode', 'moon', 'Dark mode')}
      ${button('hide', 'expand', 'Hide controls')}
      <button id="display" aria-label="Display" aria-expanded="false" aria-controls="options">${icon('settings')}<span>Display</span></button>
    </div>
  </header>
  <section class="intro">
    <h1>Lines on<br> a <em>saddle</em></h1>
    <p>Rotate a line in the plane and follow its lift onto the surface <i>z = xy</i>.</p>
    <button id="explain">${icon('info')}The mathematics</button>
    <div class="pair">
      <svg id="dial" viewBox="-60 -60 120 120" aria-label="Line in the xy plane. Drag to change the angle.">
        <circle r="44" class="disc"/>
        <path d="M-49 0H49M0-49V49" class="axes"/>
        <text x="51" y="5">x</text><text x="-3.5" y="-51">y</text>
        <path id="sweep"/>
        <g id="chord"><path d="M-44 0H44"/><circle cx="44" r="3"/><circle cx="-44" r="3"/></g>
      </svg>
      <div class="caption"><span id="kind">Parabola</span><output id="equation"></output></div>
    </div>
  </section>
  <section id="options" hidden>
    <div class="sub">Palette</div>
    <div class="choices">${names.map(name => `<button data-name="${name}"><span></span>${name}</button>`).join('')}</div>
    <label>Coordinate grid<input type="checkbox" id="grid" checked></label>
    <div class="windows">
      <label for="reflection">Window reflections</label>
      <kbd title="Press W to compare with the original">W</kbd>
      <output id="level" for="reflection"></output>
    </div>
    <input id="reflection" type="range" min="0" max="100" value="80" aria-keyshortcuts="w">
  </section>
  <section class="transport" aria-label="Line angle">
    ${button('play', 'play', 'Play rotation')}
    <div class="track">
      <input id="angle" type="range" min="0" max="180" step="1" value="45" aria-label="Line angle in degrees">
      <div class="ticks"></div>
      <div class="labels">${[0, 45, 90, 135, 180].map(v => `<button data-degrees="${v}">${v}°</button>`).join('')}</div>
    </div>
    <label class="degrees"><span><i>θ</i> = </span><input id="degrees" type="number" min="0" max="180" aria-label="Exact angle in degrees">°</label>
  </section>
  <div class="hint">${icon('orbit')}Drag to orbit</div>
  ${button('show', 'restore', 'Show controls')}
  <div id="status" role="status">Preparing the surface…</div>
  <dialog>
    ${button('close', 'close', 'Close')}
    <h2>When is the lift straight?</h2>
    <p>A line through the origin at angle <i>θ</i> has coordinates</p>
    <div class="formula">x = t cos θ, &nbsp; y = t sin θ.</div>
    <p>On the saddle the height is their product. Using the double-angle identity gives</p>
    <div class="formula">z = xy = ½ sin(2θ) t².</div>
    <p>Along either coordinate axis the height stays zero. Every other direction gives a parabola. At 45° it opens upward, and at 135° it opens downward.</p>
    <p class="note">The circle shows the line from above. Drag its ends or choose an angle below the surface.</p>
  </dialog>
`
document.body.append(root)
const get = <E extends HTMLElement = HTMLElement>(id: string) => root.querySelector<E>('#' + id)!
const canvas = root.querySelector('canvas')!
const range = get<HTMLInputElement>('angle')
const number = get<HTMLInputElement>('degrees')
const grid = get<HTMLInputElement>('grid')
const reflection = get<HTMLInputElement>('reflection')
const dial = root.querySelector<SVGSVGElement>('#dial')!
const dialog = root.querySelector('dialog')!
const events = new AbortController()
const { signal } = events

const scene = await createScene(canvas).catch(error => {
  get('status').textContent = 'Could not load the surface. Reload to try again.'
  throw error
})

const home = { az: -0.065, el: 0.345, zoom: 1, degrees: 45 }
let orbit = { ...home }
let angle = home.degrees,
  dark = false,
  running = false,
  clean = false,
  palette: PaletteName = 'Lagoon'
let frame = 0,
  last = 0

function invalidate() {
  if (!frame) frame = requestAnimationFrame(render)
}
function render(now: number) {
  frame = 0
  if (running) {
    angle = (angle + Math.min(now - last, 60) * 0.018) % 180
    updateLine()
    invalidate()
  }
  last = now
  scene.draw(orbit.az, orbit.el, orbit.zoom, clean)
  get('status').hidden = true
}

function updateLine() {
  // Interpolate smoothly between whole-degree stops while the animation runs.
  scene.setAngle((angle * Math.PI) / 180)
  const degrees = Math.round(angle)
  const theta = (degrees * Math.PI) / 180
  range.value = String(degrees)
  root.style.setProperty('--angle', angle / 1.8 + '%')
  if (document.activeElement !== number) number.value = range.value
  dial.querySelector('#chord')!.setAttribute('transform', 'rotate(' + -degrees + ')')
  dial
    .querySelector('#sweep')!
    .setAttribute('d', `M0 0H21A21 21 0 0 0 ${21 * Math.cos(theta)} ${-21 * Math.sin(theta)}Z`)
  const k = Math.sin(2 * theta) / 2
  const straight = Math.abs(k) < 1e-10
  get('kind').textContent = straight ? 'Straight line' : 'Parabola'
  const value = Math.abs(k).toFixed(3).replace(/0+$/, '').replace(/\.$/, '')
  get('equation').innerHTML = straight
    ? '<i>z</i> = 0'
    : `<i>z</i> ${Math.abs(k - Number(k.toFixed(3))) < 1e-10 ? '=' : '≈'} ${k < 0 ? '−' : ''}${value}<i>t</i>²`
}

function updateStyle() {
  const mode = dark ? 'dark' : 'light'
  const colors = palettes[palette][mode]
  root.classList.toggle('dark', dark)
  root.style.setProperty('--accent', colors.accent)
  root.style.setProperty('--curve', colors.curve)
  scene.style(colors, dark, grid.checked)
  for (const b of root.querySelectorAll<HTMLButtonElement>('[data-name]')) {
    const name = b.dataset.name as PaletteName
    b.setAttribute('aria-pressed', String(name === palette))
    b.querySelector('span')!.style.background =
      `linear-gradient(115deg,${palettes[name][mode].stops.join(',')})`
  }
  describe('mode', dark ? 'sun' : 'moon', dark ? 'Light mode' : 'Dark mode')
  invalidate()
}

let lastStrength = reflection.valueAsNumber
function updateReflections() {
  const value = reflection.valueAsNumber
  if (value > 0) lastStrength = value
  get('level').textContent = value + '%'
  scene.setReflections(value / 100)
  invalidate()
}

function describe(id: string, glyph: keyof typeof icons, label: string) {
  const b = get(id)
  b.innerHTML = icon(glyph)
  b.title = label
  b.setAttribute('aria-label', label)
}
function play(on: boolean) {
  if (running && !on) {
    angle = Math.round(angle)
    updateLine()
  }
  running = on
  last = performance.now()
  describe('play', running ? 'pause' : 'play', running ? 'Pause rotation' : 'Play rotation')
  invalidate()
}
function choose(value: number) {
  if (!Number.isFinite(value)) return
  if (running) play(false)
  angle = Math.max(0, Math.min(180, Math.round(value)))
  updateLine()
  invalidate()
}
function options(open: boolean) {
  get('options').hidden = !open
  get('display').setAttribute('aria-expanded', String(open))
}
function toggle() {
  clean = !clean
  options(false)
  root.classList.toggle('clean', clean)
  get(clean ? 'show' : 'hide').focus()
  invalidate()
}
function reset() {
  orbit = { ...home }
  choose(home.degrees)
}
get('play').onclick = () => play(!running)
get('mode').onclick = () => {
  dark = !dark
  updateStyle()
}
get('reset').onclick = reset
get('hide').onclick = get('show').onclick = toggle
get('display').onclick = () => options(get('options').hidden)
get('explain').onclick = () => {
  play(false)
  dialog.showModal()
}
get('close').onclick = () => dialog.close()
dialog.onclick = e => {
  const rect = dialog.getBoundingClientRect()
  if (
    e.clientX < rect.left ||
    e.clientX > rect.right ||
    e.clientY < rect.top ||
    e.clientY > rect.bottom
  )
    dialog.close()
}
grid.oninput = updateStyle
reflection.oninput = updateReflections
for (const b of root.querySelectorAll<HTMLButtonElement>('[data-name]')) {
  b.onclick = () => {
    palette = b.dataset.name as PaletteName
    updateStyle()
  }
}
for (const b of root.querySelectorAll<HTMLButtonElement>('[data-degrees]')) {
  b.onclick = () => choose(Number(b.dataset.degrees))
}
range.oninput = () => choose(range.valueAsNumber)
number.onfocus = () => play(false)
number.oninput = () => choose(number.valueAsNumber)
number.onblur = () => {
  number.value = range.value
}
number.onkeydown = e => {
  if (e.key === 'Enter') number.blur()
}
function pointAngle(e: PointerEvent) {
  const r = dial.getBoundingClientRect()
  const x = e.clientX - r.left - r.width / 2,
    y = r.top + r.height / 2 - e.clientY
  if (Math.hypot(x, y) > 4) choose(((Math.atan2(y, x) * 180) / Math.PI + 180) % 180)
}
dial.onpointerdown = e => {
  dial.setPointerCapture(e.pointerId)
  pointAngle(e)
}
dial.onpointermove = e => {
  if (dial.hasPointerCapture(e.pointerId)) pointAngle(e)
}
function turn(dx: number, dy: number) {
  orbit.az -= dx * 0.007
  orbit.el = Math.max(0.06, Math.min(1.56, orbit.el + dy * 0.007))
  invalidate()
}
const touches = new Map<number, [number, number]>()
function separation() {
  const [a, b] = [...touches.values()]
  return a && b ? Math.hypot(b[0] - a[0], b[1] - a[1]) : 0
}
function scale(ratio: number) {
  orbit.zoom = Math.min(2.5, Math.max(0.5, orbit.zoom * ratio))
  invalidate()
}
canvas.onpointerdown = e => {
  canvas.setPointerCapture(e.pointerId)
  touches.set(e.pointerId, [e.clientX, e.clientY])
}
canvas.onpointermove = e => {
  const old = touches.get(e.pointerId)
  if (!old) return
  const before = separation()
  touches.set(e.pointerId, [e.clientX, e.clientY])
  if (touches.size === 1) turn(e.clientX - old[0], e.clientY - old[1])
  else if (before) scale(separation() / before)
}
canvas.onlostpointercapture = e => touches.delete(e.pointerId)
canvas.onwheel = e => {
  e.preventDefault()
  scale(Math.exp(-e.deltaY * 0.001))
}
canvas.onkeydown = e => {
  if (e.key.startsWith('Arrow')) {
    e.preventDefault()
    turn(
      e.key === 'ArrowLeft' ? -10 : e.key === 'ArrowRight' ? 10 : 0,
      e.key === 'ArrowDown' ? -10 : e.key === 'ArrowUp' ? 10 : 0,
    )
  }
}
window.addEventListener(
  'pointerdown',
  e => {
    if (!(e.target as Element).closest('#display, #options')) options(false)
  },
  { signal },
)
window.addEventListener(
  'keydown',
  e => {
    if (dialog.open || e.target === number || e.ctrlKey || e.altKey || e.metaKey) return
    if (e.key === 'Escape') {
      options(false)
      if (clean) toggle()
    }
    if (e.key === 'h') toggle()
    if (e.key === 'r') reset()
    if (e.key === 'w' && !e.repeat) {
      reflection.valueAsNumber = reflection.valueAsNumber ? 0 : lastStrength
      updateReflections()
    }
    if (e.key === ' ' && !(e.target as Element).closest('button')) {
      e.preventDefault()
      play(!running)
    }
  },
  { signal },
)
const observer = new ResizeObserver(() => {
  scene.resize()
  invalidate()
})
observer.observe(canvas)
updateLine()
updateStyle()
updateReflections()
scene.resize()
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    cancelAnimationFrame(frame)
    observer.disconnect()
    events.abort()
    scene.dispose()
    root.remove()
  })
