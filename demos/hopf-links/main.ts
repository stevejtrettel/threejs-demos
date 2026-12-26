import '../_shared/studies/study.css'
import { icon, icons, button, rings } from '../_shared/studies/icons.ts'
import { palettes, type PaletteName } from '../_shared/studies/palettes.ts'
import { family, limits, presets, tau, type Pattern } from './model.ts'
import { globe } from './globe.ts'
import { scene } from './scene.ts'

document.title = 'Hopf fibers · Steve Trettel'
const root = document.createElement('main')
const names = Object.keys(palettes) as PaletteName[]
const patterns = Object.keys(presets) as Pattern[]
root.className = 'dark'
root.innerHTML = `
<canvas id="art" tabindex="0" aria-label="Linked Hopf circles. Select a strand, drag to orbit or scroll to zoom."></canvas>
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
  <h1>Hopf <em>fibers</em></h1>
  <p>Each marked point on the sphere gives a circle in space. Any two of these circles link once.</p>
  <button id="why">${icon('info')}The mathematics</button>
</section>
<section class="base">
  <canvas id="sphere" tabindex="0" aria-label="Base sphere. Select a dot or drag it to move the family. Use left and right arrows to select, up and down to change latitude."></canvas>
  <div class="caption">
    <div class="index"><i></i><b id="selected"></b></div>
    <div id="angles"></div>
    <span>Drag a point on the sphere</span>
  </div>
</section>
<section class="controls" aria-label="Fiber family">
  <nav aria-label="Arrangement">${patterns.map((name, i) => `<button data-pattern="${name}">${rings([2, 7, 5][i]!, i === 2 ? 3 : 0)}${name}</button>`).join('')}</nav>
  <label><span>Fibers <output for="count"></output></span>
    <input id="count" type="range" min="2" max="${limits.count}" step="1" value="24" aria-label="Number of fibers">
  </label>
  ${button('play', 'play', 'Turn the family')}
</section>
<aside id="options" hidden>
  <div>Shading</div>
  <section aria-label="Shading" class="shading">
    <button data-shading="realistic" aria-keyshortcuts="C">Realistic</button>
    <button data-shading="cartoon" aria-keyshortcuts="C">Cartoon</button>
  </section>
  <label for="grid">Tube grid <output for="grid"></output></label>
  <input type="range" id="grid" min="0" max="100" step="1" value="0" aria-label="Tube grid" aria-keyshortcuts="G">
  <div>Palette</div>
  ${names.map(name => `<button data-palette="${name}"><i></i>${name}</button>`).join('')}
  <label>Mean latitude <output for="lat"></output></label>
  <input type="range" id="lat" min="-${limits.latitudeDegrees}" max="${limits.latitudeDegrees}" step=".1" value="0" aria-label="Mean latitude in degrees">
  <p>Drag to orbit. Scroll or pinch to zoom. Press <b>C</b> for shading or <b>G</b> for the grid.</p>
</aside>
<dialog>
  <form method="dialog">${button('close', 'close', 'Close')}</form>
  <h2>Why do the circles link?</h2>
  <p>Think of the unit three-sphere as pairs of complex numbers with |z₁|² + |z₂|² = 1. Multiply both numbers by the same phase. The pair traces a great circle and the ratio z₁ / z₂ stays fixed.</p>
  <div class="formula">(z₁, z₂) ↦ (eⁱᵗ z₁, eⁱᵗ z₂)</div>
  <p>Each ratio, including infinity, labels one point of the base sphere. The circle over it is called a <em>fiber</em>.</p>
  <p>In <b>Pair</b>, one circle pierces the disk bounded by the other exactly once. Any two distinct base points can move continuously to that pair without meeting. Their fibers stay disjoint, so the linking number cannot change.</p>
  <p>Stereographic projection brings the circles into space. The fiber over the north pole projects to a straight line, so this drawing stays away from that pole. Thickness and overall framing adjust for clarity.</p>
</dialog>
<div role="status">Preparing the fibers…</div>
${button('show', 'restore', 'Show controls')}
`
document.body.append(root)
const get = <E extends HTMLElement = HTMLElement>(id: string) => root.querySelector<E>('#' + id)!
const control = get<HTMLInputElement>('count'),
  lat = get<HTMLInputElement>('lat')
