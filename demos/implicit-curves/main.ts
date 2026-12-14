import * as T from 'three-study/webgpu'
import { lab, tabs, slider } from '../_shared/studies/lab.ts'
import { resize, webgpu } from '../_shared/studies/field.ts'
import { names, radii, equations, polynomial, local, slice, intersections } from './model.ts'
import { critical, land } from '../ray-map/model.ts'
import { ink } from './shader.ts'
import './style.css'
const page = lab({
  title: 'Plane <em>curves</em>',
  description:
    'One equation, two ways to see it. Compare the turquoise shader stroke with gold roots computed on individual slices.',
  sidebar:
    tabs('family', 'Equation', names) +
    tabs('mode', 'Inspection', ['Ink', 'Slice', 'Samples']) +
    tabs('stroke', 'Stroke method', ['Roots', 'Gradient', 'Split']) +
    '<div><a href="../ray-map/">Ray map ↗</a> &nbsp; <a href="../find-curve/">Find a curve ↗</a></div>',
  controls:
    slider('a', 'Shape a', 0.55, 1.32, 1, 0.001) +
    slider('width', 'Stroke', 0.8, 6, 2.2, 0.1) +
    slider('zoom', 'Zoom', -1, 8, 0, 0.01),
  hint: 'Drag to pan · scroll to zoom',
  math: `<h2>How far is the zero set?</h2>
  <p>Roots stores up to four solutions on each row and column of a fine lattice. The shader measures distance to nearby samples. Known singular points are supplied separately. Split puts Gradient on the left and Roots on the right.</p>
  <p>At a regular point, |F| / ‖∇F‖ estimates distance to the curve by solving the linearized equation in the normal direction. The shader converts that distance to pixels. At a singularity the gradient vanishes and this estimate can give the wrong thickness or even an extra tail.</p>
  <p>Slice solves F(x,y₀) = 0 in double precision by partitioning at the derivative roots. Drag vertically to move the slice. Double-click to return to y = 0. Samples repeats this on vertical and horizontal lines. The caustic also has white dots from the independent ray map.</p>
  <p>The deltoid is the image of the critical circle. For Cassini ovals a = 1 joins two loops at a node. The cubic has a node below 1, a cusp at 1 and an isolated point above 1. Sampling can miss a tiny or isolated component. Neither view certifies completeness.</p>
  <p>Zoom shifts and rescales the polynomial in double precision before sending the coefficients to WebGPU. Play animates a. Restart restores the original framing and a = 1.</p>`,
})
const { canvas, el, value, input } = page
const overlay = document.createElement('canvas'),
  ctx = overlay.getContext('2d')!
overlay.className = 'annotate'
overlay.setAttribute('aria-hidden', 'true')
const formula = document.createElement('div')
formula.className = 'equation'
canvas.after(overlay, formula)
const renderer = await webgpu(canvas, page.status)
const scene = new T.Scene(),
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 4),
  shader = ink()
camera.position.z = 2
scene.add(new T.Mesh(new T.PlaneGeometry(2, 2), shader.mat))
let kind = 0,
  mode = 0,
  cx = 0,
  cy = 0,
  row = 0,
  direction = 1
const radius = () => radii[kind]! / 2 ** value('zoom')
function reset() {
  cx = cy = row = 0
  direction = 1
  input('a').value = '1'
  input('zoom').value = '0'
  formula.textContent = equations[kind]!
  page.toggle(false)
}
page.bind('family', (i) => {
  kind = i
  input('a').max = i === 0 ? '1.08' : '1.32'
  reset()
  inspect(mode)
})
input('a').max = '1.08'
function inspect(i: number) {
  mode = i
  row = cy
  el('hint').textContent =
    i === 1
      ? 'Drag the slice · double-click for y = 0'
      : i === 2
        ? 'Gold · roots' + (kind === 0 ? '   White · rays' : '')
        : 'Drag to pan · scroll to zoom'
}
page.bind('mode', inspect)
page.bind('stroke', (i) => (shader.method.value = i))
el('reset').onclick = reset
input('a').oninput = () => page.toggle(false)
canvas.onwheel = (e) => {
  e.preventDefault()
  const box = canvas.getBoundingClientRect(),
    before = radius()
  input('zoom').value = String(
    value('zoom') - Math.sign(e.deltaY) * Math.min(0.4, Math.abs(e.deltaY) * 0.005),
  )
  const delta = before - radius()
  cx += delta * ((2 * (e.clientX - box.left)) / box.width - 1)
  cy += delta * (1 - (2 * (e.clientY - box.top)) / box.height)
  page.invalidate()
}
let lastX = 0,
  lastY = 0
