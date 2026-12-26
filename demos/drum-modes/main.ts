import { lab, tabs, slider } from '../_shared/studies/lab.ts'
import { shape, count, n, pluck, type Spectrum } from './model.ts'

const page = lab({
  title: 'Hearing <em>shape</em>',
  description:
    'Carve a new boundary into a drum. Find its standing waves, trace their silent lines, or strike many modes at once.',
  sidebar:
    tabs('shape', 'Membrane', ['Disk', 'Square', 'L', 'Hole']) +
    tabs('style', 'View', ['Modes', 'Sand', 'Strike']) +
    tabs('tool', 'Gesture', ['Strike', 'Cut', 'Fill']),
  controls:
    slider('mode', 'Mode', 1, count, 7) +
    slider('terms', 'Terms', 1, count, count) +
    slider('speed', 'Speed', 0.05, 1, 0.32, 0.01),
  hint: 'Click the membrane to strike',
  math: `<h2>The shape of a note</h2><div class="formula">−Δφⱼ = λⱼ φⱼ &nbsp; with φⱼ = 0 on the rim<br>u(t) = Σ ⟨b, φⱼ⟩ cos(√λⱼ t) φⱼ</div>
  <p>Removing grid sites pins them to zero. A worker factors the five-point Dirichlet matrix on the remaining sites and uses block inverse iteration to find its lowest modes. The square has unit side. The reported residual is relative to the discrete eigenvalue. Repeated frequencies can have many equally valid bases.</p>
  <p>Modes shows a signed standing wave with its interior zeros in ivory. Sand is a Chladni-style illustration of small amplitude, using fixed grains weighted by proximity to a node. The model is a stretched membrane, without plate bending or grain dynamics.</p>
  <p>Strike projects a Gaussian displacement b onto the first twelve modes. The bars show signed coefficients, gold for positive and blue for negative. Reduce Terms to see how much each additional mode contributes.</p>`,
})
const { canvas, el, input, value } = page
const ctx = canvas.getContext('2d')!,
  scale = 10,
  W = n * scale
canvas.width = W
canvas.height = W + 64
canvas.style.aspectRatio = W + '/' + (W + 64)
canvas.style.height = '100%'
canvas.style.width = 'auto'
canvas.style.margin = 'auto'
const image = ctx.createImageData(W, W)
let mask = shape(0),
  preset = 0,
  view = 0,
  tool = 0,
  time = 0,
  editing = false
let basis: Spectrum = [],
  coeff: number[] = [],
  worker: Worker | undefined
