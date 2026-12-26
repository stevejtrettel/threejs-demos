import './style.css'
import * as T from 'three-study/webgpu'
import { button, icon, rings } from '../_shared/studies/icons.ts'
import { domain, resolutions, samples, liquid } from './solver.ts'
import { tank } from './render.ts'

document.title = 'Dam break · Steve Trettel'
const root = document.createElement('main')
root.className = 'dark'
function slider(id: string, name: string, min: number, max: number, value: number) {
  return `<label><span>${name}<output id="${id}Out"></output></span><input type="range" id="${id}" min="${min}" max="${max}" value="${value}"></label>`
}
root.innerHTML = `
<header><div class="brand">${rings(7, 0)}Steve Trettel</div>
<div class="tools">${button('why', 'info', 'The mathematics')}${button('mode', 'sun', 'Light mode')}${button('hide', 'expand', 'Hide controls')}</div></header>
<section class="study">
<div class="title"><h1>Dam <em>break</em></h1>
<nav>${['Layers', 'Points', 'Speed'].map(v => '<button>' + v + '</button>').join('')}</nav></div>
<div class="tank"><canvas id="art" aria-label="Fluid tank. Drag through the liquid to stir it."></canvas><i hidden></i></div>
<div class="caption"><label class="population"><select id="count" aria-label="Particles (restarts release)">${resolutions.map(r => `<option value="${r}">${domain(r).count.toLocaleString('en-US')} particles</option>`).join('')}</select></label><span id="hint">Drag to stir</span><span id="clock"></span></div>
</section>
<div class="controls">${button('restart', 'reset', 'Replay')}
${slider('gravity', 'Gravity', 0, 20, 10)}${slider('rate', 'Target', 1, 20, 10)}${slider('radius', 'Brush', 3, 24, 10)}
${button('play', 'pause', 'Pause')}</div>
${button('show', 'restore', 'Show controls')}
<dialog><form method="dialog">${button('close', 'close', 'Close')}</form>
<h2>Particles and a grid</h2>
<p>Each point represents a parcel of liquid. Its color records its original height in the column. Follow a layer as it folds back on itself, or choose Speed to see fast currents in gold and slow water in blue.</p>
<p>Changing the particle count restarts the release on a finer or coarser grid. Each filled cell starts with 16 parcels. The highest setting uses a 640 × 320 grid and four times as many steps per simulated second. Playback slows when the GPU cannot keep up.</p>
<p>Each step transfers mass and momentum to a temporary grid. A particle shares them among nine nearby nodes using quadratic weights. Its local velocity gradient captures rotation and shear.</p>
<div class="formula">p = 0.08 max(ρ⁴ − 1, 0)</div>
<p>Pressure pushes compressed liquid apart. We limit the density used in this law to 1.6 for stability. Gravity and your brush act on grid velocities. Each parcel then interpolates its new velocity and moves with the flow.</p>
<p>This is a weakly compressible MLS-MPM study with slip walls and a speed limit. The smooth image averages nearby colors. Switch to Points to see the underlying samples.</p>
</dialog><div role="status">Preparing liquid…</div>`
document.body.append(root)
const el = (id: string) => root.querySelector<HTMLElement>('#' + id)!
const canvas = root.querySelector('canvas')!,
  brush = root.querySelector('i')!,
  status = root.querySelector<HTMLElement>('[role=status]')!
const value = (id: string) => (el(id) as HTMLInputElement).valueAsNumber
const renderer = new T.WebGPURenderer({ canvas, alpha: true })
await renderer.init()
if (!('isWebGPUBackend' in renderer.backend)) {
  status.textContent = 'This study requires WebGPU.'
  throw Error('WebGPU required')
}
const population = el('count') as HTMLSelectElement
const initial = Number(new URLSearchParams(location.search).get('particles'))
population.value = String(resolutions.find(r => domain(r).count === initial) ?? 1)
function create() {
  const sim = liquid(renderer, Number(population.value))
  const art = tank(renderer, sim.state.toAttribute(), sim.count, sim.width, sim.height, 1 / samples)
  return { sim, art }
}
let { sim, art } = create()
let view = 'Layers',
  playing = true,
  last = 0,
  ticks = 0,
  remainder = 0,
  frame = 0
// Limit queued work even on slow adapters. A queue fence transfers no data.
const { device } = renderer.backend as unknown as { device: GPUDevice }
let pending = 0,
  budget = 8,
  measuredAt = 0,
  measuredTicks = 0,
  frames = 0,
  stats = ''
function resetClock() {
  measuredAt = frames = last = 0
  stats = ''
}
// Sample the cursor path at solver time, including fast strokes between frames.
const cursor = new T.Vector2(),
  target = new T.Vector2()
let dragging = false,
  active = false
