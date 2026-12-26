import './style.css'
import * as T from 'three-study/webgpu'
import { button, icon, rings } from '../_shared/studies/icons.ts'
import {
  defaults,
  prepare,
  step,
  expose,
  n,
  dt,
  scenes,
  coord,
  screen,
  type Scene,
} from './model.ts'
import { quantum } from './gpu.ts'
import { drawing, curve, screenX } from './drawing.ts'

document.title = 'Schrödinger · Steve Trettel'
const root = document.createElement('main')
root.className = 'dark'
const choices = (id: string, items: readonly string[]) =>
  `<nav id="${id}">${items.map(s => '<button>' + s + '</button>').join('')}</nav>`
const slider = (id: string, name: string, min: number, max: number, value: number) =>
  `<label><span><span id="${id}Name">${name}</span><output id="${id}Out"></output></span><input id="${id}" type="range" min="${min}" max="${max}" value="${value}"></label>`
root.innerHTML = `
<header><div class="brand">${rings(7, 0)}Steve Trettel</div>
<div class="tools">${button('reset', 'reset', 'Reset study')}${button('mode', 'sun', 'Light mode')}${button('hide', 'expand', 'Hide controls')}</div></header>
<section class="intro"><h1>Quantum <em>waves</em></h1>
<p id="description"></p>
<button id="why">${icon('info')}The mathematics</button></section>
<section class="base">
<label>Experiment</label>${choices('scene', scenes)}
<label>Evolution</label>${choices('solver', ['FFT', 'Stencil'])}
<label>Edges</label>${choices('edge', ['Absorbing', 'Periodic'])}
</section>
<div class="readout">${choices('device', ['GPU', 'CPU'])}<span id="time"></span></div>
<section class="stage"><div class="plate"><canvas id="art" aria-label="Complex wave packet"></canvas>
<div class="screen"></div>
<svg id="graph" viewBox="0 0 100 207" preserveAspectRatio="none" aria-label="Screen exposure"><path/></svg>
<div id="key"><span id="legend"></span><span>Exposure</span></div>
</div></section>
<section class="strip">${choices('view', ['Phase', 'Density', 'Surface'])}<span id="hint"></span></section>
<div class="controls">${button('restart', 'reset', 'Launch again')}
${slider('k', 'Momentum', 8, 16, 12)}${slider('parameter', 'Spacing', 10, 28, 16)}
${slider('speed', 'Speed', 1, 24, 10)}${button('play', 'pause', 'Pause')}</div>
${button('show', 'restore', 'Show controls')}
<dialog><form method="dialog">${button('close', 'close', 'Close')}</form>
<h2>A quantum wave packet</h2>
<div class="formula">i ∂ₜψ = −½ Δψ + Vψ</div>
<p>We take ℏ = m = 1. A normalized Gaussian packet centered at x = −30 has mean momentum k toward the right. Its central kinetic energy is k²/2. The packet has a spread of momenta.</p>
<p>Phase wraps the argument of ψ around a color wheel. Density colors |ψ|² with a nonlinear brightness scale. Surface uses height for |ψ| and color for phase. Drag to rotate.</p>
<p>Slits sends a wide packet through two openings in a smooth potential barrier. Tunnel uses a rectangular barrier one unit thick. Compare its height V to k²/2. Even below the barrier, both tunneling and the packet’s higher-energy components can contribute to transmission.</p>
<div class="formula">Exposure(y) = ∫ |ψ(xₛ, y, t)|² dt</div>
<p>The dashed line samples the field at xₛ = ${coord(screen)}. The graph shows cumulative exposure scaled to its own maximum once it exceeds 0.002. It measures density over time, not probability current. The screen does not affect the wave.</p>
<p>Each step of length 0.1 applies half the potential evolution, the kinetic evolution, then the other half of the potential. FFT rotates each Fourier mode by −|k|² Δt/2. Stencil splits the five-point kinetic operator into pairs of neighboring sites and rotates their differences. Both use 256 × 256 samples spaced 0.5 apart.</p>
<p>FFT uses WebGPU. Selecting CPU switches to Stencil. You can change methods mid-flight. Replay for a comparison from identical initial conditions.</p>
<p>Periodic waves reappear on the opposite edge. Absorbing uses a complex potential in a hidden 12-unit border. Amplitude lost there stays lost. Each experiment repeats after the packet passes the screen.</p>
</dialog><div role="status">Preparing packet…</div>`
document.body.append(root)
const el = (id: string) => root.querySelector<HTMLElement>('#' + id)!
const input = (id: string) => el(id) as HTMLInputElement
const value = (id: string) => input(id).valueAsNumber
const canvas = root.querySelector('canvas')!,
  status = root.querySelector<HTMLElement>('[role=status]')!
