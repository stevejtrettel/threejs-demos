import './style.css'
import { frameEdits } from 'kit/interactive'
import { study, type Settings } from './model.ts'

document.title = 'A field and a sensor · Steve Trettel'
const root = document.createElement('main')
root.innerHTML = `
<header>
 <div><small>ELLIPTIC EQUATIONS &nbsp; / &nbsp; UNIT SQUARE</small><h1>A field and a <i>sensor</i></h1></div>
 <p>Drag the sensor across a steady temperature field. Where does increasing conductivity have the greatest effect on the reading?</p>
</header>
<section>
 <figure>
  <figcaption>Temperature <i>u(x, y)</i></figcaption>
  <div class="square">
   <canvas width="512" height="512" aria-label="Temperature on the unit square with zero boundary values"></canvas>
   <div id="guide"></div><div id="pin"></div>
  </div>
  <div class="legend">0 <span></span> <output id="max"></output></div>
 </figure>
 <article>
  <h2>Horizontal section <i id="height"></i></h2>
  <svg viewBox="0 0 480 154" role="img" aria-label="Horizontal temperature profile through the sensor">
   <path d="M26 12V130H454M26 71H454" stroke="#d3dad2" fill="none"/>
   <path id="area" fill="#e1ede6"/><path id="curve" stroke="#116e6c" stroke-width="2.6" fill="none"/>
   <line id="drop" y2="130" stroke="#bb4824" stroke-dasharray="4 3"/>
   <circle id="dot" r="6" fill="#ed5320" stroke="#fff" stroke-width="2"/>
   <text x="26" y="148">0</text><text x="240" y="148">x</text><text x="454" y="148">1</text>
  </svg>
  <div class="reading"><b>Sensor</b><output id="point"></output><output id="value"></output></div>
  <div class="row"><label for="x">x</label><input type="range" id="x" min="0" max="1" step=".001" value=".33">
   <label for="y">y</label><input type="range" id="y" min="0" max="1" step=".001" value=".72"></div>
  <div class="row"><label for="contrast">Conductivity <i>κ = 1 + ax</i></label>
   <input type="range" id="contrast" min="0" max="5" step=".1" value="2"><output id="a"></output></div>
  <div class="row"><label for="strength">Source strength</label>
   <input type="range" id="strength" min=".25" max="2" step=".05" value="1"><output id="s"></output></div>
  <div class="row"><label for="mesh">Intervals</label><select id="mesh"><option>8</option><option>16</option><option>32</option><option selected>64</option><option>128</option></select>
   <button id="center">Center sensor</button></div>
  <div class="action"><button id="compare">Compare ∂u / ∂a</button><span id="result" role="status"></span></div>
 </article>
</section>
<footer><span id="method"></span><span id="counts"></span></footer>
<details><summary>What changes when I move the sensor?</summary>
<p>We solve −div(κ ∇u) = 2π² s sin(πx) sin(πy), with u = 0 on the boundary. At a = 0 the exact continuum center is s. The discrete center converges to it as the mesh is refined. The color scale follows the maximum nodal value.</p>
<p>Probe motion samples the bilinear reconstruction. Changing s uses the prepared solver again. Changing a or the mesh prepares a new operator. Comparing derivatives runs two more solves at the current settings. A forward solve changes the whole field. An adjoint solve transfers the point reading back to the load.</p>
<p id="spatial"></p><p id="batches"></p>
</details>`
document.body.append(root)

const el = (id: string) => document.getElementById(id)!
const input = (id: string) => root.querySelector<HTMLInputElement>('#' + id)!
const num = (id: string) => input(id).valueAsNumber
const canvas = root.querySelector('canvas')!
const context = canvas.getContext('2d')!
const mesh = root.querySelector('select')!
const attr = (id: string, name: string, x: number) => el(id).setAttribute(name, String(x))
const run = study({
  intervals: Number(mesh.value),
  contrast: num('contrast'),
  strength: num('strength'),
})
let field = run.current
let maximum = 1