function drag(e: PointerEvent) {
  const box = canvas.getBoundingClientRect(),
    scale = (radius() * 2) / box.width
  if (mode === 1) row = cy + radius() - (e.clientY - box.top) * scale
  else {
    cx -= (e.clientX - lastX) * scale
    cy += (e.clientY - lastY) * scale
  }
  lastX = e.clientX
  lastY = e.clientY
  page.invalidate()
}
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId)
  lastX = e.clientX
  lastY = e.clientY
  drag(e)
}
canvas.onpointermove = (e) => {
  if (canvas.hasPointerCapture(e.pointerId)) drag(e)
}
canvas.ondblclick = () => {
  if (mode === 1) {
    cy = row = 0
    page.invalidate()
  } else reset()
}
reset()
const query = new URLSearchParams(location.search)
if (query.has('focus')) input('a').value = query.get('focus')!
if (query.has('height') && Number.isFinite(Number(query.get('height')))) {
  inspect(1)
  page.select('mode', 1)
  row = Number(query.get('height'))
}
let shape = 1,
  lastKey = ''
page.start((dt) => {
  if (!dt) shape = value('a')
  else {
    shape += dt * direction * 0.14
    if (shape >= +input('a').max || shape <= 0.55) direction *= -1
    shape = Math.max(0.55, Math.min(+input('a').max, shape))
    input('a').value = String(shape)
  }
  const a = value('a'),
    r = radius(),
    size = canvas.clientWidth
  page.root.querySelector('a')!.href = '../ray-map/' + (kind === 0 ? '?focus=' + Math.min(1.08, a) : '')
  const terms = polynomial(kind, a),
    coeff = local(terms, cx, cy, r)
  const step = 2 ** Math.round(Math.log2(r / 5))
  page.output(
    'zoom',
    2 ** value('zoom') >= 10
      ? (2 ** value('zoom')).toFixed(0) + '×'
      : (2 ** value('zoom')).toFixed(2) + '×',
  )
  page.output('a', a.toFixed(3))
  resize(renderer)
  const n = Math.max(2, Math.min(4096, 2 * size))
  const key = [kind, a, cx, cy, r, n].join('/')
  if (lastKey !== key) {
    shader.upload(intersections(terms, cx, cy, r, n), n)
    shader.singular.forEach((u, i) => {
      const point =
        kind === 0
          ? land(critical((i * 2 * Math.PI) / 3, a), a)
          : kind === 2 || a === 1
            ? { x: 0, y: 0 }
            : null
      if (point) u.value.set((point.x - cx) / r, (point.y - cy) / r)
      else u.value.set(100, 100)
    })
    lastKey = key
  }
  shader.coeff.forEach((k, i) => (k.value = coeff[i]!))
  shader.origin.value.set(cx, cy)
  shader.radius.value = r
  shader.spacing.value = step
  shader.pixels.value = size
  shader.width.value = value('width')
  renderer.render(scene, camera)
  if (overlay.width !== canvas.width) overlay.width = overlay.height = canvas.width
  const unit = overlay.width / size
  ctx.setTransform(unit, 0, 0, unit, 0, 0)
  ctx.clearRect(0, 0, size, size)
  if (shader.method.value === 2) {
    ctx.fillStyle = '#ffca8599'
    ctx.fillRect(size / 2, 0, 1, size)
  }
  const X = (x: number) => ((1 + (x - cx) / r) * size) / 2,
    Y = (y: number) => ((1 - (y - cy) / r) * size) / 2
  function dot(x: number, y: number, s: number) {
    ctx.beginPath()
    ctx.arc(X(x), Y(y), s, 0, Math.PI * 2)
    ctx.fill()
  }
  const status = el('stats')
  status.textContent = shader.grid.value ? 'Grid ' + Number(step.toPrecision(4)) : ''
  if (shader.axes.value) {
    ctx.font = '11px system-ui'
    ctx.fillStyle = '#94abbe'
    const tick = 2 * step
    for (let i = Math.ceil((cx - r) / tick); i * tick < cx + r; i++) {
      if (i)
        ctx.fillText(
          String(Number((i * tick).toFixed(5))),
          X(i * tick) + 3,
          Math.min(size - 6, Math.max(14, Y(0) + 14)),
        )
    }
    for (let i = Math.ceil((cy - r) / tick); i * tick < cy + r; i++) {
      if (i)
        ctx.fillText(
          String(Number((i * tick).toFixed(5))),
          Math.min(size - 40, Math.max(5, X(0) + 4)),
          Y(i * tick) - 4,
        )
    }
  }
  ctx.fillStyle = '#ffc47a'
  if (mode === 1) {
    row = Math.max(cy - r, Math.min(cy + r, row))
    const xs = slice(terms, row, false, Math.abs(cx) + r).filter((x) => Math.abs(x - cx) <= r)
    ctx.fillRect(0, Y(row), size, 1)
    for (const x of xs) dot(x, row, 4.5)
    status.textContent = 'y = ' + row.toFixed(4) + ' · ' + xs.length + ' in view'
  }
  if (mode === 2) {
    for (let j = -60; j <= 60; j++)
      for (const vertical of [false, true]) {
        const v = (vertical ? cx : cy) + (r * j) / 60
        for (const z of slice(terms, v, vertical, Math.abs(vertical ? cy : cx) + r))
          dot(vertical ? v : z, vertical ? z : v, 1.8)
      }
    if (!kind) {
      ctx.fillStyle = 'white'
      for (let j = 0; j < 180; j++) {
        const p = land(critical((j * Math.PI) / 90, a), a)
        dot(p.x, p.y, 1)
      }
    }
  }
})
