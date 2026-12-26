import '../_shared/studies/study.css'
import './style.css'
import { icon, button, rings } from '../_shared/studies/icons.ts'
import { palettes, type PaletteName } from '../_shared/studies/palettes.ts'
import license from '../../kit/math/integrate/dop853-license.txt?raw'
import { fall, end, problem } from './model.ts'
import { scene, type Colors } from './scene.ts'
import { lens } from './lens.ts'

document.title = 'Free fall · Steve Trettel'
const model = fall()
const state = new Float64Array(12)
const names = Object.keys(palettes) as PaletteName[]
const root = document.createElement('main')
root.className = 'dark'
root.innerHTML = `
<canvas id="marks" aria-hidden="true"></canvas>
<canvas id="art" aria-label="The Pythagorean three-body problem. Click to play, drag horizontally to scrub."></canvas>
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
  <h1>Free <em>fall</em></h1>
  <p>Three masses released from rest at the corners of a 3–4–5 triangle.</p>
  <div class="legend">${problem.masses.map((m, i) => `<span><i style="background:var(--body${i})"></i>${m}</span>`).join('')}</div>
  <button id="why">${icon('info')}The mathematics</button>
</section>
<section class="base">
  <canvas id="lens" aria-label="Magnified view of the closest pair in their moving frame"></canvas>
  <div class="caption">
    <div class="index"><b>Closest pair</b></div>
    <div id="which"></div>
    <span id="distance"></span>
  </div>
</section>
<section class="controls" aria-label="Playback">
  <div class="transport">
    ${button('play', 'play', 'Release')}
    <button id="reverse" aria-label="Reverse playback" title="Reverse playback" aria-pressed="false">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h11a5 5 0 1 1 0 10h-3M9 3 5 7l4 4"/></svg>
    </button>
    <label><span><b id="chart"></b><output for="time"></output></span>
      <div id="bands" aria-hidden="true"></div>
      <input type="range" min="0" max="1000000" id="time" aria-label="Physical time">
    </label>
    <button id="speed" title="Playback speed">1×</button>
  </div>
  <nav aria-label="Close encounters">
    <span>Close passes</span>
    ${model.passes
      .map(
        (
          { d, pair: [a, b] },
          i,
        ) => `<button data-index="${i}" aria-label="Pass ${i + 1}, masses ${a + 3} and ${b + 3}" title="Pass ${i + 1} · distance ${d.toPrecision(4)}">
      <i style="background:linear-gradient(110deg,var(--body${a}) 50%,var(--body${b}) 50%)"></i>${i + 1}</button>`,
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
  <button class="switch" id="slow" aria-pressed="true">Slow close passes <span></span></button>
  <button class="switch" id="paths" aria-pressed="false">Full paths <span></span></button>
  <p>Drag across the scene to scrub. Press <b>1–9</b> for close passes or <b>Space</b> to play and pause.</p>
</aside>
<dialog>
  <form method="dialog">${button('close', 'close', 'Close')}</form>
  <h2>Burrau’s three-body problem</h2>
  <p>Place masses 3, 4 and 5 opposite the sides of lengths 3, 4 and 5. Release them from rest under Newtonian gravity. The masses are points. The spheres shrink on approach. A split ring shows the pair’s direction when the centers are too close to distinguish.</p>
  <p>The lens follows the closest pair, centered on their common center of mass. Its zoom changes so the two centers are always the same distance apart on screen. Thick lines trace their past, thin lines their future.</p>
  <p>Each numbered pass marks a local minimum in separation below 0.3. Try <strong>7</strong>. The distance between masses 4 and 5 falls below one seven-thousandth of the shortest initial side.</p>
  <p>The colored bands below the time readout show where the integrator used Levi-Civita coordinates. The ring on the scene shows bearing. We switch into the pair’s chart when its separation falls below 10% of the nearer distance to the third body and leave above 20%, checked after each accepted step.</p>
  <p>In a close pair we write its relative position as <i>z</i>² and use a clock with <i>dt/ds</i> = |<i>z</i>|². This keeps the equations smooth while the bodies turn. Playback slows independently. Turn off slow motion in Display to see uniform physical time.</p>
  <p id="details">First 20 units of time · ${model.motion.steps} DOP853 steps · ${model.switches} coordinate changes</p>
  <details><summary>DOP853 solver license</summary><pre></pre></details>
</dialog>
<div role="status">Preparing the fall…</div>
${button('show', 'restore', 'Show controls')}`
document.body.append(root)
const get = <E extends HTMLElement = HTMLElement>(id: string) => root.querySelector<E>('#' + id)!
const time = get<HTMLInputElement>('time')
const status = root.querySelector<HTMLElement>('[role=status]')!
const dialog = root.querySelector('dialog')!
dialog.querySelector('pre')!.textContent = license
const events = new AbortController()
const passes = [...root.querySelectorAll<HTMLButtonElement>('[data-index]')]
let t = 0,
  running = false,
  backward = false,
  clean = false,
  slow = true,
  full = false
