import './style.css'
import { mapTrail } from '../../kit/three/trails.ts'
import { chooseTrail, trailPicker } from '../_shared/studies/trailPicker.ts'
import * as T from 'three-study/webgpu'
import { button, icon, rings } from '../_shared/studies/icons.ts'
import { palettes, type PaletteName } from '../_shared/studies/palettes.ts'
import { counts } from '../particles/model.ts'
import { particleRenderer, type Mode as ParticleMode } from '../particles/render.ts'
import { flow } from './flow.ts'
import { clock, dt } from './model.ts'
import license from '../../kit/math/integrate/dop853-license.txt?raw'

document.title = 'Lorenz flow · Steve Trettel'
const root = document.createElement('main')
root.className = 'dark'
type Mode = ParticleMode | 'Trails'
const modes: Mode[] = ['Trails', 'Spheres', 'Points', 'Density']
const slider = (id: string, label: string, min: number, max: number, value: number) =>
  `<label><span><b id="${id}Label">${label}</b><output id="${id}Out"></output></span>
   <input type="range" min="${min}" max="${max}" value="${value}" id="${id}"></label>`
root.innerHTML = `
<canvas id="art" aria-label="Lorenz attractor. Drag to rotate and scroll to zoom."></canvas>
<header><div class="brand">${rings(7, 0)}Steve Trettel</div>
<div class="tools">${button('reset', 'reset', 'Reset study')}${button('mode', 'sun', 'Light mode')}${button('hide', 'expand', 'Hide controls')}
<button id="display" aria-label="Display" aria-expanded="false">${icon('settings')}<span>Display</span></button></div></header>
<section class="intro"><h1>Lorenz<br> <em>flow</em></h1>
<p>Release a cloud of nearby points and watch it stretch and fold between two wings.</p>
<button id="why">${icon('info')}The mathematics</button></section>
<section class="base"><div class="eyebrow">Initial conditions</div>
<nav><button id="wings">Attractor</button><button id="box">Box</button><button id="small">Small cloud</button></nav>
${slider('rho', 'Parameter ρ', 0, 45, 28)}
<button id="settling" aria-pressed="true">Respawn settled particles</button>
<div id="stats"></div></section>
<div class="controls"><nav>${modes.map(m => `<button data-view="${m}">${m}</button>`).join('')}</nav>
${slider('speed', 'Speed', 1, 40, 10)}
<div class="transport">${button('restart', 'reset', 'Replay release')}${button('play', 'pause', 'Pause')}
<button id="step" title="Advance one step" aria-label="Advance one step"><svg viewBox="0 0 24 24"><path d="M5 5L16 12L5 19Z M19 5V19"/></svg></button></div></div>
<aside hidden>${trailPicker}
${slider('paths', 'Visible trails', 0, 5, 2)}
${slider('duration', 'Trail time', 4, 128, 48)}<div>Respawn particles</div>
<button id="escape">Outside the boundary</button>
${slider('radius', 'Radius', 30, 65, 32)}
<button id="settle">When settled</button>
${slider('slow', 'Speed below', 1, 25, 5)}
<p id="policy">Both rules are off. Each particle follows one trajectory.</p>
<div>Display</div>
${slider('count', 'Particles', 0, counts.length - 1, 3)}
${slider('size', 'Width', 1, 40, 2)}
${slider('gain', 'Exposure', 1, 100, 22)}
<button id="tag">Color by release position</button>
<div>Palette</div>
${Object.keys(palettes)
  .map(p => `<button data-palette="${p}"><i></i>${p}</button>`)
  .join('')}
<p>Changing the particle count restarts the release. Drag to rotate. Scroll or pinch to zoom.</p></aside>
${button('show', 'restore', 'Show controls')}
<dialog><form method="dialog">${button('close', 'close', 'Close')}</form>
<h2>The Lorenz equations</h2>
<div class="formula">ẋ = 10(y − x)<br>ẏ = x(ρ − z) − y<br>ż = xy − 8z/3</div>
<p>Each particle follows this vector field independently. Changing ρ bends the paths in flight. Try ρ = 5 and toggle Respawn settled particles to compare a continuous stream with a cloud settling into sinks.</p>
<p>Box starts with uniform samples around (0, 0, 25). Small cloud shrinks the box by a factor of 40. Attractor starts the same box four time units into the flow at the selected ρ. Replay repeats the release at the current ρ.</p>
<p>Trails follow a fixed subset through the last few integration steps and stop at each release. Set their number and length in Display. Spheres are colored by height or initial x coordinate. Points adds light at crossings. Density smooths projected counts. Drag to inspect the folds from the side.</p>
<p>In Display, respawn particles outside a sphere centered at (0, 0, 25) or after their speed stays below a threshold for 0.25 time units. Try radius 32 with ρ = 40, or speed 5 with ρ = 14. Low speed is a visual rule, not a test for convergence.</p>
<p>Each replacement starts from a new sample of the selected box. With respawning on, the picture shows a continuously replenished population. Density includes those new arrivals.</p>
<p>Each WebGPU step uses fourth-order Runge–Kutta with h = 0.005 in single precision. The clock slows after long frame stalls. Chaotic trajectories eventually diverge even with tiny rounding errors.</p>
<p id="probe"></p><details><summary>DOP853 license</summary><pre></pre></details>
</dialog>
<div role="status" id="status">Checking GPU trajectories…</div>`
document.body.append(root)
const get = (id: string) => root.querySelector<HTMLElement>('#' + id)!
const input = (id: string) => get(id) as HTMLInputElement
const canvas = root.querySelector('canvas')!
const panel = root.querySelector('aside')!
const dialog = root.querySelector('dialog')!
dialog.querySelector('pre')!.textContent = license

