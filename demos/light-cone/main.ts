import '../_shared/studies/study.css'
import './style.css'
import { icon, icons, button, rings } from '../_shared/studies/icons.ts'
import { palettes, type PaletteName } from '../_shared/studies/palettes.ts'
import { systems, steps, type System, type MeshData } from './model.ts'
import { scene } from './scene.ts'
import { plan } from './plan.ts'
import license from '../../kit/math/integrate/dop853-license.txt?raw'

document.title = 'Light cones · Steve Trettel'
const root = document.createElement('main')
const names = Object.keys(palettes) as PaletteName[]
const patterns = Object.keys(systems) as System[]
root.className = 'dark'
root.innerHTML = `
<canvas id="art" tabindex="0" aria-label="A flash of light in spacetime. Drag to orbit or scroll to zoom."></canvas>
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
  <h1>Light <em>cones</em></h1>
  <p id="text"></p>
  <button id="why">${icon('info')}The mathematics</button>
</section>
<section class="base">
  <canvas id="plan" aria-label="Top view of the wavefront and selected light rays"></canvas>
  <div class="caption">
    <div class="index"><i></i><b>Wavefront</b></div>
    <span>Viewed from above</span>
  </div>
</section>
<section class="controls" aria-label="Light cone">
  <nav aria-label="Spacetime">${patterns
    .map(
      (name, i) => `<button data-pattern="${name}">
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="13" opacity=".55"/>
      ${i === 0 ? '<path d="M8 16h16m-8-8v16" opacity=".6"/>' : i === 1 ? '<circle cx="16" cy="16" r="5" fill="currentColor"/>' : '<circle cx="10" cy="16" r="3.5" fill="currentColor"/><circle cx="22" cy="16" r="3.5" fill="currentColor"/>'}
    </svg>${name}</button>`,
    )
    .join('')}</nav>
  <label><span>Time <output for="time"></output></span>
    <input id="time" type="range" min="0" max="${steps}" step="1" value="${steps}" aria-label="Coordinate time">
  </label>
  ${button('play', 'play', 'Play')}
</section>
<aside id="options" hidden>
  <div>Shading</div>
  <section aria-label="Shading" class="shading">
    <button data-shading="realistic" aria-keyshortcuts="C">Realistic</button>
    <button data-shading="cartoon" aria-keyshortcuts="C">Cartoon</button>
  </section>
  <label for="grid">Surface grid <output for="grid"></output></label>
  <input type="range" id="grid" min="0" max="100" step="1" value="0" aria-label="Surface grid" aria-keyshortcuts="G">
  <div>Palette</div>
  ${names.map(name => `<button data-palette="${name}"><i></i>${name}</button>`).join('')}

  <section id="stats"></section>
  <p>Drag to orbit. Scroll or pinch to zoom. Press <b>C</b> for shading or <b>G</b> for the grid.</p>
</aside>
<dialog>
  <form method="dialog">${button('close', 'close', 'Close')}</form>
  <h2>One flash of light</h2>
  <p>Light leaves a point in every direction at <em>t</em> = 0. Stack its successive wavefronts with coordinate time pointing upward. In flat space they are expanding circles. Near a black hole the front bends, wraps around the hole and can cross itself.</p>
  <p>This is a plane of symmetry of the Majumdar–Papapetrou spacetime. Each black hole has mass and charge 1. The dark posts mark the fixed positions of the holes through time. Their thickness is exaggerated.</p>
  <div class="formula">ds² = −dt² / U² + U² (dx² + dy²)</div>
  <p>Here U = 1 + Σ mᵢ / rᵢ, where rᵢ is coordinate distance to hole i. Light travels at coordinate speed 1 / U². The surface color follows log(U / U₀), the log frequency ratio measured by static observers relative to the emitter.</p>
  <p>Grid lines follow launch direction and coordinate time. The mesh adds rays where neighbors separate or enter different posts. A gap can reach the angular limit where just one ray enters a post. The boundary of a post is a drawing convention. The top view uses the very same points as the colored rim.</p>
  <p id="detail"></p>
  <details><summary>DOP853 solver license</summary><pre></pre></details>
</dialog>
<div role="status">Tracing light…</div>
${button('show', 'restore', 'Show controls')}
`
document.body.append(root)
const get = <E extends HTMLElement = HTMLElement>(id: string) => root.querySelector<E>('#' + id)!
const grid = get<HTMLInputElement>('grid'),
  time = get<HTMLInputElement>('time')
const status = root.querySelector<HTMLElement>('[role=status]')!
const dialog = root.querySelector('dialog')!
dialog.querySelector('pre')!.textContent = license
const events = new AbortController()
const drawPlan = plan(get('plan'))
let dark = true,
  clean = false,
  palette: PaletteName = 'Lagoon',
  lastGrid = 36
