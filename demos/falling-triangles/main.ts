import './style.css'
import { icon, button, rings } from '../_shared/studies/icons.ts'
import { palettes, type PaletteName } from '../_shared/studies/palettes.ts'
import license from '../../kit/math/integrate/dop853-license.txt?raw'
import url from './escape.bin?url'
import { longestSide } from './free-fall.ts'
import { atlas } from './atlas.ts'
import { orbit } from './orbit.ts'
import { orbitClient } from './orbit-client.ts'
import { type Chart, type Pick, toChart } from './map.ts'
import { pending, side } from './survey.ts'
import { stride, warning, type Preview } from './compute.ts'
import type { Theme } from './raster.ts'

document.title = 'Falling triangles · Steve Trettel'
const names = Object.keys(palettes) as PaletteName[]
const root = document.createElement('main')
root.className = 'dark'
root.innerHTML = `
<header>
  <div class="brand">${rings(6, 0)}Steve Trettel</div>
  <div class="tools">
    ${button('reset', 'reset', 'Reset atlas')}
    ${button('mode', 'sun', 'Light mode')}
    <button id="display" aria-expanded="false" aria-controls="options" aria-label="Display">${icon('settings')}<span>Display</span></button>
  </div>
</header>
<section id="left">
  <div id="map">
    <canvas id="atlas" tabindex="0" aria-label="Escape atlas. Click to pin a triangle. Click the ring or press Escape to unpin. Arrow keys move the selection."></canvas>
    <span id="pinHint" hidden>Click the ring to unpin</span>
    <div id="zoom"><button id="minus" aria-label="Zoom out">−</button><span id="level">1×</span><button id="plus" aria-label="Zoom in">+</button></div>
  </div>
  <div id="legend">${[0, 1, 2, 3].map(i => `<span><i class="dot d${i}"></i>${i === 3 ? 'Unresolved' : 'Body ' + (i + 1)}</span>`).join('')}</div>
  <div id="views">
    <div id="chartSwitch"><button id="disk" aria-pressed="true">Shape disk</button><button id="triangle" aria-pressed="false">Anosova</button></div>
    <button id="refine">Refine here</button>
    <span id="progress" hidden></span>
  </div>
</section>
<section id="description">
  <h1>Falling <em>triangles</em></h1>
  <p>Release three equal masses from rest. Which one escapes?</p>
  <button id="why">${icon('info')}The mathematics</button>
</section>
<section id="right">
  <div id="picture">
    <canvas id="paths" aria-hidden="true"></canvas>
    <canvas id="art" aria-label="The selected triangle and its trajectories"></canvas>
  </div>
  <div id="readout">
    <div id="summary"><i id="body" class="dot"></i><strong id="outcome">Loading the atlas…</strong>
      <button id="first" title="Fit just the first fall" aria-pressed="false">First fall</button>
      <button id="pin" title="Click a shape to pin its preview">Pin</button></div>
    <div id="data"><span id="coords"></span><span id="duration"></span></div>
    <div class="controls">
      ${button('play', 'play', 'Play')}
      ${button('rewind', 'reset', 'Return to release')}
      <label><span><span id="kind">Orbit preview</span> <output for="time">t = 0</output></span>
        <input type="range" min="0" max="10000" value="0" id="time" aria-label="Physical time">
      </label>
      <button id="speed" title="Playback speed">1×</button>
    </div>
    <div id="note"></div>
  </div>
</section>
<aside id="options" hidden>
  <div>Shading</div>
  <section aria-label="Shading" class="shading">
    <button data-shading="realistic">Realistic</button>
    <button data-shading="cartoon">Cartoon</button>
  </section>
  <div>Palette</div>
  ${names.map(name => `<button data-palette="${name}"><i></i>${name}</button>`).join('')}
  <p>Point to preview, click to pin. Click the ring or press Esc to unpin. Scroll to zoom and drag to pan. Arrow keys move the selected shape.</p>
</aside>
<dialog>
  <form method="dialog">${button('close', 'close', 'Close')}</form>
  <h2>One point, one triangle</h2>
  <p>Each triangle starts at rest with three unit masses and total energy −1. Hue shows which body escaped in the numerical survey. Earlier departures have stronger color. Gray means unresolved, which can include long encounters or a loss of numerical agreement.</p>
  <p>The shape disk is a Lambert equal-area view of one hemisphere of the shape sphere. Its center is equilateral. Collinear triangles lie on its rim. The ring marks a sampled starting shape.</p>
  <p>In the Anosova domain, fix bodies 1 and 2 at (−½, 0) and (½, 0). The point you choose is body 3. E is the Euler shape, L the equilateral shape and B a binary collision. Folding the disk into this region may relabel the bodies and reflect the triangle.</p>
  <p>The map uses 136,991 starts from the <em>choreographies</em> survey. We repeat one sector by symmetry, permuting colors with the labels. The survey reports the last sampled time the escaping mass was within two initial longest sides of the pair’s center of mass. It used several numerical precisions and may resolve an escape even when the live calculation loses agreement earlier.</p>
  <p>Hover for a short preview. Pin to keep integrating until both runs detect the same escape or their positions disagree. The dotted triangle marks the release. First fall frames just the first two dynamical times.</p>
  <p>Two adaptive DOP853 runs use tolerances 10⁻¹² and 10⁻¹³. Every 0.1 time units we compare the six position coordinates. We divide the largest absolute difference by the longest side, capped at its initial length. The largest ratio seen so far controls the color of all three bodies.</p>
  <p>The bodies turn gray as this ratio rises from 10⁻⁸ to 10⁻³. Above 10⁻³ playback ends at the last agreed sample and the bodies fade out. Agreement is a numerical check, not a guarantee of accuracy. An escape or a storage limit leaves the bodies visible.</p>
  <p><b>Refine here</b> runs a new 33 × 33 survey in disk coordinates, eight times finer than the archive spacing. The two runs must agree on an outgoing body with positive outer energy, well separated from a bound pair, by t = 80. This short numerical test leaves more starts unresolved. Return to the atlas to see the original data.</p>
  <details><summary>DOP853 solver license</summary><pre></pre></details>
</dialog>`
document.body.append(root)
const get = <E extends HTMLElement = HTMLElement>(id: string) => root.querySelector<E>('#' + id)!
const slider = get<HTMLInputElement>('time')
const dialog = root.querySelector('dialog')!
dialog.querySelector('pre')!.textContent = license
const events = new AbortController()
const previews = orbitClient(
  () => new Worker(new URL('./orbit.worker.ts', import.meta.url), { type: 'module' }),
  receivePreview,
  () => {
    get('picture').classList.remove('loading')
    if (!preview) {
      scene.set(new Float64Array())
      limit = 0
      play(false)
    }
    get('note').textContent = preview
      ? 'Extension failed. Showing the last agreed interval.'
      : 'Could not calculate a preview. Select a triangle to retry.'
  },
)
let dark = true,
  illustrated = false,
  palette: PaletteName = 'Lagoon',
  chart: Chart = 'disk'
