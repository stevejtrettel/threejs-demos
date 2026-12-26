import './style.css'
import { palettes, type PaletteName } from '../_shared/studies/palettes'

export function view() {
  const root = document.createElement('main')
  root.innerHTML = `
    <header>
      <div>HOPF FIBRATION</div>
      <h1>Linked circles</h1>
    </header>
    <button id="adjust" aria-expanded="false" aria-controls="controls">Studio&nbsp; +</button>
    <aside id="controls" hidden>
      <div class="modes"><button id="day">Light</button><button id="night">Dark</button></div>
      <div class="paints">${Object.keys(palettes)
        .map(name => `<button data-paint="${name}" title="${name}" aria-label="${name}"></button>`)
        .join('')}</div>
      <label>Indirect light<select id="gi">
        <option value="direct">Direct only</option>
        <option value="grid">48 probes</option>
        <option value="ssgi" selected>Screen space</option>
        <option value="bounce">Bounce only ×3</option>
      </select></label>
      <label>Floor reflection<input id="reflect" type="checkbox" checked></label>
      <label>Fiber angle <output for="eta"></output></label>
      <input type="range" id="eta" min="18" max="66" value="45" aria-label="Fiber angle in degrees">
      <hr>
      <label>Focal length <output for="lens"></output></label>
      <input type="range" id="lens" min="24" max="105" value="52" aria-label="Focal length in mm">
      <label>Depth of field<input id="dof" type="checkbox"></label>
      <label>Focus offset <output for="focus"></output></label>
      <input type="range" id="focus" min="-2.5" max="2.5" step=".05" value="-1.3" aria-label="Focus offset in scene units">
      <label>Exposure <output for="ev"></output></label>
      <input type="range" id="ev" min="-2" max="2" value="-.3" step=".1" aria-label="Exposure compensation in stops">
      <p>Drag to orbit. Change focal length to move the camera while keeping the center framed.</p>
      <button id="reset">Reset view</button>
    </aside>
    <footer><button id="play" aria-pressed="false">▷ &nbsp; Orbit</button><span id="info"></span></footer>
    <div id="status" role="status">Preparing the studio…</div>`
  document.body.append(root)
  const get = (id: string) => root.querySelector<HTMLElement>('#' + id)!
  const input = (id: string) => get(id) as HTMLInputElement
  const choices = root.querySelectorAll<HTMLButtonElement>('[data-paint]')
  let dark = true,
    name: PaletteName = 'Lagoon'
  const mode = () => (dark ? 'dark' : 'light')
  const state = () => ({
    palette: palettes[name][mode()],
    dark,
    mode: input('gi').value,
    reflect: input('reflect').checked,
    blur: input('dof').checked,
    lens: +input('lens').value,
    focus: +input('focus').value,
    ev: +input('ev').value,
    eta: +input('eta').value,
  })
  function refresh() {
    const s = state()
    root.classList.toggle('day', !dark)
    get('day').setAttribute('aria-pressed', String(!dark))
    get('night').setAttribute('aria-pressed', String(dark))
    for (const b of choices) {
      const key = b.dataset.paint as PaletteName
      b.style.background = `linear-gradient(135deg,${palettes[key][mode()].stops.join(',')})`
      b.setAttribute('aria-pressed', String(name === key))
    }
    for (const o of root.querySelectorAll('output')) {
      const id = o.htmlFor[0]
      o.value = input(id!).value + ({ lens: ' mm', ev: ' EV', eta: '°', focus: '' }[id!] ?? '')
    }
    input('focus').disabled = !s.blur
  }
  const show = (open: boolean) => {
    get('controls').hidden = !open
    get('adjust').setAttribute('aria-expanded', String(open))
    get('adjust').textContent = open ? 'Close  ×' : 'Studio  +'
  }
  get('adjust').onclick = () => show(get('controls').hidden)
  function bind(change: () => void) {
    const update = () => {
      refresh()
      change()
    }
    for (const b of choices)
      b.onclick = () => {
        name = b.dataset.paint as PaletteName
        update()
      }
    get('day').onclick = () => {
      dark = false
      update()
    }
    get('night').onclick = () => {
      dark = true
      update()
    }
    get('controls').oninput = update
  }
  refresh()
  return { root, state, get, show, bind }
}
