import './style.css'
import * as T from 'three-study/webgpu'
import { button, icon, rings } from '../_shared/studies/icons.ts'
import {
  clearExterior,
  pad,
  defaults,
  drive,
  plate,
  pulse,
  scenes,
  step,
  width,
  height,
  hz,
  type Scene,
} from './model.ts'
import { waveGPU } from './gpu.ts'
import { drawing } from './drawing.ts'

document.title = 'Wave interference · Steve Trettel'
const root = document.createElement('main')
root.className = 'dark'
const choices = (id: string, items: readonly string[]) =>
  `<nav id="${id}">${items.map(s => '<button>' + s + '</button>').join('')}</nav>`
const slider = (id: string, name: string, min: number, max: number, value: number, inc = 1) =>
  `<label><span>${name}<output id="${id}Out"></output></span><input id="${id}" type="range" min="${min}" max="${max}" step="${inc}" value="${value}"></label>`
root.innerHTML = `
<header><div class="brand">${rings(7, 0)}Steve Trettel</div>
<div class="tools">${button('reset', 'reset', 'Reset study')}${button('mode', 'sun', 'Light mode')}${button('hide', 'expand', 'Hide controls')}</div></header>
<section class="intro"><h1>Wave <em>lab</em></h1>
<p>Send waves through a pair of openings. Watch the crests meet, then switch to Intensity to find the quiet bands.</p>
<button id="why">${icon('info')}The mathematics</button></section>
<section class="base">
<label>Slits &amp; sources</label>${choices('scene', scenes)}
<label>Outer boundary</label>${choices('edge', ['Absorbing', 'Fixed'])}
<label>Laplacian</label>${choices('stencil', ['Five-point', 'Nine-point'])}
</section>
<div class="readout">${choices('device', ['GPU', 'CPU'])}<span id="time"></span></div>
<section class="stage"><canvas id="art" aria-label="Wave displacement field"></canvas></section>
<section class="strip">${choices('view', ['Field', 'Intensity', 'Surface'])}<span id="hint"></span></section>
<div class="controls">${button('restart', 'reset', 'Replay from rest')}
${slider('wavelength', 'Wavelength', 12, 40, 20)}${slider('gap', 'Spacing', 20, 100, 56, 2)}
${slider('speed', 'Speed', 1, 30, 10)}${button('play', 'pause', 'Pause')}</div>
${button('show', 'restore', 'Show controls')}
<dialog><form method="dialog">${button('close', 'close', 'Close')}</form>
<h2>Interference and diffraction</h2>
<div class="formula">uₜₜ = c² Δu + f</div>
<p>A sinusoidal line source drives a scalar wave toward a fixed barrier. Each opening is 14 grid intervals wide. Wavelength is the nominal value in grid intervals. Changing it restarts the source. Spacing is measured between opening centers.</p>
<p>Positive displacement is turquoise and negative displacement is coral. Intensity shows a running average of squared displacement with a nonlinear color scale. It reveals persistent nodes, and does not measure energy flux. Surface uses height for displacement. Click either flat view to add a pulse.</p>
<p>At each step we use the current and previous fields. With no damping or forcing the update is</p>
<div class="formula">uⁿ⁺¹ = 2uⁿ − uⁿ⁻¹ + (c Δt)² Δₕuⁿ.</div>
<p>On this 320 × 240 grid, c Δt / h = 0.65. Five-point assigns weight 1 to axial neighbors and −4 to the center. Nine-point uses ½ on axes, ¼ on diagonals and −3 at the center. Compare wavefronts with a short wavelength.</p>
<p>Fixed edges hold displacement at zero. Absorbing extends the domain by 32 cells on each side. A perfectly matched layer damps the outgoing waves outside the picture. The discretization can still reflect a small signal. The slit barrier itself always reflects. Try Pulse to see what returns from the walls.</p>
</dialog><div role="status">Preparing waves…</div>`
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
const gpu = waveGPU(renderer),
  art = drawing(renderer, gpu)
let settings = { ...defaults },
  mask = plate(settings)
const a = new Float32Array(mask.length),
  b = new Float32Array(mask.length)
let view = 'Field',
  playing = true,
  nine = true,
  cpu = false,
  busy = false,
  angle = -0.4
const m = new Float32Array(mask.length / 2),
  out = new Float32Array(m.length)
let frame = 0,
  previous = 0,
  tick = 0,
  remainder = 0
