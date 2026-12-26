import { Group } from 'three-study/webgpu'
import { axes, curve, figure, points, type Pair } from 'kit/figure'
import { boxes } from 'kit/three'
import { lab, slider, tabs } from '../_shared/studies/lab.ts'
import { movingStage } from '../_shared/studies/moving-stage.ts'
import { bars, counts, examples, MOST } from './model.ts'
import './style.css'

const SUMS = 100
const DEPTH = 0.1
const sizes = counts(SUMS)
const names = Object.keys(examples) as (keyof typeof examples)[]
const rules = ['left', 'midpoint', 'right'] as const
const page = lab({
  title: 'A staircase becomes a <em>graph</em>',
  description:
    'A hundred Riemann sums of one function stand one behind another. The first has one bar and the last has a thousand.',
  sidebar:
    tabs('example', 'Function', names) +
    tabs('rule', 'Height measured at', ['left edge', 'middle', 'right edge']) +
    '<section><div>Distance from the integral, for n bars</div><div id="errors" class="graph"></div></section>',
  controls:
    slider('shown', 'Sums shown', 1, SUMS, SUMS) + slider('chosen', 'Follow a sum', 1, SUMS, 30),
  hint: 'Drag to orbit',
  math: `<h2>Convergence of Riemann sums</h2>
  <div class="formula">∫ f(x) dx = lim Σ f(xₖ) Δx</div>
  <p>Each step back multiplies the number of bars by the same factor, up to rounding. So depth is the logarithm of n.</p>
  <p>The figure has logarithmic axes. A straight line that falls by two decades for each decade of n means an error like 1/n². For a smooth function that is what the middle of each bar gives. The left and right edges give 1/n.</p>
  <p>A corner still allows 1/n², because only one bar feels it. A jump allows only 1/n, and the error depends on where in its bar the jump falls.</p>`,
})
const stage = await movingStage(page.canvas, { eye: [5.5, 5, 9], floor: -1.6 })

const ABOVE = 0x35a5a9
const BELOW = 0xe8683a
const FOLLOWED = 0xffc44d

let example: (typeof examples)[keyof typeof examples] = examples.Smooth
let rule = 1
let time = 0

/** The first sums, from front to back, as one list of boxes. */
function build(shown: number, chosen: number) {
  const f = example.f(time)
  const sums = sizes
    .slice(0, shown)
    .map((n, i) => bars(f, n, rules[rule]!, [-DEPTH * i, -DEPTH * (i + 1)]))
  const list = sums.flatMap(({ boxes }) => boxes)
  const colors = sums.flatMap(({ boxes }, i) =>
    boxes.map(([, [, height]]) => (i === chosen ? FOLLOWED : height < 0 ? BELOW : ABOVE)),
  )
  return { list, colors, sums: sums.map(({ sum }) => sum) }
}
let built = build(SUMS, 0)
const drawing = boxes(built.list, { color: k => built.colors[k]! })
for (const part of drawing.children) part.castShadow = part.receiveShadow = true
drawing.position.z = (DEPTH * SUMS) / 2
const model = new Group().add(drawing)
model.scale.setScalar(0.55)
stage.scene.add(model)

const look = {
  background: { color: 'transparent' },
  axis: { color: 'var(--muted)' },
  number: { color: 'var(--muted)', font: 11 },
  grid: { color: 'var(--line)' },
  label: { color: 'var(--text)', font: 13 },
  curve: { color: '#35a5a9' },
}
const chart = figure(page.el('errors'), {
  x: [1, MOST],
  y: [1e-8, 100],
  log: 'xy',
  zoom: false,
  look,
  title: 'Error against number of bars',
})

function drawErrors(chosen: number) {
  const exact = example.integral(time)
  // An error of exactly 0 has no place on a logarithmic axis.
  const track = built.sums.map((sum, i): Pair | null =>
    sum === exact ? null : [sizes[i]!, Math.abs(sum - exact)],
  )
  const found = track[chosen]
  chart.draw([
    axes({ x: 'n', grid: 'xy' }),
    curve(track),
    found ? points([found], { color: '#ffc44d', size: 9 }) : [],
  ])
}

page.bind('example', index => {
  example = examples[names[index]!]
})
page.bind(
  'rule',
  index => {
    rule = index
  },
  rule,
)
page.el('reset').onclick = () => {
  time = 0
  stage.resetView()
  page.invalidate()
}
stage.onOrbit(page.invalidate)
addEventListener('resize', page.invalidate)

page.start(seconds => {
  time += 0.5 * seconds
  const shown = page.value('shown')
  const chosen = Math.min(shown, page.value('chosen')) - 1
  built = build(shown, chosen)
  drawing.update(built.list)
  drawErrors(chosen)
  page.output('chosen', sizes[chosen] === 1 ? '1 bar' : `${sizes[chosen]} bars`)
  page.el('stats').textContent =
    `sum ${built.sums[chosen]!.toFixed(5)} · integral ${example.integral(time).toFixed(5)}`
  stage.render()
})
