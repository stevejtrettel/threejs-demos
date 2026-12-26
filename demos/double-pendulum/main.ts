import './style.css'
import { button, icon, rings } from '../_shared/studies/icons.ts'
import { scene } from './scene.ts'
import { pairs } from './phase.ts'
import { dt } from './flow.ts'

document.title = 'Double pendulums · Steve Trettel'
const root = document.createElement('main')
root.className = 'dark'
const slider = (id: string, label: string, min: number, max: number, value: number) =>
  `<label><span>${label}<output id="${id}Out"></output></span>
   <input type="range" min="${min}" max="${max}" value="${value}" id="${id}"></label>`
root.innerHTML = `
<header><div class="brand">${rings(7, 0)}Steve Trettel</div>
<div class="tools">${button('why', 'info', 'The mathematics')}${button('reset', 'reset', 'Reset study')}${button('mode', 'sun', 'Light mode')}
<button id="display" aria-expanded="false" aria-label="Display">${icon('settings')}<span>Display</span></button></div></header>
<h1>Double <em>pendulums</em></h1>
<div id="plots">
<section><div class="phaseTitle"><h2 id="shape">Cylinder</h2><button id="wrap" aria-pressed="true">Wrap angles</button></div><div id="phase" class="plot">
<span id="y"></span><span id="x"></span><span id="left">−π</span><span id="right">π</span>
</div><nav>${pairs.map(({ x, y }, i) => `<button data-axis="${i}">${x}, ${y}</button>`).join('')}</nav></section>
<section><h2>Physical space</h2><div id="physical" class="plot"><i></i></div>
<div id="caption"><b></b><span id="member"></span><span id="time"></span></div></section>
</div>
<canvas id="art" aria-label="Linked phase points and swinging masses. Click a point or bob to select it."></canvas>
<div class="controls">${button('restart', 'reset', 'Replay')}
${slider('spread', 'Spread', 0, 101, 81)}
${slider('count', 'Pendulums', 0, 6, 3)}
${slider('speed', 'Speed', 1, 80, 25)}
${button('play', 'pause', 'Pause')}</div>
<aside hidden><div>Release from rest</div>
${slider('first', 'First angle', -180, 180, 120)}
${slider('second', 'Second angle', -180, 180, -30)}
<button id="gold">Trace selected phase point</button>
<button id="tracks">Trace outer bobs</button>
<p>Click a phase point or a bob to follow its pendulum in gold. Changing the launch restarts the ensemble.</p></aside>
<dialog><form method="dialog">${button('close', 'close', 'Close')}</form>
<h2>One state, two views</h2>
<p>Each point represents two angles and two angular velocities. Both angles are measured from straight down. Choose which two coordinates to plot. Wrap angles to join the edges at ±π. One angle and one velocity give a cylinder, two angles a torus and two velocities a plane. Drag a curved surface to rotate it. Its grid shows coordinate lines. These shapes illustrate periodicity and do not preserve the phase-space metric.</p>
<p>The rods have unit length and the masses are equal. The first bob is at (sin θ₁, −cos θ₁). Add (sin θ₂, −cos θ₂) to reach the second. Both drawings read the same GPU state.</p>
<p>All pendulums start at rest inside a disk of angular offsets. Spread is its radius in degrees. Try 0.01° and watch how long the group stays together. Click a point or bob to follow that member.</p>
<p>Gravity is one in these units. Angular velocity axes run from −4 to 4 and −5 to 5 respectively. RK4 uses steps of 0.005. At high energy, numerical trajectories can diverge from the underlying motion over time.</p>
</dialog><div role="status" id="status">Preparing pendulums…</div>`
document.body.append(root)
const get = (id: string) => root.querySelector<HTMLElement>('#' + id)!
const input = (id: string) => get(id) as HTMLInputElement
const val = (id: string) => input(id).valueAsNumber
const canvas = root.querySelector('canvas')!,
  panel = root.querySelector('aside')!
const view = await scene(canvas).catch(error => {
  get('status').textContent = error.message
  throw error
})
const { sim, phase } = view
let playing = true,
  ticks = 0,
  frame = 0,
  previous = 0,
  fraction = 0,
  revision = 0
const count = () => [1, 8, 32, 128, 512, 1024, 4096][val('count')]!
const spread = () =>
  val('spread') ? Number((10 ** ((val('spread') - 1) / 20 - 3)).toPrecision(3)) : 0