const grid = get<HTMLInputElement>('grid')
let lastGrid = 32
const status = root.querySelector<HTMLElement>('[role=status]')!
const dialog = root.querySelector('dialog')!
const events = new AbortController()
const rad = Math.PI / 180
let dark = true,
  clean = false,
  palette: PaletteName = 'Lagoon'
let illustrated = new URL(location.href).searchParams.get('shading') === 'cartoon'
let pattern: Pattern = 'Wave',
  count = presets.Wave.count,
  latitude = 0
let angle = -1.2,
  active = 0,
  points = family(count, latitude, presets[pattern].ripple)
let colors: string[] = []
let running = false,
  last = 0,
  frame = 0
const drawGlobe = globe(
  get('sphere'),
  choose,
  (lon, baseLat) => {
    const p = points[active]!
    angle = lon - p.lon
    changeLatitude(latitude + baseLat - p.lat)
  },
  (x, y) => {
    if (x) choose((active + x + count) % count)
    if (y) changeLatitude(latitude + y * rad)
  },
)
const view = await scene(get('art'), choose, invalidate).catch(error => {
  status.textContent = 'The drawing could not load. Reload to try again.'
  throw error
})

function invalidate() {
  if (!frame) frame = requestAnimationFrame(render)
}
function render(time: number) {
  frame = 0
  if (running) {
    angle = (angle + 0.00026 * Math.max(0, Math.min(time - last, 70))) % tau
    last = time
    invalidate()
  }
  view.draw(angle, clean)
  if (!clean) {
    drawGlobe(points, angle, active, colors, dark)
    const p = points[active]!
    const lon = (((angle + p.lon) % tau) + tau) % tau
    const degrees = (a: number) => Math.round(a / rad) + '°'
    get('angles').textContent =
      degrees(p.lat) + ' lat  ·  ' + degrees(lon > Math.PI ? lon - tau : lon) + ' lon'
  }
  status.hidden = true
}
function paint() {
  const colorset = palettes[palette][dark ? 'dark' : 'light']
  colors = view.paint(colorset, dark, count, active, illustrated)
  get('selected').textContent = 'Fiber ' + String(active + 1).padStart(2, '0')
  root.style.setProperty('--curve', colorset.curve)
  root.style.setProperty('--accent', colorset.accent)
  invalidate()
}
function shape() {
  points = family(count, latitude, presets[pattern].ripple)
  view.shape(points)
  control.value = String(count)
  lat.value = String(latitude / rad)
  for (const input of [control, lat]) {
    const v = input.valueAsNumber
    input.style.setProperty(
      '--progress',
      (100 * (v - Number(input.min))) / (Number(input.max) - Number(input.min)) + '%',
    )
    root.querySelector('output[for="' + input.id + '"]')!.textContent =
      input === control ? String(v) : Math.round(v) + '°'
  }
  for (const b of root.querySelectorAll('nav button'))
    b.setAttribute('aria-pressed', String(b.getAttribute('data-pattern') === pattern))
  paint()
}
function play(enabled: boolean) {
  running = enabled
  last = performance.now()
  describe('play', running ? 'pause' : 'play', running ? 'Pause' : 'Turn the family')
  invalidate()
}
function choose(index: number) {
  play(false)
  active = index
  paint()
}
function changeLatitude(value: number) {
  const max = limits.latitudeDegrees * rad
  const next = Math.max(-max, Math.min(max, value))
  if (latitude !== next) {
    latitude = next
    shape()
  } else invalidate()
}
function setPattern(name: Pattern) {
  play(false)
  active = 0
  angle = name === 'Pair' ? -1.95 : -1.2
  pattern = name
  count = presets[name].count
  latitude = 0
  shape()
}
function describe(id: string, glyph: keyof typeof icons, label: string) {
  const b = get(id)
  b.title = label
  b.setAttribute('aria-label', label)
  b.innerHTML = icon(glyph)
}
function appearance() {
  root.classList.toggle('dark', dark)
  root.classList.toggle('cartoon', illustrated)
  for (const b of root.querySelectorAll<HTMLButtonElement>('[data-shading]')) {
    b.setAttribute(
      'aria-pressed',
      String(b.dataset.shading === (illustrated ? 'cartoon' : 'realistic')),
    )
  }
  describe('mode', dark ? 'sun' : 'moon', dark ? 'Light mode' : 'Dark mode')
  for (const b of root.querySelectorAll<HTMLButtonElement>('[data-palette]')) {
    const name = b.dataset.palette as PaletteName
    b.setAttribute('aria-pressed', String(name === palette))
    b.querySelector('i')!.style.background =
      `linear-gradient(115deg,${palettes[name][dark ? 'dark' : 'light'].stops.join(',')})`
  }
  paint()
}
function setCartoon(value: boolean) {
  illustrated = value
  const url = new URL(location.href)
  if (value) url.searchParams.set('shading', 'cartoon')
  else url.searchParams.delete('shading')
  history.replaceState(history.state, '', url)
  appearance()
}
function setGrid(value: number) {
  grid.value = String(value)
  const percent = grid.valueAsNumber
  if (percent) lastGrid = percent
  grid.style.setProperty('--progress', percent + '%')
  root.querySelector('output[for="grid"]')!.textContent = percent ? percent + '%' : 'Off'
  view.setGrid(percent / 100)
  invalidate()
}
function saveGrid() {
  const url = new URL(location.href)
  if (grid.valueAsNumber) url.searchParams.set('grid', grid.value)
  else url.searchParams.delete('grid')
  history.replaceState(history.state, '', url)
}
function menu(open: boolean) {
  get('display').setAttribute('aria-expanded', String(open))
  get('options').hidden = !open
}
function toggle() {
  clean = !clean
  menu(false)
  root.classList.toggle('clean', clean)
  get(clean ? 'show' : 'hide').focus()
  invalidate()
}
for (const b of root.querySelectorAll<HTMLButtonElement>('[data-pattern]'))
  b.onclick = () => setPattern(b.dataset.pattern as Pattern)