const field = new Float64Array(n * n)
function strike(x: number, y: number) {
  coeff = pluck(basis, x, y)
  time = 0
  page.invalidate()
}
function solve() {
  worker?.terminate()
  basis = []
  page.invalidate()
  if (!mask.some(Boolean)) {
    el('stats').textContent = 'Fill to add material'
    return
  }
  el('stats').textContent = 'Finding modes…'
  worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  worker.postMessage(mask)
  worker.onerror = () => {
    el('stats').textContent = 'Mode calculation failed'
  }
  worker.onmessage = (e: MessageEvent<Spectrum>) => {
    basis = e.data
    worker?.terminate()
    for (const id of ['mode', 'terms']) {
      input(id).max = String(basis.length)
      page.output(id)
    }
    const peak = basis[0]!.field.reduce(
      (best, x, i, a) => (Math.abs(x) > Math.abs(a[best]!) ? i : best),
      0,
    )
    strike(peak % n, Math.floor(peak / n))
  }
}
function setView(k: number) {
  view = k
  time = 0
  page.select('style', k)
  input('mode').disabled = k === 2
  input('terms').disabled = k !== 2
  input('speed').disabled = k === 1
}
page.bind('shape', k => {
  preset = k
  mask = shape(k)
  solve()
})
page.bind('tool', k => {
  tool = k
  el('hint').textContent = [
    'Click the membrane to strike',
    'Drag to remove material',
    'Drag to add material',
  ][k]!
})
page.bind('style', setView)
el('reset').onclick = () => {
  mask = shape(preset)
  page.select('shape', preset)
  time = 0
  solve()
}
function gesture(e: PointerEvent) {
  const box = canvas.getBoundingClientRect()
  const x = ((e.clientX - box.left) / box.width) * n - 0.5,
    y = (((e.clientY - box.top) / box.height) * (W + 64)) / scale - 0.5
  if (tool === 0) {
    if (x >= -0.5 && x < n - 0.5 && mask[Math.round(y) * n + Math.round(x)] && basis.length) {
      setView(2)
      strike(x, y)
    }
    return
  }
  if (!editing) {
    editing = true
    worker?.terminate()
    basis = []
    el('stats').textContent = 'Editing'
    page.select('shape', -1)
  }
  for (let i = 0; i < mask.length; i++)
    if (((i % n) - x) ** 2 + (Math.floor(i / n) - y) ** 2 < 12) mask[i] = Number(tool === 2)
  page.invalidate()
}
canvas.onpointerdown = e => {
  canvas.setPointerCapture(e.pointerId)
  gesture(e)
}
canvas.onpointermove = e => {
  if (canvas.hasPointerCapture(e.pointerId)) gesture(e)
}
canvas.onlostpointercapture = () => {
  if (editing) {
    editing = false
    solve()
  }
}
const at = (x: number, y: number) => (x < 0 || x >= n ? 0 : (field[y * n + x] ?? 0))
function raster(amplitude: number) {
  const data = image.data
  let seed = 15
  for (let j = 0; j < W; j++) {
    const y = (j + 0.5) / scale - 0.5,
      b = Math.floor(y),
      v = y - b
    for (let i = 0; i < W; i++) {
      const x = (i + 0.5) / scale - 0.5,
        a = Math.floor(x),
        u = x - a,
        k = 4 * (j * W + i)
      data[k + 3] = 0
      if (!mask[Math.round(y) * n + Math.round(x)]) continue
      const l = at(a, b),
        r = at(a + 1, b),
        p = at(a, b + 1),
        q = at(a + 1, b + 1)
      const f = (l * (1 - u) + r * u) * (1 - v) + (p * (1 - u) + q * u) * v
      const slope = Math.hypot((r - l) * (1 - v) + (q - p) * v, (p - l) * (1 - u) + (q - r) * u)
      const d = Math.abs(f) / Math.max(0.0001, slope)
      const crosses = Math.min(l, r, p, q) < 0 && Math.max(l, r, p, q) > 0
      const noise = (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32
      const line = !basis.length
        ? 0
        : view === 1
          ? Number(noise < 0.72 * Math.exp(-2.5 * d * d)) * (0.6 + 0.4 * noise)
          : crosses && view !== 2
            ? Math.max(0, 1 - 7 * d)
            : 0
      const s = f * amplitude,
        t = view === 1 ? 0 : Math.sqrt(Math.min(1, Math.abs(s)))
      data[k] = 10 + t * (s > 0 ? 241 : 19) + 245 * line
      data[k + 1] = 22 + t * (s > 0 ? 129 : 177) + 209 * line
      data[k + 2] = 41 + t * (s > 0 ? 24 : 189) + 134 * line
      data[k + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
}
setView(0)
solve()
page.start(dt => {
  time += dt * value('speed')
  ctx.clearRect(0, 0, W, W + 64)
  field.fill(0)
  if (!basis.length) {
    raster(0)
    return
  }
  const index = value('mode') - 1,
    mode = basis[index]!
  const weights = basis.map(({ lambda }, j) =>
    view === 2
      ? j < value('terms')
        ? coeff[j]! * Math.cos(time * Math.sqrt(lambda))
        : 0
      : Number(j === index),
  )
  let norm = 0
  for (let j = 0; j < basis.length; j++) {
    const a = basis[j]!.field
    norm +=
      Math.abs(view === 2 ? coeff[j]! : weights[j]!) *
      a.reduce((s, x) => Math.max(s, Math.abs(x)), 0)
    if (weights[j]) for (let k = 0; k < a.length; k++) field[k] = field[k]! + weights[j]! * a[k]!
  }
  const denom = Math.max(norm * (view === 2 ? 0.45 : 1), 1e-10)
  for (let i = 0; i < field.length; i++) field[i] = field[i]! / denom
  raster(view === 0 ? Math.cos(time * Math.sqrt(mode.lambda)) : 1)
  const peak = Math.max(...coeff.map(Math.abs), 1e-10)
  basis.forEach(({ lambda }, j) => {
    const h = view === 2 ? coeff[j]! / peak : Math.sqrt(lambda / basis.at(-1)!.lambda)
    ctx.fillStyle =
      view === 2 ? (h > 0 ? '#ffb558' : '#47c4ed') : j === index ? '#ffb558' : '#6ca9c6'
    ctx.globalAlpha = view === 2 && j >= value('terms') ? 0.16 : 1
    ctx.fillRect(
      (j * W) / count + 3,
      W + (view === 2 ? 34 : 60),
      W / count - 6,
      -h * (view === 2 ? 26 : 46),
    )
  })
  ctx.globalAlpha = 1
  el('stats').textContent =
    view === 2
      ? value('terms') + ' modes'
      : 'λ = ' + mode.lambda.toFixed(2) + ' · residual ' + mode.error.toExponential(1)
})
