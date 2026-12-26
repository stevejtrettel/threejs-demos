/** World's calculus/riemannSumPlotter as a pair of flat figures. */
import { axes, curve, figure, graph, label, points, region, vertical, type Pair } from 'kit/figure'
import { figurePage } from '../_shared/figurePage'
import { bars, readFormula, runningSums } from './model'

const page = figurePage(
  'Riemann sums',
  'Each bar is as high as the graph at its midpoint. Below, the signed area of the bars so far. Drag the point along either picture.',
)
page.figures.classList.add('stacked')
const view = { x: [-11, 11] as Pair, zoom: 'x' as const }
const above = figure(page.panel(3), {
  ...view,
  y: [-1.8, 1.8],
  title: 'Bars under a graph',
  onView: ({ x }) => below.setView({ x }, { home: false }),
})
const below = figure(page.panel(2), {
  ...view,
  y: [-2, 2],
  title: 'The running sum',
  onView: ({ x }) => above.setView({ x }, { home: false }),
})

const formula = page.text('f(x) =', 'cos(x) + x/(1 + x^2)', () => {
  try {
    f = readFormula(formula.value)
    draw()
  } catch (error) {
    page.say(`That formula cannot be read: ${(error as Error).message}`)
  }
})
const from = page.slider('from', { min: -10, max: 9, step: 0.1, value: -10 }, draw)
const to = page.slider('to', { min: -9, max: 10, step: 0.1, value: 10 }, draw)
const count = page.slider('bars', { min: 1, max: 1000, step: 1, value: 40 }, draw)
const showGraph = page.checkbox('graph', true, draw)

let f = readFormula(formula.value)
/** How many bars have been added so far, as a part of the whole. */
let progress = 0.7
let sums: Pair[] = []
/** Where the vertical line stands. */
let marker = 0

function draw() {
  const [a, b, n] = [from.value, Math.max(to.value, from.value + 0.1), count.value]
  const boxes = bars(f, a, b, n)
  const done = Math.round(progress * n)
  const next = runningSums(f, a, b, n)
  const bad = next.findIndex(([, height]) => !Number.isFinite(height))
  if (bad > 0) {
    // Both pictures stay as they were.
    const x = (next[bad - 1]![0] + next[bad]![0]) / 2
    page.say(
      `There is no bar at x = ${+x.toFixed(4)}, where this function has no finite value. Change the formula or the interval.`,
    )
    return
  }
  sums = next
  const [x, sum] = sums[done]!
  marker = x
  const isAbove = (box: Pair[]) => box[2]![1] >= 0
  // Gaps between a thousand bars would hide them.
  const outline = n <= 200

  above.draw([
    region(boxes.slice(0, done).filter(isAbove), { role: 'second', fill: 0.55, outline, width: 1 }),
    region(
      boxes.slice(0, done).filter(box => !isAbove(box)),
      { role: 'accent', fill: 0.55, outline, width: 1 },
    ),
    region(boxes.slice(done), { role: 'muted', fill: 0.15, outline, width: 0.6 }),
    axes({ x: 'x', y: 'f' }),
    showGraph.value ? graph(f, { from: a, to: b }) : [],
    vertical(x, { role: 'point', width: 1 }),
    points([[x, 0]], { size: 11 }),
  ])

  const heights = sums.map(([, height]) => height)
  const low = Math.min(0, ...heights)
  const high = Math.max(0, ...heights)
  const room = 0.15 * (high - low) || 1
  below.setView({ y: [low - room, high + room] })
  below.draw([
    axes({ x: 'x', y: 'S' }),
    curve(sums, { role: 'muted', width: 1.6 }),
    curve(sums.slice(0, done + 1)),
    vertical(x, { role: 'point', width: 1 }),
    points([[x, sum]], { size: 11 }),
    label(`S = ${sum.toFixed(3)}`, [x, sum]),
  ])
  page.say(`${done} of ${n} bars, sum ${sum.toFixed(6)}. All bars, ${heights.at(-1)!.toFixed(6)}.`)
}

/** Take hold of the vertical line anywhere along it. */
for (const chart of [above, below]) {
  chart.grab({
    press: pointer => pointer.near([[marker, pointer.at[1]]]),
    move(pointer) {
      const a = sums[0]![0],
        b = sums.at(-1)![0]
      progress = Math.max(0, Math.min(1, (pointer.at[0] - a) / (b - a)))
      draw()
    },
  })
}
draw()

Object.assign(window, { above, below, count })