function stir() {
  if (!active) return
  const motion = target.clone().sub(cursor).clampLength(0, 2)
  cursor.add(motion)
  if (!dragging && motion.lengthSq() === 0) {
    active = false
    sim.brush.value.set(-100, -100, 0, 0)
    return
  }
  motion.clampLength(0, 0.55)
  sim.brush.value.set(cursor.x, cursor.y, motion.x, motion.y)
}
function request() {
  if (!frame) frame = requestAnimationFrame(draw)
}
function draw(now: number) {
  frame = 0
  if (playing) {
    request()
    if (pending >= 2) return
    if (!measuredAt) {
      measuredAt = now
      measuredTicks = ticks
    }
    const elapsed = now - measuredAt
    if (elapsed >= 500) {
      const fps = (frames * 1000) / elapsed
      const rate = ((ticks - measuredTicks) * 1000) / (sim.hz * elapsed)
      stats = Math.round(fps) + ' fps · ' + rate.toFixed(2) + '× · '
      // Give slow GPUs shorter batches, and let fast GPUs catch up to the
      // requested rate. Only the number of steps changes, never the step size.
      if (fps < 36) budget = Math.max(1, Math.floor(budget * 0.75))
      else if (fps > 48 && rate < (value('rate') / 10) * 0.98)
        budget = Math.min(40, budget + Math.ceil(budget * 0.25))
      frames = 0
      measuredAt = now
      measuredTicks = ticks
    }
    frames++
    if (last) remainder += (Math.min(50, now - last) * sim.hz * value('rate')) / 10000
    const n = Math.min(budget, Math.floor(remainder))
    remainder -= Math.floor(remainder)
    for (let i = 0; i < n; i++) {
      stir()
      sim.step()
    }
    ticks += n
    last = now
  }
  art.draw(view)
  pending++
  device.queue.onSubmittedWorkDone().finally(() => pending--)
  el('clock').textContent = (playing ? stats : '') + 't = ' + (ticks / sim.hz).toFixed(2)
  status.hidden = true
}
function update() {
  for (const input of root.querySelectorAll('input')) {
    const v = input.valueAsNumber
    input.style.setProperty(
      '--progress',
      (100 * (v - +input.min)) / (+input.max - +input.min) + '%',
    )
    el(input.id + 'Out').textContent = input.id === 'radius' ? String(v) : (v / 10).toFixed(1) + '×'
  }
  sim.gravity.value = (0.00007 * value('gravity')) / sim.factor
  sim.radius.value = value('radius') * sim.factor
  brush.style.width = (200 * sim.radius.value) / sim.width + '%'
  for (const b of root.querySelectorAll('nav button'))
    b.setAttribute('aria-pressed', String(b.textContent === view))
  el('play').innerHTML = icon(playing ? 'pause' : 'play')
  el('play').title = playing ? 'Pause' : 'Play'
  el('play').setAttribute('aria-label', el('play').title)
  request()
}
function replay() {
  active = dragging = false
  sim.brush.value.set(-100, -100, 0, 0)
  sim.reset()
  resetClock()
  ticks = remainder = 0
  playing = true
  update()
}
for (const b of root.querySelectorAll<HTMLButtonElement>('nav button'))
  b.onclick = () => {
    view = b.textContent!
    update()
  }
root.oninput = update
el('play').onclick = () => {
  playing = !playing
  resetClock()
  update()
}
el('restart').onclick = replay
el('why').onclick = () => root.querySelector('dialog')!.showModal()
el('mode').onclick = () => {
  const dark = root.classList.toggle('dark')
  el('mode').innerHTML = icon(dark ? 'sun' : 'moon')
  el('mode').title = dark ? 'Light mode' : 'Dark mode'
  el('mode').setAttribute('aria-label', el('mode').title)
}
el('show').onclick = el('hide').onclick = () => root.classList.toggle('clean')
function point(e: PointerEvent) {
  const { width, height } = sim
  const rect = canvas.getBoundingClientRect()
  return new T.Vector2(
    ((e.clientX - rect.left) * width) / rect.width,
    ((rect.bottom - e.clientY) * height) / rect.height,
  ).clamp(new T.Vector2(), new T.Vector2(width, height))
}

canvas.onpointerdown = e => {
  canvas.setPointerCapture(e.pointerId)
  dragging = active = true
  cursor.copy(point(e))
  target.copy(cursor)
  canvas.onpointermove!(e)
}
canvas.onpointermove = e => {
  const p = point(e)
  brush.hidden = false
  brush.style.left = (p.x / sim.width) * 100 + '%'
  brush.style.bottom = (p.y / sim.height) * 100 + '%'
  if (canvas.hasPointerCapture(e.pointerId)) target.copy(p)
}
canvas.onpointerup = e => {
  target.copy(point(e))
}
canvas.onpointerleave = () => {
  brush.hidden = true
}
canvas.onlostpointercapture = () => {
  dragging = false
  if (!playing) target.copy(cursor)
  brush.hidden = true
}
function resize() {
  const w = Math.max(1, Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2)))
  art.resize(w, Math.round(w / 2))
  request()
}
new ResizeObserver(resize).observe(canvas)
population.onchange = () => {
  art.dispose()
  sim.dispose()
  const next = create()
  sim = next.sim
  art = next.art
  budget = 8
  const url = new URL(location.href)
  url.searchParams.set('particles', String(sim.count))
  history.replaceState(null, '', url)
  resize()
  replay()
}
replay()