const rad = Math.PI / 180
function request() {
  if (!frame) frame = requestAnimationFrame(draw)
}
function draw(now: number) {
  frame = 0
  if (playing) {
    if (previous) fraction += (Math.min(80, now - previous) * val('speed')) / (10000 * dt)
    const n = Math.floor(fraction)
    sim.advance(n)
    fraction -= n
    ticks += n
    previous = now
    request()
  }
  get('time').textContent = 't = ' + (ticks * dt).toFixed(2)
  get('member').textContent = 'No. ' + (view.chosen.value + 1)
  view.draw(count(), root.classList.contains('dark'))
  get('status').hidden = true
}
function update() {
  for (const e of root.querySelectorAll('input')) {
    const id = e.id
    e.style.setProperty('--progress', (100 * (val(id) - +e.min)) / (+e.max - +e.min) + '%')
    get(id + 'Out').textContent =
      id === 'count'
        ? String(count())
        : id === 'speed'
          ? (val(id) / 10).toFixed(1) + '×'
          : (id === 'spread' ? spread() : val(id)) + '°'
  }
  get('play').innerHTML = icon(playing ? 'pause' : 'play')
  get('play').title = playing ? 'Pause' : 'Play'
  get('play').setAttribute('aria-label', get('play').title)
  get('tracks').setAttribute('aria-pressed', String(view.trail.visible))
  const axis = phase.index.value
  const { pair, view: chart } = phase.current()
  get('gold').setAttribute('aria-pressed', String(view.gold.visible))
  get('phase').classList.toggle('curved', chart.shape !== 'plane')
  get('shape').textContent = chart.shape
  get('wrap').setAttribute('aria-pressed', String(phase.wrapped.value === 1))
  ;(get('wrap') as HTMLButtonElement).disabled = pair.wrapped.shape === 'plane'
  get('x').textContent = pair.x
  get('y').textContent = pair.y
  get('left').textContent = pair.i === 2 ? '−4' : '−π'
  get('right').textContent = pair.i === 2 ? '4' : 'π'
  phase.orient()
  for (const el of root.querySelectorAll<HTMLButtonElement>('[data-axis]'))
    el.setAttribute('aria-pressed', String(Number(el.dataset.axis) === axis))
  request()
}
function restart() {
  revision++
  ticks = fraction = previous = 0
  view.chosen.value = Math.min(count() - 1, view.chosen.value)
  sim.initial.value.set(val('first') * rad, val('second') * rad)
  sim.spread.value = spread() * rad
  sim.initialize(count())
  update()
}
for (const id of ['first', 'second', 'spread', 'count']) input(id).oninput = restart
for (const el of root.querySelectorAll<HTMLButtonElement>('[data-axis]'))
  el.onclick = () => {
    revision++
    phase.index.value = Number(el.dataset.axis)
    update()
  }
input('speed').oninput = update
get('restart').onclick = restart
get('play').onclick = () => {
  playing = !playing
  previous = 0
  update()
}
get('wrap').onclick = () => {
  revision++
  phase.wrapped.value = 1 - phase.wrapped.value
  update()
}
get('gold').onclick = () => {
  view.gold.visible = !view.gold.visible
  update()
}
get('tracks').onclick = () => {
  view.trail.visible = !view.trail.visible
  update()
}
get('reset').onclick = () => {
  for (const e of root.querySelectorAll('input')) e.value = e.defaultValue
  playing = view.trail.visible = true
  view.chosen.value = 0
  phase.reset()
  view.gold.visible = true
  restart()
}
get('mode').onclick = () => {
  const dark = root.classList.toggle('dark')
  get('mode').innerHTML = icon(dark ? 'sun' : 'moon')
  get('mode').title = dark ? 'Light mode' : 'Dark mode'
  get('mode').setAttribute('aria-label', get('mode').title)
  request()
}
get('why').onclick = () => root.querySelector('dialog')!.showModal()
function menu(show: boolean) {
  panel.hidden = !show
  get('display').setAttribute('aria-expanded', String(show))
}
get('display').onclick = () => menu(panel.hidden)
root.onpointerdown = e => {
  if (!(e.target as Element).closest('aside,#display')) menu(false)
}
const panels = [get('phase'), get('physical')]
// Read only on selection. The GPU owns the ensemble during playback.
let drag: { x: number; y: number; id: number; moved: boolean } | undefined
canvas.onpointerdown = e => {
  if (phase.current().view.shape === 'plane') return
  const rect = panels[0]!.getBoundingClientRect()
  if (
    e.clientX < rect.left ||
    e.clientX > rect.right ||
    e.clientY < rect.top ||
    e.clientY > rect.bottom
  )
    return
  canvas.setPointerCapture(e.pointerId)
  drag = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false }
}
canvas.onpointermove = e => {
  if (drag?.id !== e.pointerId) return
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y
  if (!drag.moved && Math.hypot(dx, dy) < 3) return
  revision++
  phase.orient(dx, dy)
  drag = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: true }
  request()
}
canvas.onpointercancel = () => {
  drag = undefined
}
canvas.onpointerup = async e => {
  if (drag?.moved) {
    drag = undefined
    return
  }
  drag = undefined
  for (const panel of panels) {
    const r = panel.getBoundingClientRect()
    const x = (2 * (e.clientX - r.left)) / r.width - 1,
      y = 1 - (2 * (e.clientY - r.top)) / r.height
    if (Math.max(Math.abs(x), Math.abs(y)) > 1.04) continue
    const stamp = ++revision
    const data = await sim.read(count())
    if (stamp !== revision) return
    let best = Infinity
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i]!,
        b = data[i + 1]!
      const px = Math.sin(a) / 2,
        py = -Math.cos(a) / 2
      const projected = phase.pick(data, i)
      const d =
        panel === get('phase')
          ? Math.hypot(x - projected.x, y - projected.y)
          : Math.min(
              Math.hypot(x - px, y - py),
              Math.hypot(x - px - Math.sin(b) / 2, y - py + Math.cos(b) / 2),
            )
      if (d < best) {
        best = d
        view.chosen.value = i / 4
      }
    }
    request()
  }
}
function resize() {
  view.resize(panels)
  request()
}
const observer = new ResizeObserver(resize)
observer.observe(root)
resize()
restart()
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    observer.disconnect()
    cancelAnimationFrame(frame)
    view.dispose()
    root.remove()
  })