async function start() {
  const renderer = new T.WebGPURenderer({ canvas, antialias: true, alpha: true })
  await renderer.init()
  if (!('isWebGPUBackend' in renderer.backend)) {
    renderer.dispose()
    throw new Error('This flow needs WebGPU. Open it in a WebGPU-enabled browser.')
  }
  const gpu = flow(renderer)
  const error = await gpu.check()
  get('probe').textContent =
    'GPU check · Maximum absolute coordinate error ' +
    error.toExponential(2) +
    ' against DOP853 for four box samples at t = 0.25 and ρ = 28.'
  const art = particleRenderer(renderer, canvas, gpu.particle, mapTrail(gpu.trails, gpu.project))
  const pose = new T.Quaternion()
  const timer = clock()
  let mode: Mode = 'Trails',
    palette: PaletteName = 'Lagoon',
    release = 'wings'
  let zoom = 1,
    playing = true,
    previous = 0,
    frame = 0,
    ticks = 0,
    tag = false
  let escape = false,
    settle = true
  const picker = chooseTrail(root, update)
  const styles = {
    Trails: { size: 5, gain: 32 },
    Spheres: { size: 5, gain: 1 },
    Points: { size: 2, gain: 34 },
    Density: { size: 5, gain: 27 },
  }
  const count = () => counts[input('count').valueAsNumber]!
  const rho = () => input('rho').valueAsNumber
  function advance(n: number) {
    gpu.advance(n, rho())
    ticks += n
  }
  function restart() {
    previous = ticks = 0
    timer.reset()
    gpu.initialize(count(), release === 'small' ? 0.025 : 1)
    art.setCount(count())
    if (release === 'wings') advance(800)
    request()
  }
  function draw(time: number) {
    frame = 0
    if (playing) {
      if (previous)
        advance(timer.consume((time - previous) / 1000, input('speed').valueAsNumber / 10))
      previous = time
      request()
    }
    const s = styles[mode]
    art.draw(mode, false, s.size, s.gain / 40, pose, zoom)
    get('stats').textContent =
      't = ' +
      (ticks * dt).toFixed(3) +
      '  ·  ' +
      count().toLocaleString('en-US') +
      ' particles' +
      (escape ? ' · Boundary' : '')
    get('status').hidden = true
  }
  function request() {
    if (!frame) frame = requestAnimationFrame(draw)
  }
  function update() {
    const dark = root.classList.contains('dark')
    const p = palettes[palette][dark ? 'dark' : 'light']
    root.style.setProperty('--accent', p.accent)
    art.paint(p, dark)
    const s = styles[mode]
    const paths = Math.min(count(), 64 * 2 ** input('paths').valueAsNumber)
    for (const id of ['paths', 'duration']) input(id).parentElement!.hidden = mode !== 'Trails'
    const style = picker.show(mode === 'Trails')
    if (mode === 'Trails')
      art.trails!.set(style, paths, input('duration').valueAsNumber, s.size / 1000, s.gain / 40)
    input('size').max = mode === 'Points' ? '8' : '40'
    input('size').value = String(s.size)
    input('gain').value = String(s.gain)
    get('escape').setAttribute('aria-pressed', String(escape))
    get('settling').setAttribute('aria-pressed', String(settle))
    get('settle').setAttribute('aria-pressed', String(settle))
    input('radius').parentElement!.hidden = !escape
    input('slow').parentElement!.hidden = !settle
    gpu.boundary.value = escape ? input('radius').valueAsNumber : 0
    gpu.threshold.value = settle ? input('slow').valueAsNumber : 0
    get('policy').textContent =
      escape || settle
        ? [
            escape ? 'Distance from (0, 0, 25) exceeds ' + gpu.boundary.value : '',
            settle ? 'Speed stays below ' + gpu.threshold.value + ' for 0.25 time units' : '',
          ]
            .filter(Boolean)
            .join(' or ') + '. New samples come from the current release box.'
        : 'Both rules are off. Each particle follows one trajectory.'
    get('sizeLabel').textContent =
      mode === 'Spheres' ? 'Radius' : mode === 'Density' ? 'Blur' : 'Width'
    get('gain').parentElement!.hidden = mode === 'Spheres'
    get('tag').hidden = mode !== 'Spheres'
    gpu.initialColor.value = Number(tag)
    get('tag').setAttribute('aria-pressed', String(tag))
    for (const el of root.querySelectorAll('input')) {
      const v = el.valueAsNumber
      el.style.setProperty('--progress', (100 * (v - +el.min)) / (+el.max - +el.min) + '%')
      get(el.id + 'Out').textContent =
        el.id === 'paths'
          ? String(paths)
          : el.id === 'duration'
            ? (v * dt).toFixed(3)
            : el.id === 'speed'
              ? (v / 10).toFixed(1) + '×'
              : el.id === 'count'
                ? count().toLocaleString('en-US')
                : el.id === 'gain'
                  ? (v / 40).toFixed(2)
                  : String(v)
    }
    for (const el of root.querySelectorAll<HTMLButtonElement>(
      '[data-view],[data-palette],.base nav button',
    )) {
      el.setAttribute(
        'aria-pressed',
        String(el.dataset.view === mode || el.dataset.palette === palette || el.id === release),
      )
    }
    get('play').innerHTML = icon(playing ? 'pause' : 'play')
    get('play').title = playing ? 'Pause' : 'Play'
    get('play').setAttribute('aria-label', get('play').title)
    request()
  }
  for (const el of root.querySelectorAll<HTMLButtonElement>(
    '[data-view],[data-palette],.base nav button',
  )) {
    const d = el.dataset
    if (d.palette)
      el.querySelector('i')!.style.background =
        'linear-gradient(90deg,' + palettes[d.palette as PaletteName].dark.stops.join(',') + ')'
    el.onclick = () => {
      if (d.view) mode = d.view as Mode
      else if (d.palette) palette = d.palette as PaletteName
      else {
        release = el.id
        restart()
      }
      update()
    }
  }
  input('paths').oninput = input('duration').oninput = update
  input('count').oninput = () => {
    restart()
    update()
  }
  input('rho').oninput = input('speed').oninput = update
  for (const id of ['size', 'gain'] as const)
    input(id).oninput = () => {
      styles[mode][id] = input(id).valueAsNumber
      update()
    }
  get('escape').onclick = () => {
    escape = !escape
    update()
  }
  get('settling').onclick = get('settle').onclick = () => {
    settle = !settle
    update()
  }
  input('radius').oninput = input('slow').oninput = update
  get('tag').onclick = () => {
    tag = !tag
    update()
  }
  get('restart').onclick = restart
  get('play').onclick = () => {
    playing = !playing
    previous = 0
    update()
  }
  get('step').onclick = () => {
    playing = false
    advance(1)
    update()
  }
  get('reset').onclick = () => {
    for (const el of root.querySelectorAll('input')) el.value = el.defaultValue
    palette = 'Lagoon'
    release = 'wings'
    mode = 'Trails'
    playing = true
    tag = false
    styles.Trails = { size: 5, gain: 32 }
    styles.Points = { size: 2, gain: 34 }
    styles.Spheres = { size: 5, gain: 1 }
    styles.Density = { size: 5, gain: 27 }
    escape = false
    settle = true
    picker.reset()
    home()
    update()
    restart()
  }
  get('mode').onclick = () => {
    const dark = root.classList.toggle('dark')
    get('mode').innerHTML = icon(dark ? 'sun' : 'moon')
    get('mode').title = dark ? 'Light mode' : 'Dark mode'
    get('mode').setAttribute('aria-label', get('mode').title)
    update()
  }
  get('why').onclick = () => root.querySelector('dialog')!.showModal()
  function options(show: boolean) {
    panel.hidden = !show
    get('display').setAttribute('aria-expanded', String(show))
  }
  get('display').onclick = () => options(panel.hidden)
  root.onpointerdown = e => {
    if (!(e.target as Element).closest('aside,#display')) options(false)
  }
  function resize() {
    art.resize(root.classList.contains('clean'))
    request()
  }
  get('show').onclick = get('hide').onclick = () => {
    root.classList.toggle('clean')
    resize()
  }
  function home() {
    pose.setFromEuler(new T.Euler(-1.57, 0.01, 0.06))
    zoom = 1
  }
  const fingers = new Map<number, T.Vector2>()
  function scale(factor: number) {
    zoom = T.MathUtils.clamp(zoom * factor, 0.35, 8)
    request()
  }
  canvas.onwheel = e => {
    e.preventDefault()
    scale(Math.exp(-e.deltaY * 0.001))
  }
  canvas.onpointerdown = e => {
    canvas.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId, new T.Vector2(e.clientX, e.clientY))
  }
  canvas.onlostpointercapture = e => fingers.delete(e.pointerId)
  canvas.onpointermove = e => {
    const a = fingers.get(e.pointerId)
    if (!a) return
    const b = new T.Vector2(e.clientX, e.clientY),
      other = [...fingers.values()].find(p => p !== a)
    if (other) scale(b.distanceTo(other) / Math.max(1, a.distanceTo(other)))
    else
      pose.premultiply(
        new T.Quaternion().setFromEuler(new T.Euler(0.007 * (b.y - a.y), 0.007 * (b.x - a.x), 0)),
      )
    a.copy(b)
    request()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(root)
  home()
  resize()
  update()
  restart()
  if (import.meta.hot)
    import.meta.hot.dispose(() => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      gpu.dispose()
      art.dispose()
      root.remove()
    })
}
start().catch(error => {
  get('status').textContent = error.message
  console.error(error)
})