let ready = false,
  rate = 1,
  last = 0,
  frame = 0
let dark = true,
  palette: PaletteName = 'Ember'
let illustrated = new URL(location.href).searchParams.get('shading') === 'cartoon'
let colors: Colors
const art = get<HTMLCanvasElement>('art')
const magnify = lens(get('lens'), model)
const view = await scene(art, get('marks'), model, invalidate).catch(error => {
  status.textContent = 'The illustration could not load.'
  throw error
})

const fraction = (value: number) =>
  slow ? model.clock.at(value) / model.clock.duration : value / end
const fromFraction = (u: number) =>
  slow ? model.clock.physical(u * model.clock.duration) : u * end
function showBands() {
  get('bands').replaceChildren(
    ...model.legs
      .filter(l => l.pair)
      .map(l => {
        const band = document.createElement('i')
        band.style.left = 100 * fraction(l.from) + '%'
        band.style.width = 100 * (fraction(l.to) - fraction(l.from)) + '%'
        return band
      }),
  )
}
showBands()
function invalidate() {
  if (ready && !frame) frame = requestAnimationFrame(render)
}
function render(now: number) {
  frame = 0
  if (running) {
    const dt = (Math.min(80, Math.max(0, now - last)) / 1000) * rate * (backward ? -1 : 1)
    last = now
    t = slow ? model.clock.physical(model.clock.at(t) + dt) : Math.max(0, Math.min(end, t + dt))
    if (t === end || t === 0) play(false)
    else invalidate()
  }
  model.motion.evaluateInto(state, t)
  view.draw(state, t, full)
  if (!clean) {
    const {
      d,
      pair: [i, j],
    } = magnify(state, t, colors, dark, illustrated)
    const pairLabel = 'Masses ' + (i + 3) + ' and ' + (j + 3)
    if (get('which').textContent !== pairLabel) get('which').textContent = pairLabel
    get('distance').textContent = 'd = ' + d.toPrecision(5)
    const pair = model.chartAt(t)
    const chart = get('chart')
    const title = pair ? 'Levi-Civita · ' + (pair[0] + 3) + '–' + (pair[1] + 3) : 'Cartesian'
    if (chart.textContent !== title) {
      chart.textContent = title
      chart.classList.toggle('active', !!pair)
    }
    const u = fraction(t)
    time.value = String(u * 1e6)
    time.style.setProperty('--progress', u * 100 + '%')
    time.setAttribute('aria-valuetext', t.toFixed(7))
    root.querySelector('output')!.textContent = 't = ' + t.toFixed(d < 0.03 ? 7 : 4)
    for (const [i, b] of passes.entries()) {
      const pressed = String(
        Math.abs(model.clock.at(t) - model.clock.at(model.passes[i]!.t)) < 0.15,
      )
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
  if (enabled && ((!backward && t === end) || (backward && t === 0))) t = backward ? end : 0
  running = enabled
  last = performance.now()
  describe('play', running ? 'pause' : 'play', running ? 'Pause' : t === 0 ? 'Release' : 'Play')
  invalidate()
}
function seek(value: number) {
  t = Math.max(0, Math.min(end, value))
  play(false)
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
passes.forEach((b, i) => (b.onclick = () => seek(model.passes[i]!.t)))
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
get('slow').onclick = () => {
  slow = !slow
  showBands()
  get('slow').setAttribute('aria-pressed', String(slow))
  invalidate()
}
get('paths').onclick = () => {
  full = !full
  get('paths').setAttribute('aria-pressed', String(full))
  invalidate()
}

let drag: { x: number; u: number; moved: boolean } | undefined
art.onpointerdown = e => {
  art.setPointerCapture(e.pointerId)
  drag = { x: e.clientX, u: fraction(t), moved: false }
}
art.onpointermove = e => {
  if (!drag || !art.hasPointerCapture(e.pointerId)) return
  const dx = e.clientX - drag.x
  if (!drag.moved && Math.abs(dx) < 3) return
  drag.moved = true
  seek(fromFraction(Math.min(1, Math.max(0, drag.u + dx / art.clientWidth))))
}
art.onpointerup = () => {
  if (drag && !drag.moved) play(!running)
}
art.onlostpointercapture = () => {
  drag = undefined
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
  seek(0)
  speed(1)
  backward = false
  get('reverse').setAttribute('aria-pressed', 'false')
}
get('show').onclick = get('hide').onclick = toggle
time.oninput = () => seek(fromFraction(time.valueAsNumber / 1e6))
time.onkeydown = e => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
  e.preventDefault()
  const delta = (e.shiftKey ? 0.25 : 1 / 60) * (e.key === 'ArrowLeft' ? -1 : 1)
  seek(slow ? model.clock.physical(model.clock.at(t) + delta) : t + delta)
}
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
    if (/^[1-9]$/.test(e.key)) seek(model.passes[Number(e.key) - 1]!.t)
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
play(false)
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    events.abort()
    cancelAnimationFrame(frame)
    view.dispose()
    root.remove()
  })