let illustrated = new URL(location.href).searchParams.get('shading') === 'cartoon'
let running = false,
  frame = 0,
  start = 0,
  system: System = 'Binary'
let data: MeshData | undefined, worker: Worker | undefined
const view = await scene(get('art'), invalidate).catch(error => {
  status.textContent = 'Could not initialize the renderer.'
  throw error
})

function invalidate() {
  if (!frame) frame = requestAnimationFrame(render)
}
function render(now: number) {
  frame = 0
  if (!data || data.system !== system) return
  if (running) {
    time.value = String(Math.round((steps * (now - start)) / 7800))
    if (time.valueAsNumber === steps) play(false)
    else invalidate()
  }
  const row = time.valueAsNumber
  const value = ((row / steps) * systems[system].time).toFixed(2)
  time.style.setProperty('--progress', (100 * row) / steps + '%')
  time.setAttribute('aria-valuetext', value)
  root.querySelector('output[for="time"]')!.textContent = 't = ' + value
  view.draw(row, clean)
  if (!clean) drawPlan(data, row, palettes[palette][dark ? 'dark' : 'light'], dark)
  status.hidden = true
}
function play(value: boolean) {
  running = value && data?.system === system
  if (running) {
    if (time.valueAsNumber === steps) time.value = '0'
    start = performance.now() - (7800 * time.valueAsNumber) / steps
  }
  describe('play', running ? 'pause' : 'play', running ? 'Pause' : 'Play')
  invalidate()
}
function paint() {
  const p = palettes[palette][dark ? 'dark' : 'light']
  root.style.setProperty('--curve', p.curve)
  root.style.setProperty('--accent', p.accent)
  view.paint(p, dark, illustrated, grid.valueAsNumber / 100)
}
function diagnostics(data: MeshData) {
  const { rays, minAngle, maxAngle, worstGap, limited, pending, density } = data
  const peak = Math.max(...density)
  const bars = Array.from(density, (count, i) => {
    const h = (32 * count) / peak
    return `<rect x="${2.5 * i}" y="${32 - h}" width="2" height="${h}"><title>${count} rays from ${i * 4.5}° to ${(i + 1) * 4.5}°</title></rect>`
  })
  get('stats').innerHTML =
    `<strong>${rays.toLocaleString()} rays</strong> · ${steps + 1} time slices<br>Angular spacing varies by ${Math.round(maxAngle / minAngle).toLocaleString()}×<br>${limited} at width limit · ${pending} over budget
    <svg viewBox="0 0 200 32" role="img" aria-label="Launch density. Peak of ${peak} rays per 4.5 degrees.">${bars.join('')}</svg>Rays per 4.5° sector · 0° to 360°`
  get('detail').textContent =
    `This view uses ${rays} rays. The largest sampled separation at equal time or equal affine parameter is ${worstGap.toFixed(4)} (target 0.15). ${limited} gaps reached the angular floor and ${pending} exhausted the budget. Plotted height is ${systems[system].height}/${systems[system].time} times t.`
}
function setPattern(next: System) {
  play(false)
  system = next
  time.value = String(steps)
  get('text').textContent =
    system === 'Flat'
      ? 'A flash of light expands in circles. Stack the circles in time to see the cone.'
      : 'A flash of light bends around ' +
        (system === 'Single' ? 'one charged black hole.' : 'two charged black holes.') +
        ' Time runs upward.'
  for (const b of root.querySelectorAll('nav button'))
    b.setAttribute('aria-pressed', String(b.getAttribute('data-pattern') === next))
  worker?.terminate()
  worker = undefined
  if (data?.system === next) {
    diagnostics(data)
    invalidate()
    return
  }
  status.hidden = false
  status.textContent = 'Tracing light…'
  get('stats').textContent = 'Refining the angular mesh…'
  get('detail').textContent = ''
  worker = new Worker(new URL('./cone.worker.ts', import.meta.url), { type: 'module' })
  worker.onerror = () => {
    status.textContent = 'Could not trace this cone.'
  }
  worker.onmessage = (e: MessageEvent<MeshData>) => {
    if (e.data.system !== system) return
    data = e.data
    worker?.terminate()
    worker = undefined
    view.install(data)
    diagnostics(data)
    invalidate()
  }
  worker.postMessage(next)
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
  paint()
  invalidate()
}
function saveGrid() {
  const url = new URL(location.href)
  if (grid.valueAsNumber !== 36) url.searchParams.set('grid', grid.value)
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
  b.onclick = () => setPattern(b.dataset.pattern as System)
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

time.oninput = () => play(false)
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
  setPattern(system)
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
setGrid(Number(new URL(location.href).searchParams.get('grid') ?? lastGrid) || 0)
appearance()
setPattern(system)
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    events.abort()
    cancelAnimationFrame(frame)
    worker?.terminate()
    view.dispose()
    root.remove()
  })
