import './style.css'
import { imagePicker, panoramaFile } from '../_shared/studies/lighting'
import { palettes, type PaletteName, type Finish } from '../_shared/studies/palettes'
import type { Backdrop, Lighting } from '../_shared/studies/lighting'
import { endpointDistance, limit } from './model'
import { createScene } from './scene'

const icons = {
  reset: '<path d="M3.5 10a8.5 8.5 0 1 1 1.8 7.3M3.5 4.5V10H9"/>',
  sliders:
    '<path d="M3 7h4m4 0h10M3 17h10m4 0h4"/><circle cx="9" cy="7" r="2.2"/><circle cx="15" cy="17" r="2.2"/>',
  camera:
    '<path d="M9 5h6l1.6 2.5H20q2 0 2 2v8q0 2-2 2H4q-2 0-2-2v-8q0-2 2-2h3.4Z"/><circle cx="12" cy="13" r="3.6"/>',
  hide: '<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>',
  show: '<path d="M3 9h6V3m6 0v6h6m0 6h-6v6m-6 0v-6H3"/>',
  play: '<path d="M7 4.5v15l12-7.5Z" fill="currentColor"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="4"/>',
  reverse: '<path d="M4 8h16l-4-4M20 16H4l4 4"/>',
  close: '<path d="M5 5l14 14M19 5 5 19"/>',
  plus: '<path d="M5 12h14M12 5v14"/><circle cx="12" cy="12" r="10.5"/>',
  move: '<circle cx="12" cy="12" r="7"/><ellipse cx="12" cy="12" rx="11" ry="3.5" transform="rotate(-30 12 12)"/>',
}
function icon(name: keyof typeof icons) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`
}
function button(id: keyof typeof icons, label: string) {
  return `<button id="${id}" aria-label="${label}" title="${label}">${icon(id)}</button>`
}
const logo = Array.from(
  { length: 9 },
  (_, i) => `<path d="M ${2 + i * 4} 4 C ${2 + i * 4} 15 ${34 - i * 4} 21 ${34 - i * 4} 32"/>`,
).join('')
const root = document.createElement('main')
root.innerHTML = `
  <canvas aria-label="Minimal surface. Drag to orbit, scroll or pinch to zoom." tabindex="0"></canvas>
  <header>
    <div class="brand"><svg viewBox="0 0 36 36" aria-hidden="true">${logo}
      <ellipse cx="18" cy="4" rx="16" ry="3"/><ellipse cx="18" cy="32" rx="16" ry="3"/>
    </svg>Minimal surfaces</div>
    <div class="tools">
      ${button('reset', 'Reset view (R)')}
      ${button('camera', 'Save image')}
      ${button('hide', 'Hide controls (H)')}
      <button id="settings" aria-expanded="false" aria-controls="options">${icon('sliders')}<span>Display</span></button>
    </div>
  </header>
  <section class="intro">
    <h1>Catenoid<br><i>to</i> helicoid</h1>
    <p>A circle unwinds into a straight line without changing its length.</p>
    <button class="explain">${icon('plus')}The mathematics</button>
    <dl>
      <div><dt><svg viewBox="0 0 28 16"><path d="M2 13Q14 -8 26 13"/></svg>Curve length</dt><dd>2π</dd></div>
      <div><dt><svg viewBox="0 0 28 16"><circle cx="3" cy="8" r="1.6"/><circle cx="25" cy="8" r="1.6"/><path d="M5 8H23" stroke-dasharray="3 3"/></svg>Endpoint distance</dt><dd id="distance"></dd></div>
    </dl>
  </section>
  <section id="options" class="glass" hidden aria-label="Display settings">
    <div class="section-title">Appearance</div>
    <div class="looks"><button id="paper" aria-pressed="true">Light</button><button id="studio" aria-pressed="false">Dark</button></div>
    <div class="swatches">${Object.keys(palettes)
      .map(p => `<button title="${p}" aria-label="${p}" data-palette="${p}"></button>`)
      .join('')}</div>
    <label>Finish<select id="finish"><option value="satin">Satin</option><option value="enamel">Enamel</option><option value="metal">Polished metal</option><option value="matcap">Matcap</option></select></label>
    <label>Backdrop<select id="backdrop"><option value="plain">Plain</option><option value="room">Room</option><option value="panorama">Panorama</option></select></label>
    <label id="blur-row">Blur<input type="range" id="blur" min="0" max="0.7" value="0.08" step="0.01"></label>
    <label>Lighting<select id="lighting"><option value="softboxes">Softboxes</option><option value="panorama">Panorama</option><option value="none">Direct only</option></select></label>
    <label>Rotation<input type="range" id="rotation" min="-180" max="180" value="0"></label>
    ${imagePicker}
    <p class="tip" id="status" role="status" hidden></p>
    <hr>
    <label>Coordinate grid<input type="checkbox" id="grid" checked></label>
    <label>Marked curve<input type="checkbox" id="curve" checked></label>
    <label>Join endpoints<input type="checkbox" id="chord"></label>
    <label>Surface normal<input type="checkbox" id="probe"></label>
    <p class="tip" id="probe-tip" hidden>Drag on the sheet to move the arrow. Change the angle and watch its direction stay fixed.</p>
    <label>Loop animation<input type="checkbox" id="loop"></label>
  </section>
  <div class="hint">${icon('move')}<span>Drag to rotate &nbsp; · &nbsp; Scroll to zoom</span></div>
  <section class="transport glass" aria-label="Deformation controls">
    ${button('play', 'Play (space)')}
    <div class="track">
      <div class="labels"><button id="start">Catenoid</button><button id="end">Helicoid</button></div>
      <input id="angle" type="range" min="0" max="90" value="38" step="0.1" aria-label="Deformation angle in degrees">
      <div class="ticks"></div>
    </div>
    <label class="readout" title="Edit angle in degrees"><i>θ</i> <span>=</span>
      <input id="degrees" aria-label="Angle in degrees" type="number" min="0" max="90" step="0.1">°</label>
    ${button('reverse', 'Reverse direction')}
  </section>
  ${button('show', 'Show controls (H)')}
  <dialog>
    <form method="dialog">${button('close', 'Close')}</form>
    <div class="section-title">Minimal surfaces</div>
    <h2>What stays fixed?</h2>
    <p>Cut the catenoid along a meridian. The edges can now move apart while every curve on the sheet keeps its length.</p>
    <p>Follow the marked curve. At angle <i>θ</i> its radius is cos <i>θ</i> and its height rises by sin <i>θ</i> per radian.</p>
    <div class="equation">γ(u) = (cos θ cos u, cos θ sin u, u sin θ)</div>
    <p>As <i>u</i> runs from −π to π, the speed is always 1. The curve has length 2π, even as its endpoints separate by 2π sin <i>θ</i>.</p>
    <p>The entire surface has the same metric at every angle.</p>
    <div class="equation">ds² = cosh² v (du² + dv²)</div>
    <p>Turn on <b>Surface normal</b> in Display. Pick a point, then scrub the angle. Its normal moves with it but stays parallel to its original direction.</p>
  </dialog>`
document.title = 'Catenoid to helicoid · Minimal surfaces'
document.body.append(root)
const get = <T extends HTMLElement = HTMLElement>(selector: string) =>
  root.querySelector<T>(selector)!
const events = new AbortController()
const scene = createScene(get('canvas'), events.signal, message => {
  get('#status').textContent = message
  get('#status').hidden = !message
})
const slider = get<HTMLInputElement>('#angle'),
  number = get<HTMLInputElement>('#degrees')
const play = get('#play'),
  dialog = get<HTMLDialogElement>('dialog')
const checked = (name: string) => get<HTMLInputElement>('#' + name).checked
const options = get('#options')
let dark = false,
  clean = false
let paletteName: PaletteName = 'Lagoon'
const swatches = root.querySelectorAll<HTMLButtonElement>('[data-palette]')
const value = (id: string) => get<HTMLInputElement>('#' + id).value
for (const button of swatches)
  button.onclick = () => {
    paletteName = button.dataset.palette as PaletteName
    display()
  }

function display() {
  root.classList.toggle('studio', dark)
  root.classList.toggle('clean', clean)
  get('#studio').setAttribute('aria-pressed', String(dark))
  get('#paper').setAttribute('aria-pressed', String(!dark))
  const mode = dark ? 'dark' : 'light'
  const palette = palettes[paletteName][mode]
  for (const button of swatches) {
    const name = button.dataset.palette as PaletteName
    const colors = palettes[name][mode]
    button.style.background = `linear-gradient(125deg,${colors.stops.join(',')})`
    button.style.color = colors.curve
    button.setAttribute('aria-pressed', String(name === paletteName))
  }
  root.style.setProperty('--accent', palette.accent)
  root.style.setProperty('--orange', palette.curve)
  const backdrop = value('backdrop') as Backdrop
  root.classList.toggle('photo', backdrop === 'panorama')
  get('#blur-row').hidden = backdrop !== 'panorama'
  get('#probe-tip').hidden = !checked('probe')
  get('dl').hidden = !checked('curve')
  get<HTMLInputElement>('#chord').disabled = !checked('curve')
  scene.display({
    dark,
    palette,
    backdrop,
    finish: value('finish') as Finish,
    image: panoramaFile(root, backdrop === 'panorama' || value('lighting') === 'panorama'),
    lighting: value('lighting') as Lighting,
    rotation: +value('rotation'),
    blur: +value('blur'),
    grid: checked('grid'),
    curve: checked('curve'),
    probe: checked('probe'),
    hidden: clean,
    chord: checked('curve') && checked('chord'),
  })
}
function menu(open: boolean) {
  options.hidden = !open
  get('#settings').setAttribute('aria-expanded', String(open))
}
function toggleUI() {
  menu(false)
  clean = !clean
  display()
}
get('#settings').onclick = () => menu(options.hidden)
options.oninput = display
get('#paper').onclick = () => {
  dark = false
  display()
}
get('#studio').onclick = () => {
  dark = true
  display()
}
get('#reset').onclick = scene.reset
get('#camera').onclick = scene.save
get('#hide').onclick = get('#show').onclick = toggleUI
root.addEventListener('pointerdown', e => {
  if (!(e.target as Element).closest('#options, #settings')) menu(false)
})
get('.explain').onclick = () => {
  pause()
  dialog.showModal()
}
dialog.onclick = e => {
  const r = dialog.getBoundingClientRect()
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
    dialog.close()
}

// A half cosine gives a smooth stop at both endpoints. Keep time in phase
// coordinates so a pause, reversal or manual scrub never causes a jump.
let phase = 0,
  direction = 1,
  frame = 0,
  last = 0
function draw(degrees: number, editing = false) {
  const angle = (degrees / 90) * limit
  slider.value = String(degrees)
  slider.style.setProperty('--progress', (degrees / 90) * 100 + '%')
  if (!editing) number.value = String(Math.round(degrees * 10) / 10)
  get('#distance').textContent = degrees === 90 ? '2π' : endpointDistance(angle).toFixed(3)
  scene.setAngle(angle)
}
function pause() {
  cancelAnimationFrame(frame)
  frame = last = 0
  play.innerHTML = icon('play')
  play.title = 'Play (space)'
  play.setAttribute('aria-label', play.title)
}
function tick(time: number) {
  if (last) phase += (direction * Math.min(0.1, (time - last) / 1000)) / 9
  last = time
  phase = Math.max(0, Math.min(1, phase))
  draw(45 * (1 - Math.cos(Math.PI * phase)))
  if ((phase === 1 && direction > 0) || (phase === 0 && direction < 0)) {
    direction = phase === 1 ? -1 : 1
    if (!checked('loop')) return pause()
  }
  frame = requestAnimationFrame(tick)
}
function start() {
  if (phase === 1) direction = -1
  if (phase === 0) direction = 1
  play.innerHTML = icon('pause')
  play.title = 'Pause (space)'
  play.setAttribute('aria-label', play.title)
  frame = requestAnimationFrame(tick)
}
function seek(value: number, editing = false) {
  pause()
  const degrees = Math.min(90, Math.max(0, value))
  phase = Math.acos(1 - degrees / 45) / Math.PI
  draw(degrees, editing)
}
play.onclick = () => (frame ? pause() : start())
get('#reverse').onclick = () => {
  direction *= -1
  if (!frame) start()
}
get('#start').onclick = () => seek(0)
get('#end').onclick = () => seek(90)
slider.oninput = () => seek(slider.valueAsNumber)
number.onfocus = () => {
  pause()
  number.select()
}
number.oninput = () => {
  if (Number.isFinite(number.valueAsNumber)) seek(number.valueAsNumber, true)
}
number.onblur = () => seek(slider.valueAsNumber)
number.onkeydown = e => {
  if (e.key === 'Enter') number.blur()
}
document.addEventListener(
  'keydown',
  e => {
    if (dialog.open || e.altKey || e.ctrlKey || e.metaKey) return
    if (e.key === 'Escape') {
      if (clean) toggleUI()
      else menu(false)
    }
    if (e.target === number || e.target instanceof HTMLSelectElement) return
    if (e.key === ' ' && e.target === slider) {
      e.preventDefault()
      if (!e.repeat) play.click()
    }
    if (
      e.key === ' ' &&
      !(e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement)
    ) {
      e.preventDefault()
      if (!e.repeat) play.click()
    }
    if (e.key === 'h') toggleUI()
    if (e.key === 'r') scene.reset()
  },
  { signal: events.signal },
)
display()
seek(slider.valueAsNumber)
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    pause()
    events.abort()
    root.remove()
  })
