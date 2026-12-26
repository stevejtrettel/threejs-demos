import '../_shared/studies/study.css'
import './style.css'
import { icon, button, rings } from '../_shared/studies/icons.ts'
import { palettes, type PaletteName } from '../_shared/studies/palettes.ts'
import license from '../../kit/math/integrate/dop853-license.txt?raw'
import { orbit, period, player } from './model.ts'
import { scene, type Colors } from './scene.ts'
import { globe } from './globe.ts'

document.title = 'Figure eight · Steve Trettel'
const model = orbit()
const read = player(model.motion)
const names = Object.keys(palettes) as PaletteName[]
const root = document.createElement('main')
root.className = 'dark'
root.innerHTML = `
<canvas id="art" aria-label="Three equal masses tracing a figure eight. Drag a body along its path."></canvas>
<header>
  <div class="brand">${rings(6, 0)}Steve Trettel</div>
  <div class="tools">
    ${button('reset', 'reset', 'Reset view')}
    ${button('mode', 'sun', 'Light mode')}
    ${button('hide', 'expand', 'Hide controls')}
    <button id="display" aria-expanded="false" aria-controls="options" aria-label="Display">${icon('settings')}<span>Display</span></button>
  </div>
</header>
<section class="intro">
  <h1>Figure <em>eight</em></h1>
  <p>Three equal masses chase each other along one orbit, a third of a period apart.</p>
  <button id="why">${icon('info')}The mathematics</button>
</section>
<section class="base">
  <canvas id="sphere" tabindex="0" aria-label="Shape sphere. Drag or use arrow keys to rotate. Select an equatorial dot to see an alignment."></canvas>
  <div class="caption">
    <div class="index"><b>Shape sphere</b></div>
    <span id="orientation"></span>
  </div>
</section>
<section class="controls" aria-label="Playback">
  <div class="transport">
    ${button('play', 'play', 'Play')}
    <button id="reverse" aria-label="Reverse playback" title="Reverse playback" aria-pressed="false">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h11a5 5 0 1 1 0 10h-3M9 3 5 7l4 4"/></svg>
    </button>
    <label><span>Time <output for="time"></output></span>
      <input type="range" min="0" max="12000" id="time" aria-label="Orbit time">
    </label>
    <button id="speed" title="Playback speed">1×</button>
  </div>
  <nav aria-label="Alignments">
    <span>Alignments</span>
    ${model.crossings
      .map(
        (
          { middle },
          i,
        ) => `<button data-index="${i}" aria-label="Alignment ${i + 1}, body ${middle + 1} in the middle" title="Alignment ${i + 1} · press ${i + 1}">
      <i style="background:var(--body${middle})"></i>${i + 1}</button>`,
      )
      .join('')}
  </nav>
</section>
<aside id="options" hidden>
  <div>Shading</div>
  <section aria-label="Shading" class="shading">
    <button data-shading="realistic">Realistic</button>
    <button data-shading="cartoon">Cartoon</button>
  </section>
  <div>Palette</div>
  ${names.map(name => `<button data-palette="${name}"><i></i>${name}</button>`).join('')}
  <button id="connect" aria-pressed="true">Join the bodies <span></span></button>
  <p>Drag a body along its orbit or turn the sphere. Press <b>1–6</b> for alignments and <b>Space</b> to play or pause.</p>
</aside>
<dialog>
  <form method="dialog">${button('close', 'close', 'Close')}</form>
  <h2>One orbit, three bodies</h2>
  <p>Three equal masses move under Newtonian gravity. Each follows the same figure eight one third of a period behind another. The colored trails show where each mass has been in the current playback direction.</p>
  <p>Imagine moving, rotating and resizing the triangle until only its shape remains. Each such labeled shape gives a point on the sphere. The two hemispheres distinguish clockwise and counterclockwise order.</p>
  <p>The equator represents triangles flattened into a line. These alignments are called <em>syzygies</em>. Each colored dot identifies the middle body. Select it twice to see the same shape half a period apart.</p>
  <p>We integrate one period from Simó’s initial data with DOP853. The orbit closes to within 10⁻⁹ in position and velocity. One recording drives both views.</p>
  <p id="details">Period ${period.toFixed(9)} · ${model.motion.steps} accepted steps</p>
  <details><summary>DOP853 solver license</summary><pre></pre></details>
</dialog>
<div role="status">Preparing the orbit…</div>
${button('show', 'restore', 'Show controls')}`
document.body.append(root)
const get = <E extends HTMLElement = HTMLElement>(id: string) => root.querySelector<E>('#' + id)!
const time = get<HTMLInputElement>('time')
const status = root.querySelector<HTMLElement>('[role=status]')!
const dialog = root.querySelector('dialog')!
dialog.querySelector('pre')!.textContent = license
const events = new AbortController()
const alignments = [...root.querySelectorAll<HTMLButtonElement>('[data-index]')]
const initial = period / 12
let t = initial,
  running = false,
  backward = false,
  clean = false,
  connect = true
