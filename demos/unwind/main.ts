import './style.css'
import { palettes, type PaletteName } from '../_shared/studies/palettes.ts'
import { endpointDistance, limit, extent, point } from '../associate-family/model.ts'
import { angleAt, phaseAt } from './model.ts'
import { createScene } from './scene.ts'

document.title = 'Unwinding a circle · Steve Trettel'
const icons = {
  reverse: '<path d="M4 8h16l-4-4M20 16H4l4 4"/>',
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
}
const icon = (name: keyof typeof icons) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`
const button = (id: string, glyph: keyof typeof icons, title: string) =>
  `<button id="${id}" aria-label="${title}" title="${title}">${icon(glyph)}</button>`

// The preset thumbnails are orthographic drawings of the same parameter lines.
function sketch(theta: number) {
  function line(f: (s: number) => readonly [number, number, number]) {
    return Array.from({ length: 49 }, (_, i) => {
      const [x, y, z] = f(i / 24 - 1)
      return (
        (i ? 'L' : 'M') +
        (x * 0.94 - y * 0.34).toFixed(2) +
        ' ' +
        (0.28 * (0.34 * x + 0.94 * y) - 0.96 * z).toFixed(2)
      )
    }).join('')
  }
  const lines = Array.from(
    { length: 13 },
    (_, i) =>
      line(s => point(s * Math.PI, (i / 6 - 1) * extent, theta)) +
      line(s => point((i / 6 - 1) * Math.PI, s * extent, theta)),
  ).join('')
  return `<svg viewBox="-3 -4 6 8" aria-hidden="true"><path d="${lines}"/></svg>`
}
const names = Object.keys(palettes) as PaletteName[]
const root = document.createElement('main')
root.innerHTML = `
  <canvas tabindex="0" aria-label="Minimal surface. Drag to orbit and pinch to zoom. With the normal visible, drag on the sheet to move it."></canvas>
  <header>
    <div class="brand">${sketch(0.65)}Steve Trettel</div>
    <div class="tools">
      ${button('reset', 'reset', 'Reset view')}
      ${button('mode', 'moon', 'Dark mode')}
      ${button('hide', 'expand', 'Hide controls')}
      <button id="display" aria-label="Display" aria-controls="options" aria-expanded="false">${icon('settings')}<span>Display</span></button>
    </div>
  </header>
  <section class="story">
    <h1>Unwinding<br> <em>a circle</em></h1>
    <p>Can a circle straighten out without stretching the surface beneath it?</p>
    <button id="why">${icon('info')}The mathematics</button>
  </section>
  <section class="measure" aria-label="Measurements">
    <div>Curve length <strong>2π</strong></div>
    <div class="bar"><i></i></div>
    <div>Distance between ends <strong id="gap"></strong></div>
    <div class="bar"><i id="span"></i></div>
  </section>
  <div class="transport">
    ${button('play', 'play', 'Play')}
    <label><span>Deformation <output for="theta"></output></span>
      <input id="theta" type="range" min="0" max="90" step=".1" aria-label="Deformation angle in degrees">
    </label>
    ${button('reverse', 'reverse', 'Reverse direction')}
  </div>
  <nav aria-label="Choose an angle">
    ${['Catenoid', 'Halfway', 'Helicoid']
      .map(
        (label, i) => `<button data-stop="${i}">
      ${sketch((i * limit) / 2)}<span>${label}<small>${i * 45}°</small></span></button>`,
      )
      .join('')}
  </nav>
  <aside id="options" hidden>
    <div>Palette</div>
    ${names.map(name => `<button data-palette="${name}"><i></i>${name}</button>`).join('')}
    <label>Coordinate grid<input type="checkbox" checked id="grid"></label>
    <label>Join endpoints<input type="checkbox" id="chord"></label>
    <label>Surface normal<input type="checkbox" id="normal"></label>
    <p>Drag on the surface to move the normal. Its direction stays fixed as the sheet unwinds.</p>
  </aside>
  <dialog>
    <form method="dialog">${button('close', 'close', 'Close')}</form>
    <h2>Where does the length go?</h2>
    <p>Cut the catenoid along a meridian. Its waist is a circle of radius one. As the two edges part, that circle follows a helix.</p>
    <div class="formula">γ(u) = (cos θ cos u, cos θ sin u, u sin θ)</div>
    <p>For −π ≤ u ≤ π the speed is exactly one. The curve always has length 2π. Its endpoints have the same horizontal coordinates, so their distance is 2π sin θ.</p>
    <p>At 90° the helix has radius zero. The curve runs straight up the axis of the helicoid.</p>
    <p>Every curve on this sheet keeps its length. The metric at every angle is <i>ds² = cosh² v (du² + dv²)</i>.</p>
  </dialog>
  ${button('show', 'restore', 'Show controls')}
  <div role="status">Preparing the surface…</div>