function paint() {
  maximum = 0
  for (const v of field.u.coefficients()) maximum = Math.max(maximum, v)
  el('max').textContent = maximum.toFixed(4)
  const size = canvas.width,
    image = context.createImageData(size, size)
  const ramp = [
    [13, 45, 61],
    [18, 94, 112],
    [45, 151, 143],
    [149, 202, 152],
    [255, 232, 150],
  ]
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const v = field.read.evaluate([i / (size - 1), 1 - j / (size - 1)]) / maximum
      const t = Math.min(4, v * 4),
        k = Math.min(3, Math.floor(t)),
        a = t - k
      const line =
        v > 0.02 && v < 0.98 ? Math.max(0, 1 - 22 * Math.abs(12 * v - Math.round(12 * v))) : 0
      const p = 4 * (j * size + i)
      for (let c = 0; c < 3; c++) {
        const color = (1 - a) * ramp[k]![c]! + a * ramp[k + 1]![c]!
        image.data[p + c] = color + (255 - color) * line * 0.42
      }
      image.data[p + 3] = 255
    }
  context.putImageData(image, 0, 0)
}

function counts() {
  const { method, residual, iterations } = field.report
  el('method').textContent =
    (method === 'sine' ? 'Sine inverse' : 'Sine CG · ' + iterations + ' iterations') +
    '   ·   Relative residual ' +
    residual.toExponential(2)
  el('counts').textContent = 'Preparations ' + run.preparations + '   ·   Solves ' + run.solves
}

let sectionHeight: number | undefined
function probe() {
  const x = num('x'),
    y = num('y'),
    n = run.intervals
  const { value, dx, dy } = field.read.probe([x, y])
  el('height').textContent = 'y = ' + y.toFixed(3)
  el('point').textContent = '(' + x.toFixed(3) + ', ' + y.toFixed(3) + ')'
  el('value').textContent = 'u = ' + value.toFixed(6)
  el('guide').style.top = el('pin').style.top = 100 * (1 - y) + '%'
  el('pin').style.left = 100 * x + '%'
  const X = (x: number) => 26 + 428 * x
  const Y = (v: number) => 130 - (116 * v) / maximum
  if (sectionHeight !== y) {
    sectionHeight = y
    let d = ''
    for (let i = 0; i <= n; i++)
      d += (i ? 'L' : 'M') + X(i / n) + ' ' + Y(field.read.evaluate([i / n, y]))
    el('curve').setAttribute('d', d)
    el('area').setAttribute('d', d + 'Z')
  }
  attr('dot', 'cx', X(x))
  attr('dot', 'cy', Y(value))
  attr('drop', 'x1', X(x))
  attr('drop', 'x2', X(x))
  attr('drop', 'y1', Y(value))
  const partial = (v: number | undefined) =>
    v === undefined ? 'unspecified on grid line' : v.toFixed(6)
  el('spatial').textContent =
    'Spatial derivatives at this sensor   ∂u/∂x = ' + partial(dx) + '   ·   ∂u/∂y = ' + partial(dy)
  el('result').textContent = 'Two solves compare the forward and adjoint derivatives.'
}

function display() {
  el('a').textContent = 'a = ' + num('contrast').toFixed(1)
  el('s').textContent = 's = ' + num('strength').toFixed(2)
  paint()
  sectionHeight = undefined
  probe()
  counts()
}

let edits = 0,
  updates = 0,
  paints = 1
const frames = frameEdits<Settings>(window, (changes, count) => {
  const next = run.update(changes)
  if (field !== next) {
    field = next
    display()
    paints++
  } else probe()
  edits += count
  updates++
  el('batches').textContent =
    'Edits ' + edits + ' · Updates ' + updates + ' · Field images ' + paints
})
const moveProbe = () => frames.edit({})
mesh.onchange = () => frames.edit({ intervals: Number(mesh.value) })
input('contrast').oninput = () => frames.edit({ contrast: num('contrast') })
input('strength').oninput = () => frames.edit({ strength: num('strength') })
input('x').oninput = input('y').oninput = moveProbe
el('center').onclick = () => {
  input('x').value = input('y').value = '.5'
  moveProbe()
}
el('compare').onclick = () => {
  frames.flush()
  const { forward, adjoint } = field.sensitivity([num('x'), num('y')])
  el('result').textContent =
    'Forward ' +
    forward.toFixed(8) +
    ' · Adjoint ' +
    adjoint.toFixed(8) +
    ' · Gap ' +
    Math.abs(forward - adjoint).toExponential(1)
  counts()
}
function move(event: PointerEvent) {
  const r = canvas.getBoundingClientRect()
  input('x').valueAsNumber = (event.clientX - r.left) / r.width
  input('y').valueAsNumber = 1 - (event.clientY - r.top) / r.height
  moveProbe()
}
canvas.onpointerdown = e => {
  canvas.setPointerCapture(e.pointerId)
  move(e)
}
canvas.onpointermove = e => {
  if (canvas.hasPointerCapture(e.pointerId)) move(e)
}
display()
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    frames.dispose()
    root.remove()
  })