let ready = false
let rate = 1,
  last = 0,
  frame = 0
let dark = true,
  palette: PaletteName = 'Lagoon'
let illustrated = new URL(location.href).searchParams.get('shading') === 'cartoon'
let colors: Colors
const ball = globe(get('sphere'), model, invalidate, middle => {
  const pair = model.crossings.filter(e => e.middle === middle)
  seek((pair.find(e => e.t > t + 1e-7) ?? pair[0]!).t)
})
const view = await scene(get('art'), model, invalidate, seek).catch(error => {
  status.textContent = 'The orbit could not load.'
  throw error
})

function invalidate() {
  if (ready && !frame) frame = requestAnimationFrame(render)
}
function render(now: number) {
  frame = 0
  if (running) {
    const dt = Math.min(80, Math.max(0, now - last))
    t = (t + period + (dt * rate * (backward ? -1 : 1) * period) / 12000) % period
    last = now
    invalidate()
  }
  const { state, shape } = read(t)
  view.draw(state, t, backward, connect)
  if (!clean) {
    const p = palettes[palette][dark ? 'dark' : 'light']
    ball.draw(shape, colors, p.accent, dark)
    time.value = String((12000 * t) / period)
    time.style.setProperty('--progress', (100 * t) / period + '%')
    time.setAttribute('aria-valuetext', t.toFixed(4))
    root.querySelector('output')!.textContent = 't = ' + t.toFixed(3)
    const active = model.crossings.findIndex(
      e => Math.abs(t - e.t) < 1e-8 || (e.t === 0 && period - t < 1e-8),
    )
    const text =
      active >= 0
        ? 'Body ' + (model.crossings[active]!.middle + 1) + ' in the middle'
        : shape[2] > 0
          ? 'Counterclockwise'
          : 'Clockwise'
    if (get('orientation').textContent !== text) get('orientation').textContent = text
    for (const [i, b] of alignments.entries()) {
      const pressed = String(i === active)
      if (b.getAttribute('aria-pressed') !== pressed) b.setAttribute('aria-pressed', pressed)
    }
  }
  status.hidden = true
}
function describe(id: string, glyph: Parameters<typeof icon>[0], title: string) {
  const b = get(id)
  b.innerHTML = icon(glyph)
  b.setAttribute('aria-label', title)
  b.title = title
}
function play(enabled: boolean) {
  running = enabled
  last = performance.now()
  describe('play', running ? 'pause' : 'play', running ? 'Pause' : 'Play')
  invalidate()
}
function seek(value: number) {
  t = Math.max(0, Math.min(period, value))
  if (running) play(false)
  invalidate()
}
function paint() {
  const p = palettes[palette][dark ? 'dark' : 'light']
  colors = [p.curve, p.stops[1], p.probe]
  root.classList.toggle('dark', dark)
  root.classList.toggle('cartoon', illustrated)
  root.style.setProperty('--accent', p.accent)
  colors.forEach((color, i) => root.style.setProperty('--body' + i, color))
  describe('mode', dark ? 'sun' : 'moon', dark ? 'Light mode' : 'Dark mode')
  for (const b of root.querySelectorAll<HTMLButtonElement>('[data-shading]'))
    b.setAttribute(
      'aria-pressed',
      String(b.dataset.shading === (illustrated ? 'cartoon' : 'realistic')),
    )
  for (const b of root.querySelectorAll<HTMLButtonElement>('[data-palette]')) {
    const name = b.dataset.palette as PaletteName
    b.setAttribute('aria-pressed', String(name === palette))
    const p = palettes[name][dark ? 'dark' : 'light']
    b.querySelector('i')!.style.background =
      `linear-gradient(115deg,${p.curve},${p.stops[1]},${p.probe})`
  }
  view.paint(colors, dark, illustrated)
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
  invalidate()
}
function style(value: boolean) {
  illustrated = value
  const url = new URL(location.href)
  if (value) url.searchParams.set('shading', 'cartoon')
  else url.searchParams.delete('shading')
  history.replaceState(history.state, '', url)
  paint()
}
for (const b of root.querySelectorAll<HTMLButtonElement>('[data-shading]'))
  b.onclick = () => {
    style(b.dataset.shading === 'cartoon')
    menu(false)
    get('display').focus()
  }