function request() {
  if (!frame) frame = requestAnimationFrame(draw)
}
function advance(pairs: number) {
  const wavelength = value('wavelength')
  for (let j = 0; j < pairs; j++, tick += 2) {
    if (cpu) {
      step(a, b, mask, drive(tick, wavelength), nine, m, out)
      step(b, a, mask, drive(tick + 1, wavelength), nine, out, m)
    } else gpu.advance(tick, wavelength, nine)
  }
}
function draw(now: number) {
  frame = 0
  if (busy) return
  if (playing) {
    if (previous) remainder += (Math.min(50, now - previous) * value('speed') * hz) / 20000
    advance(Math.floor(remainder))
    remainder %= 1
    previous = now
    request()
  }
  if (cpu) gpu.upload(a, m)
  art.draw(view, angle)
  el('time').textContent = 't = ' + (tick / hz).toFixed(2)
  status.hidden = true
}
function update() {
  const active = [
    settings.scene,
    settings.absorbing ? 'Absorbing' : 'Fixed',
    nine ? 'Nine-point' : 'Five-point',
    view,
    cpu ? 'CPU' : 'GPU',
  ]
  for (const btn of root.querySelectorAll('nav button'))
    btn.setAttribute('aria-pressed', String(active.includes(btn.textContent!)))
  input('gap').disabled = settings.scene !== 'Double'
  input('wavelength').disabled = settings.scene === 'Pulse'
  for (const s of root.querySelectorAll('input')) {
    s.style.setProperty('--progress', (100 * (s.valueAsNumber - +s.min)) / (+s.max - +s.min) + '%')
    el(s.id + 'Out').textContent = s.disabled
      ? '—'
      : s.id === 'speed'
        ? (s.valueAsNumber / 10).toFixed(1) + '×'
        : s.value
  }
  el('hint').textContent = view === 'Surface' ? 'Drag to rotate' : 'Click to add a pulse'
  canvas.style.cursor = view === 'Surface' ? 'grab' : 'crosshair'
  el('play').innerHTML = icon(playing ? 'pause' : 'play')
  el('play').title = playing ? 'Pause' : 'Play'
  el('play').setAttribute('aria-label', el('play').title)
  request()
}
function configure() {
  settings.gap = value('gap')
  mask = plate(settings)
  gpu.configure(mask)
}
function replay() {
  previous = tick = remainder = 0
  configure()
  a.fill(0)
  b.fill(0)
  m.fill(0)
  out.fill(0)
  if (settings.scene === 'Pulse') pulse(a, mask, (width - 1) / 2, (height - 1) / 2)
  gpu.upload(a, m)
  update()
}
async function switchDevice() {
  busy = root.inert = true
  try {
    if (cpu) gpu.upload(a, m)
    else {
      a.set(await gpu.read())
      m.set(await gpu.readFlux())
    }
    cpu = !cpu
  } finally {
    busy = root.inert = false
    previous = 0
    update()
  }
}
for (const btn of root.querySelectorAll<HTMLButtonElement>('nav button'))
  btn.onclick = () => {
    const name = btn.textContent!
    switch (btn.parentElement!.id) {
      case 'scene':
        settings.scene = name as Scene
        replay()
        return
      case 'edge':
        if (settings.absorbing === (name === 'Absorbing')) return
        settings.absorbing = name === 'Absorbing'
        if (cpu) clearExterior(a, m)
        else gpu.clearExterior()
        configure()
        break
      case 'stencil':
        nine = name === 'Nine-point'
        break
      case 'device':
        if (cpu !== (name === 'CPU')) void switchDevice()
        return
      case 'view':
        view = name
        break
    }
    update()
  }
input('speed').oninput = update
input('wavelength').oninput = input('gap').oninput = replay
el('reset').onclick = () => {
  settings = { ...defaults }
  for (const s of root.querySelectorAll('input')) s.value = s.defaultValue
  view = 'Field'
  angle = -0.4
  playing = nine = true
  cpu = false
  replay()
}
el('restart').onclick = replay
el('play').onclick = () => {
  playing = !playing
  previous = 0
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
    return
  }
  const { x, y } = art.point(e.clientX, e.clientY)
  if (x < pad || x >= width - pad || y < pad || y >= height - pad) return
  if (cpu) pulse(a, mask, x, y)
  else gpu.pulse(x, y)
  request()
}
canvas.onpointermove = e => {
  if (!canvas.hasPointerCapture(e.pointerId)) return
  angle += (e.clientX - startX) * 0.008
  startX = e.clientX
  request()
}
new ResizeObserver(request).observe(canvas)
replay()
// Open on an established interference pattern. Replay starts at t = 0.
advance(300)
