import { halfPlane, SL2R, type Complex } from 'kit/math/lie'
import { lab, slider, tabs } from '../_shared/studies/lab.ts'
import { plot } from '../_shared/studies/plot.ts'
import { describe, examples, flowLine, geodesic, orbit, seeds, velocity } from './model.ts'

const page = lab({
  title: 'Möbius <em>plane</em>',
  description:
    'One matrix in SL(2,ℝ) moves the hyperbolic plane. Its fixed points decide whether it turns, slides or stretches.',
  sidebar:
    tabs('type', 'Example', Object.keys(examples)) + tabs('model', 'Model', ['Half-plane', 'Disk']),
  controls:
    slider('h', 'Scaling h', -1.5, 1.5, 0, 0.01) +
    slider('e', 'Upper e', -1.5, 1.5, 0.4, 0.01) +
    slider('f', 'Lower f', -1.5, 1.5, -0.4, 0.01),
  hint: 'Dots are z, gz, g²z, … · white marks are fixed points',
  math: `<h2>Three kinds of motion</h2>
  <p>The matrix g = exp(X), with X = (h, e; f, −h), acts on the upper half-plane by z ↦ (az + b)/(cz + d). The curves are the paths exp(tX)z.</p>
  <p>If |tr g| &lt; 2 there is one fixed point inside and g turns about it. If |tr g| = 2 there is one on the boundary. If |tr g| &gt; 2 there are two on the boundary and g slides along the geodesic between them.</p>
  <p>The disk uses w = (z − i)/(z + i), which takes i to the center and infinity to 1.</p>`,
})
const { canvas, el, value, input } = page
const { ctx, begin, label } = plot(canvas)

const colors = ['#ff6b5e', '#ff9d3c', '#5aa9ff', '#5fd38d', '#c28bff', '#ff7fb2', '#35c9c3']
const lines = [
  ...[-2, -1, 0, 1, 2].map(x => geodesic(x)),
  ...[[-2.2, -0.8], [-1, 1], [0.8, 2.2], [-2.5, 0.5], [-0.5, 2.5]].map(([p, q]) => geodesic(p!, q!)),
]

let inDisk = false
let time = 0

/** Logical canvas coordinates of a point of the closed half-plane. */
function place(z: Complex): Complex {
  if (inDisk) {
    const [x, y] = halfPlane.toDisk(z)
    return [320 + 295 * x, 320 - 295 * y]
  }
  return [320 + 71 * z[0], 520 - 71 * z[1]]
}

function draw(points: readonly Complex[], color: string, width: number) {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.beginPath()
  // The canvas ignores coordinates that are not finite, such as those of infinity.
  for (const z of points) ctx.lineTo(...place(z))
  ctx.stroke()
}

function dot(z: Complex, radius: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(...place(z), radius, 0, 2 * Math.PI)
  ctx.fill()
}

function boundary() {
  ctx.strokeStyle = '#8fb0c4'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  if (inDisk) ctx.arc(320, 320, 295, 0, 2 * Math.PI)
  else {
    ctx.moveTo(0, 520)
    ctx.lineTo(640, 520)
  }
  ctx.stroke()
}

function show([x, y]: Complex) {
  return x === Infinity ? '∞' : y === 0 ? x.toFixed(2) : `${x.toFixed(2)} + ${y.toFixed(2)}i`
}

function setExample(name: keyof typeof examples) {
  for (const [i, id] of ['h', 'e', 'f'].entries()) {
    input(id).value = String(examples[name][i])
    page.output(id)
  }
}

page.bind('type', i => {
  setExample(Object.keys(examples)[i] as keyof typeof examples)
  time = 0
})
page.bind('model', i => (inDisk = i === 1))
el('reset').onclick = () => {
  time = 0
  page.invalidate()
}
for (const id of ['h', 'e', 'f']) input(id).addEventListener('input', () => page.select('type', -1))

page.start(seconds => {
  time = (time + 0.6 * seconds) % 12
  const X = velocity(value('h'), value('e'), value('f'))
  const { g, type, trace, fixed } = describe(X)
  const moved = SL2R.exp(X, time)
  begin()
  for (const line of lines) draw(line, '#2b4158', 1)
  boundary()
  for (const [i, z] of seeds.entries()) {
    const color = colors[i]!
    draw(flowLine(X, z, 12), color + '99', 1.6)
    for (const w of orbit(g, z, 12)) dot(w, 3, color)
    dot(halfPlane.act(moved, z), 6.5, color)
  }
  for (const z of fixed) dot(z, 7, '#ffffff')
  label(type, 20, 30, '#e8f4f8')
  el('stats').textContent = `tr g = ${trace.toFixed(3)} · fixed ${fixed.map(show).join(', ') || 'everything'}`
})
