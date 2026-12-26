import './style.css'
import * as T from 'three-study/webgpu'
import { button, icon, rings } from '../_shared/studies/icons.ts'
import {
  backward,
  diffuse,
  dt,
  edges,
  initial,
  iterations,
  n,
  paint,
  presets,
  stride,
  type Edge,
  type Preset,
  type Stroke,
} from './model.ts'
import { heatGPU } from './gpu.ts'
import { drawing } from './drawing.ts'

document.title = 'Heat equation · Steve Trettel'
const root = document.createElement('main')
root.className = 'dark'
const choices = (id: string, items: readonly string[]) =>
  `<nav id="${id}">${items.map(s => '<button>' + s + '</button>').join('')}</nav>`
root.innerHTML = `
<header><div class="brand">${rings(7, 0)}Steve Trettel</div>
<div class="tools">${button('mode', 'sun', 'Light mode')}${button('hide', 'expand', 'Hide controls')}</div></header>
<section class="intro"><h1>Heat <em>flow</em></h1><p>Watch temperature spread across a square. Try the edge pulse with different boundary conditions.</p>
<button id="why">${icon('info')}The mathematics</button></section>
<section class="base">
<label>Initial temperature</label>${choices('preset', presets)}
<label>Boundary</label>${choices('edge', edges)}
<label>Time step</label>${choices('method', ['Forward Euler', 'Backward Euler'])}
<div id="note"></div>
</section>
<section class="stage"><canvas id="art" aria-label="Temperature field"></canvas>
<div class="legend">0 <i></i> 1</div><div id="hint"></div></section>
<div class="controls">${button('restart', 'reset', 'Replay')}
${choices('view', ['Surface', 'Heat', 'Cool'])}
<label><span>Speed <output id="rate"></output></span><input id="speed" type="range" min="1" max="40" value="5"></label>
${button('play', 'pause', 'Pause')}</div>
<div class="readout">${choices('device', ['GPU', 'CPU'])}<button id="contours">Contours</button><span id="time"></span></div>
${button('show', 'restore', 'Show controls')}
<dialog><form method="dialog">${button('close', 'close', 'Close')}</form>
<h2>Heat on a square</h2><div class="formula">∂ₜu = κ Δu</div>
<p>Temperature is height and color. White contours are spaced by 0.05. Choose Heat or Cool to paint on the flat map. Choose Surface to rotate the graph.</p>
<p>Each of 160 × 160 cells exchanges heat with its four neighbors. The discrete Laplacian adds their temperatures, subtracts four times the center, then divides by the squared cell width.</p>
<p>Insulated sides let no heat escape. Cold sides stay at zero. Periodic sides connect to their opposites. With periodic or insulated sides the Mode pattern decays toward ½ at a predictable rate.</p>
<div class="formula">uⁿ⁺¹ = uⁿ + κ Δt Δₕuⁿ</div>
<p>Forward Euler reads the old field. Here κ = 0.0015 and Δt = 1/256. The coefficient κ Δt / h² is 0.15.</p>
<div class="formula">(I − κ Δt Δₕ) uⁿ⁺¹ = uⁿ</div>
<p>Backward Euler evaluates diffusion on the unknown new field. Every cell depends on its neighbors at the same future time. Start with the old temperatures and repeatedly replace each guess using the four neighboring guesses.</p>
<div class="formula">guess ← (old + r Σ neighbors) / (1 + 4r)</div>
<p>We take 64 simultaneous relaxation sweeps with r = 1.2. This step is eight times longer and would be unstable with forward Euler. Solving the system costs more work per step.</p>
</dialog><div role="status">Preparing plate…</div>`
document.body.append(root)
const el = (id: string) => root.querySelector<HTMLElement>('#' + id)!
const canvas = root.querySelector('canvas')!,
  speed = root.querySelector('input')!
const status = root.querySelector<HTMLElement>('[role=status]')!
const renderer = new T.WebGPURenderer({ canvas, alpha: true, antialias: true })
await renderer.init()
if (!('isWebGPUBackend' in renderer.backend)) {
  status.textContent = 'This study requires WebGPU for drawing.'
  throw Error('WebGPU required')
}
const gpu = heatGPU(renderer),
  art = drawing(renderer, gpu.field)
let cpu = false,
  busy = false,
  playing = true,
  contours = true,
  flat = false,
  angle = -0.48
let edge: Edge = 'Insulated',
  preset: Preset = 'Peaks',
  implicit = false,
  cooling = false
let a = initial(preset)
const b = new Float32Array(n * n),
  rhs = new Float32Array(n * n)