const renderer = new T.WebGPURenderer({ canvas, alpha: true, antialias: true })
await renderer.init()
if (!('isWebGPUBackend' in renderer.backend)) {
  status.textContent = 'This study requires WebGPU.'
  throw Error('WebGPU required')
}
const gpu = quantum(renderer),
  art = drawing(renderer, gpu)
const settings = { ...defaults },
  trace = new Float32Array(n)
let data: ReturnType<typeof prepare>
let view = 'Phase',
  playing = true,
  fourier = true,
  cpu = false,
  busy = false,
  angle = -0.44
let traceOnCPU = false
let frame = 0,
  last = 0,
  tick = 0,
  fraction = 0,
  version = 0,
  reading = false,
  measured = -1
const graph = root.querySelector('#graph path')!
root.style.setProperty('--screen', 100 * screenX + '%')
function request() {
  if (!frame) frame = requestAnimationFrame(draw)
}
function advance(steps: number) {
  for (let j = 0; j < steps; j++) {
    if (cpu) {
      step(data.psi, data.kick)
      expose(data.psi, trace)
    } else {
      gpu.advance(fourier)
      traceOnCPU = false
    }
  }
  tick += steps
}
// Only the 256 values along the screen return during GPU playback.
async function exposure() {
  if (reading || measured === tick || tick === 0) return
  const generation = version,
    at = tick
  reading = true
  try {
    const samples = cpu || traceOnCPU ? trace : await gpu.exposure()
    if (generation === version) {
      graph.setAttribute('d', curve(samples))
      measured = at
    }
  } finally {
    reading = false
    if (!playing && measured !== tick && tick > 0) request()
  }
}
function draw(now: number) {
  frame = 0
  if (busy) return
  if (playing) {
    if (last) fraction += Math.min(60, now - last) * value('speed') * 0.008
    advance(Math.floor(fraction))
    fraction %= 1
    last = now
    if (tick * dt * settings.k > 100) launch()
    request()
  }
  if (cpu) gpu.upload(data.psi)
  art(view, data.peak, angle)
  if (tick > 0) void exposure()
  el('time').textContent = 't = ' + (tick * dt).toFixed(1)
  status.hidden = true
}
function update() {
  const active = [
    settings.scene,
    settings.absorbing ? 'Absorbing' : 'Periodic',
    fourier ? 'FFT' : 'Stencil',
    view,
    cpu ? 'CPU' : 'GPU',
  ]
  for (const b of root.querySelectorAll('nav button'))
    b.setAttribute('aria-pressed', String(active.includes(b.textContent!)))
  const tunnel = settings.scene === 'Tunnel'
  el('description').textContent = tunnel
    ? 'A packet meets a thin barrier. Raise the barrier above the packet’s central energy and look for transmission.'
    : settings.scene === 'Free'
      ? 'A localized packet spreads as it travels. Compare the speed and spreading under the two solvers.'
      : 'Two openings split a single wave packet. Follow the interference pattern as it reaches the screen.'
  input('parameter').disabled = settings.scene === 'Free'
  el('parameterName').textContent = tunnel ? 'Barrier' : 'Spacing'
  for (const s of root.querySelectorAll('input')) {
    s.style.setProperty('--progress', (100 * (s.valueAsNumber - +s.min)) / (+s.max - +s.min) + '%')
    el(s.id + 'Out').textContent = s.disabled
      ? '—'
      : s.id === 'parameter' && !tunnel
        ? s.value
        : (s.valueAsNumber / 10).toFixed(1) + (s.id === 'speed' ? '×' : '')
  }
  root.classList.toggle('raised', view === 'Surface')
  el('hint').textContent =
    view === 'Surface' ? 'Drag to rotate' : 'E₀ = ' + (settings.k ** 2 / 2).toFixed(2)
  el('legend').textContent = view === 'Density' ? 'Probability density' : 'Phase  −π to π'
  el('legend').className = view === 'Density' ? 'density' : 'phase'
  canvas.style.cursor = view === 'Surface' ? 'grab' : 'default'
  el('play').innerHTML = icon(playing ? 'pause' : 'play')
  el('play').title = playing ? 'Pause' : 'Play'
  el('play').setAttribute('aria-label', el('play').title)
  request()
}
function launch() {
  tick = last = fraction = 0
  version++
  measured = -1
  traceOnCPU = true
  trace.fill(0)
  graph.setAttribute('d', '')
  settings.k = value('k') / 10
  if (settings.scene === 'Tunnel') settings.height = value('parameter') / 10
  else if (settings.scene === 'Slits') settings.gap = value('parameter')
  data = prepare(settings)
  gpu.setup(data)
  gpu.setTrace(trace)
  update()
}
function scene(name: Scene) {
  settings.scene = name
  const s = input('parameter'),
    tunnel = name === 'Tunnel'
  s.min = tunnel ? '2' : '10'
  s.max = tunnel ? '24' : '28'
  s.value = String(tunnel ? Math.round(settings.height * 10) : settings.gap)
  launch()
}
async function solver(useCPU: boolean, fft: boolean) {
  if (cpu !== useCPU) {
    busy = root.inert = true
    try {
      if (cpu) {
        gpu.upload(data.psi)
        gpu.setTrace(trace)
        traceOnCPU = true
      } else if (tick && !traceOnCPU) {
        data.psi.set(await gpu.read())
        trace.set(await gpu.exposure())
      }
      cpu = useCPU
      version++
    } finally {
      busy = root.inert = false
      last = 0
    }
  }
  fourier = fft
  update()
}
for (const b of root.querySelectorAll<HTMLButtonElement>('nav button'))
  b.onclick = () => {
    const name = b.textContent!
    switch (b.parentElement!.id) {
      case 'scene':
        scene(name as Scene)
        return
      case 'edge':
        settings.absorbing = name === 'Absorbing'
        launch()
        return
      case 'solver':
        void solver(cpu && name === 'Stencil', name === 'FFT')
        return
      case 'device':
        void solver(name === 'CPU', name === 'GPU' && fourier)
        return
      case 'view':
        view = name
        break
    }
    update()
  }
input('speed').oninput = update
input('k').oninput = input('parameter').oninput = launch
el('reset').onclick = () => {
  Object.assign(settings, defaults)
  input('k').value = '12'
  input('speed').value = '10'
  view = 'Phase'
  angle = -0.44
  playing = fourier = true
  cpu = false
  scene('Slits')
}
el('restart').onclick = launch
el('play').onclick = () => {
  playing = !playing
  last = 0
  update()
}
el('why').onclick = () => root.querySelector('dialog')!.showModal()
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
let startX = 0
canvas.onpointerdown = e => {
  if (view === 'Surface') {
    canvas.setPointerCapture(e.pointerId)
    startX = e.clientX
  }
}
canvas.onpointermove = e => {
  if (!canvas.hasPointerCapture(e.pointerId)) return
  angle += (e.clientX - startX) * 0.008
  startX = e.clientX
  request()
}
new ResizeObserver(request).observe(canvas)
launch()
// Start at the diffraction pattern. Replay shows the entire approach.
advance(380)
