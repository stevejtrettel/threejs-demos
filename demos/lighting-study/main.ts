import './style.css'
import { imagePicker, panoramaFile } from '../_shared/studies/lighting'
import { palettes, type PaletteName, type Finish } from '../_shared/studies/palettes'
import type { Lighting } from '../_shared/studies/lighting'
import { createStudio } from './scene'

const root = document.createElement('main')
document.body.append(root)
document.title = 'Light & shadow · Trefoil'
function slider(id: string, label: string, min: number, max: number, initial: number, step = 1) {
  return `<label for="${id}">${label}<output for="${id}"></output></label>
    <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${initial}">`
}
root.innerHTML = `
  <canvas tabindex="0" aria-label="Trefoil sculpture. Drag or use the left and right arrow keys to turn."></canvas>
  <header>
    <div class="eyebrow"><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15"/>
      ${Array.from({ length: 7 }, (_, i) => {
        const x = i * 4 - 12,
          y = Math.sqrt(225 - x * x)
        return `<path d="M${18 + x} ${18 - y}v${2 * y}" transform="rotate(35 18 18)"/>`
      }).join('')}</svg>Rendering studies</div>
    <h1>Light <i>&amp;</i> shadow</h1>
  </header>
  <button id="toggle" aria-controls="panel">Adjust</button>
  <form id="panel" aria-label="Studio controls">
    <div class="row"><strong>Studio</strong><button type="button" id="restore">Reset</button></div>
    <div class="modes"><button type="button" id="light">Light</button><button type="button" id="dark">Dark</button></div>
    <div class="colors">${Object.keys(palettes)
      .map(p => `<button type="button" title="${p}" aria-label="${p}" data-color="${p}"></button>`)
      .join('')}</div>
    <label>Trefoil<select id="finish"><option value="satin">Matte</option><option value="enamel" selected>Enamel</option><option value="metal">Polished metal</option><option value="matcap">Matcap</option></select></label>
    <label>Environment<select id="lighting"><option value="none">Direct only</option><option value="softboxes" selected>Softboxes</option><option value="panorama">Panorama</option></select></label>
    ${imagePicker}
    <p role="status" hidden></p>
    <div id="spin">${slider('rotation', 'Environment turn', -180, 180, 0)}</div>
    <hr>
    <strong>Key light</strong>
    ${slider('direction', 'Direction', -78, 78, -51)}
    ${slider('height', 'Elevation', 8, 82, 20)}
    ${slider('radius', 'Angular radius', 0, 10, 3.8, 0.1)}
    <hr>
    <label>Wall shadows<input id="walls" type="checkbox" checked></label>
    <label>Floor shadows<input id="floor" type="checkbox" checked></label>
    <label title="Render six views from the gold sphere to reflect its surroundings">Gold sphere reflects room<input id="reflect" type="checkbox"></label>
  </form>
  <footer><button id="play" aria-pressed="false"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 3v14l11-7z"/></svg><span>Turntable</span></button>
  <span>Drag to turn the trefoil</span></footer>
`
const get = <T extends HTMLElement = HTMLElement>(selector: string) =>
  root.querySelector<T>(selector)!
const canvas = get<HTMLCanvasElement>('canvas')
const events = new AbortController()
const studio = createStudio(canvas, events.signal, text => {
  get('p').textContent = text
  get('p').hidden = !text
})
let dark = false,
  name: PaletteName = 'Lagoon',
  running = false
const field = (id: string) => get<HTMLInputElement>('#' + id)
const colors = root.querySelectorAll<HTMLButtonElement>('[data-color]')
function apply() {
  root.classList.toggle('night', dark)
  const mode = dark ? 'dark' : 'light'
  const palette = palettes[name][mode]
  root.style.setProperty('--accent', palette.accent)
  get('#light').setAttribute('aria-pressed', String(!dark))
  get('#dark').setAttribute('aria-pressed', String(dark))
  for (const button of colors) {
    const label = button.dataset.color as PaletteName
    button.style.background = `linear-gradient(120deg,${palettes[label][mode].stops.join(',')})`
    button.setAttribute('aria-pressed', String(name === label))
  }
  for (const readout of root.querySelectorAll('output')) {
    readout.value = field(readout.htmlFor[0]!).value + '°'
  }
  const lighting = field('lighting').value as Lighting
  get('#spin').hidden = lighting === 'none'
  studio.apply({
    palette,
    dark,
    lighting,
    image: panoramaFile(root, lighting === 'panorama'),
    finish: field('finish').value as Finish,
    direction: +field('direction').value,
    height: +field('height').value,
    rotation: +field('rotation').value,
    radius: +field('radius').value,
    walls: field('walls').checked,
    floor: field('floor').checked,
    reflect: field('reflect').checked,
  })
}
for (const b of colors)
  b.onclick = () => {
    name = b.dataset.color as PaletteName
    apply()
  }
get('#light').onclick = () => {
  dark = false
  apply()
}
get('#dark').onclick = () => {
  dark = true
  apply()
}
get('form').oninput = apply
get('#restore').onclick = () => {
  get<HTMLFormElement>('form').reset()
  dark = false
  name = 'Lagoon'
  play(false)
  studio.reset()
  apply()
}
function toggle(open: boolean) {
  get('#toggle').setAttribute('aria-expanded', String(open))
  get('#toggle').textContent = open ? 'Close' : 'Adjust'
  root.classList.toggle('open', open)
}
toggle(false)
get('#toggle').onclick = () => toggle(!root.classList.contains('open'))
function play(value: boolean) {
  running = value
  studio.play(value)
  get('#play').setAttribute('aria-pressed', String(value))
  get('#play path').setAttribute('d', value ? 'M4 3h4v14H4zM12 3h4v14h-4z' : 'M5 3v14l11-7z')
}
get('#play').onclick = () => play(!running)
let x = 0
canvas.onpointerdown = e => {
  toggle(false)
  play(false)
  canvas.setPointerCapture(e.pointerId)
  x = e.clientX
}
canvas.onpointermove = e => {
  if (!canvas.hasPointerCapture(e.pointerId)) return
  studio.turn((e.clientX - x) * 0.01)
  x = e.clientX
}
canvas.onkeydown = e => {
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
    studio.turn(e.key === 'ArrowRight' ? 0.1 : -0.1)
  if (e.key === ' ') play(!running)
}
document.addEventListener(
  'keydown',
  e => {
    if (e.key === 'Escape') toggle(false)
  },
  { signal: events.signal },
)
apply()
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    events.abort()
    root.remove()
  })