for (const b of root.querySelectorAll<HTMLButtonElement>('[data-shading]'))
  b.onclick = () => {
    setCartoon(b.dataset.shading === 'cartoon')
    menu(false)
    get('display').focus()
  }
for (const b of root.querySelectorAll<HTMLButtonElement>('[data-palette]'))
  b.onclick = () => {
    palette = b.dataset.palette as PaletteName
    appearance()
  }
control.oninput = () => {
  count = control.valueAsNumber
  if (count === 2) pattern = 'Pair'
  else if (pattern === 'Pair') pattern = 'Ring'
  active = Math.min(active, count - 1)
  shape()
}
lat.oninput = () => changeLatitude(lat.valueAsNumber * rad)
grid.oninput = () => setGrid(grid.valueAsNumber)
grid.onchange = saveGrid
get('mode').onclick = () => {
  dark = !dark
  appearance()
}
get('play').onclick = () => play(!running)
get('why').onclick = () => {
  play(false)
  dialog.showModal()
}
get('display').onclick = () => menu(get('options').hidden)
get('reset').onclick = () => {
  view.reset()
  setPattern('Wave')
}
get('show').onclick = get('hide').onclick = toggle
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
    if (dialog.open || e.altKey || e.metaKey || e.ctrlKey) return
    if (e.key === 'h') toggle()
    if (e.key.toLowerCase() === 'c' && !e.repeat) setCartoon(!illustrated)
    if (e.key.toLowerCase() === 'g' && !e.repeat) {
      setGrid(grid.valueAsNumber ? 0 : lastGrid)
      saveGrid()
    }
    if (e.key === 'r') get('reset').click()
    if (e.key === 'Escape') {
      menu(false)
      if (clean) toggle()
    }
    if (e.key === ' ' && !(e.target as Element).closest('button')) {
      e.preventDefault()
      play(!running)
    }
  },
  { signal: events.signal },
)
setGrid(Number(new URL(location.href).searchParams.get('grid')) || 0)
shape()
appearance()
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    events.abort()
    cancelAnimationFrame(frame)
    view.dispose()
    root.remove()
  })