`
document.body.append(root)
const get = <E extends HTMLElement = HTMLElement>(id: string) => root.querySelector<E>('#' + id)!
const status = root.querySelector<HTMLElement>('[role=status]')!
const control = get<HTMLInputElement>('theta')
const output = root.querySelector('output')!
const dialog = root.querySelector('dialog')!
const paletteButtons = root.querySelectorAll<HTMLButtonElement>('[data-palette]')
const stops = root.querySelectorAll<HTMLButtonElement>('[data-stop]')
const toggles = root.querySelectorAll<HTMLInputElement>('aside input')
const checked = (id: string) => get<HTMLInputElement>(id).checked
const events = new AbortController()
let dark = false,
  clean = false,
  palette: PaletteName = 'Iris'
let frame = 0,
  running = false,
  direction = 1,
  phase = 0.5,
  last = 0
const scene = await createScene(root.querySelector('canvas')!, events.signal, invalidate).catch(
  error => {
    status.textContent = 'Could not load the drawing. Reload to try again.'
    throw error
  },
)

function invalidate() {
  if (!frame) frame = requestAnimationFrame(render)
}
function render(now: number) {
  frame = 0
  if (running) {
    phase = Math.max(0, Math.min(1, phase + (direction * Math.max(0, now - last)) / 6000))
    last = now
    showAngle(angleAt(phase))
    if (phase === 0 || phase === 1) play(false)
    else invalidate()
  }
  scene.render()
  status.hidden = true
}
function showAngle(theta: number) {
  scene.update(theta)
  const degrees = (theta * 90) / limit
  control.value = String(degrees)
  output.value = Number(degrees.toFixed(1)) + '°'
  control.style.setProperty('--progress', (degrees / 90) * 100 + '%')
  const gap = endpointDistance(theta)
  get('gap').textContent =
    theta === 0
      ? '0'
      : theta === limit
        ? '2π'
        : Math.abs(theta - limit / 2) < 1e-10
          ? '√2 π'
          : gap.toFixed(3)
  get('span').style.width = 100 * Math.sin(theta) + '%'
  for (const b of stops)
    b.setAttribute('aria-pressed', String(Math.abs(+b.dataset.stop! * 45 - degrees) < 1e-8))
}
function describe(id: string, glyph: keyof typeof icons, label: string) {
  const b = get(id)
  b.innerHTML = icon(glyph)
  b.title = label
  b.setAttribute('aria-label', label)
}
function play(on: boolean) {
  running = on
  last = performance.now()
  if (running) {
    if (phase === 0) direction = 1
    if (phase === 1) direction = -1
    invalidate()
  }
  describe('play', on ? 'pause' : 'play', on ? 'Pause' : 'Play')
}
function choose(theta: number) {
  play(false)
  phase = phaseAt(theta)
  showAngle(theta)
  invalidate()
}
function style() {
  const mode = dark ? 'dark' : 'light'
  const colors = palettes[palette][mode]
  root.classList.toggle('dark', dark)
  root.style.setProperty('--accent', colors.accent)
  root.style.setProperty('--curve', colors.curve)
  for (const b of paletteButtons) {
    const name = b.dataset.palette as PaletteName
    b.setAttribute('aria-pressed', String(name === palette))
    b.querySelector('i')!.style.background =
      `linear-gradient(110deg,${palettes[name][mode].stops.join(',')})`
  }
  describe('mode', dark ? 'sun' : 'moon', dark ? 'Light mode' : 'Dark mode')
  scene.style(colors, dark, checked('grid'), checked('chord'), checked('normal'))
  invalidate()
}
function menu(open: boolean) {
  get('options').hidden = !open
  get('display').setAttribute('aria-expanded', String(open))
}
function toggle() {
  clean = !clean
  menu(false)
  root.classList.toggle('clean', clean)
  get(clean ? 'show' : 'hide').focus()
  scene.setClean(clean)
}
control.oninput = () => choose((control.valueAsNumber * limit) / 90)
for (const b of stops) b.onclick = () => choose((+b.dataset.stop! * limit) / 2)
for (const b of paletteButtons)
  b.onclick = () => {
    palette = b.dataset.palette as PaletteName
    style()
  }
for (const b of toggles) b.oninput = style
get('reset').onclick = () => {
  scene.reset()
  direction = 1
  choose(limit / 2)
}
get('mode').onclick = () => {
  dark = !dark
  style()
}
get('play').onclick = () => play(!running)
get('reverse').onclick = () => {
  direction *= -1
  play(true)
}
get('hide').onclick = get('show').onclick = toggle
get('display').onclick = () => menu(get('options').hidden)
get('why').onclick = () => {
  play(false)
  dialog.showModal()
}
window.addEventListener(
  'pointerdown',
  e => {
    if (!(e.target as Element).closest('#display, #options')) menu(false)
  },
  { signal: events.signal },
)
window.addEventListener(
  'keydown',
  e => {
    if (dialog.open || e.metaKey || e.ctrlKey || e.altKey) return
    if (e.key === 'Escape') {
      menu(false)
      if (clean) toggle()
    }
    if (e.key === 'h') toggle()
    if (e.key === 'r') get('reset').click()
    if (e.key === ' ' && !(e.target as Element).closest('button, input[type=checkbox]')) {
      e.preventDefault()
      play(!running)
    }
  },
  { signal: events.signal },
)
style()
choose(limit / 2)
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    events.abort()
    cancelAnimationFrame(frame)
    scene.dispose()
    root.remove()
  })