let time = 0,
  limit = 0,
  rate = 1,
  frame = 0,
  last = 0,
  running = false
let first = false,
  preview: Preview | undefined
let sequence = 0,
  latest: Pick,
  local = false,
  autoPlay = false
const [scene, bin] = await Promise.all([
  orbit(get('art'), get('paths'), invalidate),
  fetch(url).then(r => {
    if (!r.ok) throw new Error('Survey unavailable')
    return r.arrayBuffer()
  }),
]).catch(error => {
  get('outcome').textContent = 'The atlas could not load.'
  throw error
})
const map = atlas(
  get('atlas'),
  bin,
  choose,
  (zoom, count) => {
    local = count !== null
    get('zoom').hidden = get('chartSwitch').hidden = local
    get('progress').hidden = !local
    get('refine').textContent = local ? 'Back to atlas' : 'Refine here'
    get('level').textContent = Number(zoom.toFixed(1)) + '×'
    get<HTMLButtonElement>('minus').disabled = zoom <= 1
    get<HTMLButtonElement>('plus').disabled = zoom >= 32
    if (count !== null)
      get('progress').textContent = 'Local survey · ' + count + ' / ' + side * side
  },
  pinLabel,
)
function invalidate() {
  if (!frame) frame = requestAnimationFrame(render)
}
function render(now: number) {
  frame = 0
  if (running) {
    time = Math.min(
      limit,
      time + ((Math.max(0, Math.min(80, now - last)) / 1000) * rate * limit) / 14,
    )
    last = now
    if (time >= limit) play(false)
    else invalidate()
  }
  const fade = preview ? warning(preview.differences, time) : 0
  const lost = preview?.reason === 'diverged' && time >= limit && limit === preview.rows.at(-stride)
  scene.draw(time, fade, lost)
  const u = limit ? time / limit : 0
  slider.value = String(u * 10000)
  slider.style.setProperty('--progress', u * 100 + '%')
  slider.setAttribute('aria-valuetext', time.toFixed(3))
  root.querySelector('output')!.textContent = 't = ' + time.toFixed(2)
}
function describe(id: string, glyph: Parameters<typeof icon>[0], title: string) {
  const b = get(id)
  b.innerHTML = icon(glyph)
  b.setAttribute('aria-label', title)
  b.title = title
}
function play(enabled: boolean) {
  if (enabled && time >= limit && limit > 0) time = 0
  running = enabled && limit > 0
  last = performance.now()
  describe('play', running ? 'pause' : 'play', running ? 'Pause' : 'Play')
  invalidate()
}
function pinLabel(locked: boolean) {
  get('pin').textContent = locked ? 'Unpin' : 'Pin'
  get('pin').title = locked ? 'Resume hover previews (Esc)' : 'Pin the current triangle'
  get('pinHint').hidden = !locked
  get('kind').textContent = locked ? 'Pinned orbit' : 'Orbit preview'
  autoPlay = locked && !running && time === 0
  // A click can change the selection and pin it in the same event.
  queueMicrotask(() => {
    if (!preview) return
    if (map.locked && preview.reason === 'limit') extend()
    else {
      describeOrbit()
      if (autoPlay) startPlayback()
    }
  })
}
function startPlayback() {
  const start = autoPlay && !matchMedia('(prefers-reduced-motion: reduce)').matches
  autoPlay = false
  if (start) play(true)
}
function extend() {
  get('note').textContent =
    'Checking agreement beyond t = ' + (preview!.rows.at(-stride) ?? 0).toFixed(1) + '…'
  previews.extend()
}
function choose(p: Pick, live: boolean) {
  time = 0
  latest = p
  get('body').className = 'dot d' + Math.min(3, p.body)
  get('outcome').textContent =
    p.body === pending
      ? 'Computing…'
      : p.body === 3
        ? 'Unresolved'
        : 'Body ' + (p.body + 1) + (live ? ' · likely escape' : ' escapes')
  const [x, y] = toChart(p, live ? 'disk' : chart)
  get('coords').textContent =
    (live || chart === 'disk' ? 'u, v' : 'x, y') + ' = (' + x.toFixed(5) + ', ' + y.toFixed(5) + ')'
  get('duration').textContent =
    p.time === null
      ? live
        ? 'Local estimate'
        : 'Survey'
      : 'Survey departure ≈ ' + Number(p.time.toPrecision(4))
  get('note').textContent = 'Computing orbit…'
  get('picture').classList.add('loading')
  preview = undefined
  sequence++
  autoPlay = sequence === 1 || map.locked
  play(false)
  previews.start(p)
}
function receivePreview(r: Preview) {
  get('picture').classList.remove('loading')
  const initial = !preview
  preview = r
  // Keep the current frame fixed while the worker looks farther ahead.
  if (initial || !map.locked || r.reason !== 'limit') fit()
  if (map.locked && r.reason === 'limit') extend()
  else startPlayback()
}
function fit() {
  if (!preview) return
  const r = preview
  let rows = r.rows
  if (first && rows.length) {
    const until = 2 * Math.sqrt(longestSide(rows.subarray(1)) ** 3 / 3)
    let i = stride
    while (i < rows.length && rows[i]! <= until) i += stride
    rows = rows.subarray(0, i)
  }
  scene.set(rows)
  limit = rows.at(-stride) ?? 0
  time = Math.min(time, limit)
  describeOrbit()
  invalidate()
}
function describeOrbit() {
  if (!preview) return
  const r = preview,
    end = limit.toFixed(1)
  get('note').textContent =
    first && limit < (r.rows.at(-stride) ?? 0)
      ? 'First fall · to t = ' + limit.toFixed(2)
      : r.reason === 'escape'
        ? latest.body < 3 && latest.body !== r.body
          ? 'Preview disagrees with survey'
          : 'Body ' + (r.body + 1) + ' outgoing at t = ' + end
        : r.reason === 'diverged'
          ? 'Runs diverge · last agreement at t = ' + end
          : r.reason === 'limit'
            ? 'Agreed through t = ' + end + ' · Pin to continue'
            : r.reason === 'storage'
              ? 'Storage limit · agreed through t = ' + end
              : 'Solver stopped at t = ' + end
}
get('first').onclick = () => {
  autoPlay = false
  time = 0
  first = !first
  get('first').setAttribute('aria-pressed', String(first))
  fit()
  play(false)
}
function paint() {
  const p = palettes[palette][dark ? 'dark' : 'light']
  const theme: Theme = { dark, colors: [p.curve, p.stops[1], p.probe] }
  root.classList.toggle('dark', dark)
  root.style.setProperty('--accent', p.accent)
  theme.colors.forEach((c, i) => root.style.setProperty('--c' + i, c))
  describe('mode', dark ? 'sun' : 'moon', dark ? 'Light mode' : 'Dark mode')
  for (const b of root.querySelectorAll<HTMLButtonElement>('[data-shading]'))
    b.setAttribute(
      'aria-pressed',
      String(b.dataset.shading === (illustrated ? 'cartoon' : 'realistic')),
    )
  for (const b of root.querySelectorAll<HTMLButtonElement>('[data-palette]')) {
    const name = b.dataset.palette as PaletteName
    b.setAttribute('aria-pressed', String(name === palette))
    const c = palettes[name][dark ? 'dark' : 'light']
    b.querySelector('i')!.style.background =
      `linear-gradient(115deg,${c.curve},${c.stops[1]},${c.probe})`
  }
  scene.paint(theme, illustrated)
  map.paint(theme)
}
function menu(open: boolean) {
  get('options').hidden = !open
  get('display').setAttribute('aria-expanded', String(open))
}
function switchTo(c: Chart, reset = false) {
  chart = c
  get('disk').setAttribute('aria-pressed', String(c === 'disk'))
  get('triangle').setAttribute('aria-pressed', String(c === 'triangle'))
  map.switchChart(c, reset)
}
get('disk').onclick = () => switchTo('disk')
get('triangle').onclick = () => switchTo('triangle')
get('refine').onclick = () => map.refine()
get('plus').onclick = () => map.magnify(2)
get('minus').onclick = () => map.magnify(0.5)
get('pin').onclick = () => map.pin(!map.locked)
get('reset').onclick = () => {
  first = false
  get('first').setAttribute('aria-pressed', 'false')
  switchTo('disk', true)
}
get('play').onclick = get('art').onclick = () => {
  autoPlay = false
  play(!running)
}
get('rewind').onclick = () => {
  autoPlay = false
  time = 0
  play(false)
}
get('speed').onclick = () => {
  rate = rate === 2 ? 0.25 : rate * 2
  get('speed').textContent = rate + '×'
}
slider.oninput = () => {
  autoPlay = false
  time = (limit * slider.valueAsNumber) / 10000
  play(false)
}
get('why').onclick = () => {
  autoPlay = false
  play(false)
  dialog.showModal()
}
get('mode').onclick = () => {
  dark = !dark
  paint()
}
get('display').onclick = () => menu(get('options').hidden)
for (const b of root.querySelectorAll<HTMLButtonElement>('[data-shading]'))
  b.onclick = () => {
    illustrated = b.dataset.shading === 'cartoon'
    paint()
    menu(false)
  }
for (const b of root.querySelectorAll<HTMLButtonElement>('[data-palette]'))
  b.onclick = () => {
    palette = b.dataset.palette as PaletteName
    paint()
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
      if (!get('options').hidden) menu(false)
      else if (map.locked) map.pin(false)
      else if (local) map.refine()
    }
    if (e.key === ' ' && !(e.target as Element).closest('button')) {
      e.preventDefault()
      autoPlay = false
      play(!running)
    }
  },
  { signal: events.signal },
)
paint()
switchTo('disk', true)
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    events.abort()
    previews.dispose()
    cancelAnimationFrame(frame)
    map.dispose()
    scene.dispose()
    root.remove()
  })