let frame = 0,
  last = 0,
  ticks = 0,
  fraction = 0
function request() {
  if (!frame) frame = requestAnimationFrame(draw)
}
function draw(now: number) {
  frame = 0
  if (busy) return
  if (playing) {
    const span = implicit ? stride : 2
    if (last) fraction += (Math.min(60, now - last) * speed.valueAsNumber) / (10000 * dt)
    const batches = Math.floor(fraction / span)
    fraction -= batches * span
    ticks += batches * span
    for (let i = 0; i < batches; i++) {
      if (cpu) {
        if (implicit) backward(a, b, rhs, edge)
        else {
          diffuse(a, b, edge)
          diffuse(b, a, edge)
        }
      } else if (implicit) gpu.backward(edge)
      else gpu.advance(1, edge)
    }
    last = now
    request()
  }
  if (cpu) gpu.upload(a)
  art.draw(flat, angle, contours)
  el('time').textContent = 't = ' + (ticks * dt).toFixed(2)
  status.hidden = true
}
function update() {
  const active = [
    preset,
    edge,
    implicit ? 'Backward Euler' : 'Forward Euler',
    cpu ? 'CPU' : 'GPU',
    flat ? (cooling ? 'Cool' : 'Heat') : 'Surface',
  ]
  for (const btn of root.querySelectorAll('nav button'))
    btn.setAttribute('aria-pressed', String(active.includes(btn.textContent!)))
  el('contours').setAttribute('aria-pressed', String(contours))
  el('note').textContent = implicit
    ? 'Δt = 1/32 · ' + iterations + ' Jacobi sweeps'
    : 'Δt = 1/256 · explicit stencil'
  el('hint').textContent = flat
    ? 'Drag to ' + (cooling ? 'cool' : 'heat') + ' the plate'
    : 'Drag to rotate'
  canvas.style.cursor = flat ? 'crosshair' : 'grab'
  speed.style.setProperty('--progress', (100 * (speed.valueAsNumber - 1)) / 39 + '%')
  el('rate').textContent = (speed.valueAsNumber / 10).toFixed(1) + '×'
  el('play').innerHTML = icon(playing ? 'pause' : 'play')
  el('play').title = playing ? 'Pause' : 'Play'
  el('play').setAttribute('aria-label', el('play').title)
  request()
}
function reset() {
  a = initial(preset)
  gpu.upload(a)
  fraction = last = ticks = 0
  update()
}
async function switchDevice() {
  busy = true
  root.inert = true
  try {
    if (cpu) gpu.upload(a)
    else a.set(await gpu.read())
    cpu = !cpu
  } finally {
    busy = false
    root.inert = false
    last = 0
    update()
  }
}
for (const btn of root.querySelectorAll<HTMLButtonElement>('nav button'))
  btn.onclick = () => {
    const name = btn.textContent!
    switch (btn.parentElement!.id) {
      case 'preset':
        preset = name as Preset
        reset()
        return
      case 'edge':
        edge = name as Edge
        break
      case 'view':
        flat = name !== 'Surface'
        cooling = name === 'Cool'
        break
      case 'device':
        if (cpu !== (name === 'CPU')) void switchDevice()
        return
      case 'method':
        implicit = name === 'Backward Euler'
        break
    }
    update()
  }
el('restart').onclick = reset
el('play').onclick = () => {
  playing = !playing
  last = 0
  update()
}
el('why').onclick = () => root.querySelector('dialog')!.showModal()
el('contours').onclick = () => {
  contours = !contours
  update()
}
el('mode').onclick = () => {
  const dark = root.classList.toggle('dark')
  el('mode').innerHTML = icon(dark ? 'sun' : 'moon')
  el('mode').title = dark ? 'Light mode' : 'Dark mode'
  el('mode').setAttribute('aria-label', el('mode').title)
}
el('show').onclick = el('hide').onclick = () => {
  root.classList.toggle('clean')
  request()
}
speed.oninput = update
let previous = 0
function drag(e: PointerEvent) {
  if (!flat) angle += (e.clientX - previous) * 0.009
  else {
    const s: Stroke = { ...art.point(e.clientX, e.clientY), radius: 0.09, value: cooling ? 0 : 1 }
    if (cpu) paint(a, s)
    else gpu.paint(s)
  }
  previous = e.clientX
  request()
}
canvas.onpointerdown = e => {
  canvas.setPointerCapture(e.pointerId)
  previous = e.clientX
  drag(e)
}
canvas.onpointermove = e => {
  if (canvas.hasPointerCapture(e.pointerId)) drag(e)
}
new ResizeObserver(request).observe(canvas)
reset()