for (const b of root.querySelectorAll<HTMLButtonElement>('[data-palette]'))
  b.onclick = () => {
    palette = b.dataset.palette as PaletteName
    paint()
  }
alignments.forEach((b, i) => (b.onclick = () => seek(model.crossings[i]!.t)))
function speed(value: number) {
  rate = value
  get('speed').textContent = value + '×'
  get('speed').setAttribute('aria-label', 'Playback speed ' + value + ' times')
}
get('speed').onclick = () => speed(rate === 2 ? 0.25 : rate * 2)
get('reverse').onclick = () => {
  backward = !backward
  get('reverse').setAttribute('aria-pressed', String(backward))
  invalidate()
}
get('connect').onclick = () => {
  connect = !connect
  get('connect').setAttribute('aria-pressed', String(connect))
  invalidate()
}
get('display').onclick = () => menu(get('options').hidden)
get('why').onclick = () => {
  play(false)
  dialog.showModal()
}
get('mode').onclick = () => {
  dark = !dark
  paint()
}
get('play').onclick = () => play(!running)
get('reset').onclick = () => {
  seek(initial)
  ball.reset()
  speed(1)
  backward = false
  get('reverse').setAttribute('aria-pressed', 'false')
}
get('show').onclick = get('hide').onclick = toggle
time.oninput = () => seek(period * (time.valueAsNumber / 12000))
window.addEventListener(
  'pointerdown',
  e => {
    if (!(e.target as Element).closest('#options,#display')) menu(false)
  },
  { signal: events.signal },
)
window.addEventListener(
  'keydown',
  e => {
    if (dialog.open || e.metaKey || e.altKey || e.ctrlKey) return
    if (e.key === 'Escape') {
      menu(false)
      if (clean) toggle()
    }
    if (e.repeat) return
    if (e.key === 'h') toggle()
    if (e.key === 'c') style(!illustrated)
    if (e.key === 'r') get('reset').click()
    if (/^[1-6]$/.test(e.key)) seek(model.crossings[Number(e.key) - 1]!.t)
    if (e.key === ' ' && !(e.target as Element).closest('button')) {
      e.preventDefault()
      play(!running)
    }
  },
  { signal: events.signal },
)
ready = true
speed(1)
paint()
play(!matchMedia('(prefers-reduced-motion: reduce)').matches)
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    events.abort()
    cancelAnimationFrame(frame)
    view.dispose()
    root.remove()
  })
