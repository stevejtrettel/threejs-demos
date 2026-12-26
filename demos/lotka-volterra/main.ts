import {
  arrows,
  axes,
  contours,
  curve,
  figure,
  graph,
  horizontal,
  label,
  points,
  vertical,
  type Pair,
  type Window,
} from 'kit/figure'
import { figurePage } from '../_shared/figurePage'
import {
  average,
  conserved,
  equilibrium,
  fieldOn,
  fitted,
  orbit,
  outline,
  velocity,
  type Orbit,
} from './model.ts'
import './style.css'

const SIZE = 5

const page = figurePage(
  'Predators and prey',
  'Each arrow says how the numbers of prey x and predators y are changing. A solution follows the arrows and closes up around the equilibrium. Drag the starting point anywhere.',
)
const plane = figure(page.panel(1), {
  x: [0, SIZE],
  y: [0, SIZE],
  equal: true,
  zoom: false,
  title: 'Prey and predators',
})
const clock = figure(page.panel(1), {
  x: [0, 1],
  y: [0, 1],
  zoom: false,
  title: 'The same solution in time',
})

const rate = (name: string) => page.slider(name, { min: 0.3, max: 2, step: 0.05, value: 1 }, solve)
const [a, b, c, d] = [rate('a, births'), rate('b, eaten'), rate('c, deaths'), rate('d, fed')]
const count = page.slider('arrows', { min: 5, max: 40, step: 1, value: 20 }, draw)
const lengths = page.select('lengths', ['equal', 'true to scale'], draw)
const levels = page.checkbox('curves of constant H', false, draw)
page.button('play or pause', () => {
  playing = !playing
  if (playing) requestAnimationFrame(tick)
})

let start: Pair = [2, 1]
let solution: Orbit
let loop: readonly Pair[]
/** The highest points of the two graphs over time. */
let tops: Pair[]
let mean: Pair
let time = 0
let playing = false

const rates = () => ({ a: a.value, b: b.value, c: c.value, d: d.value })

function solve() {
  solution = orbit(rates(), start)
  loop = outline(solution)
  tops = [0, 1].map(i => highest(i as 0 | 1))
  mean = average(solution)
  draw()
}

function draw() {
  const now = solution.at(time)
  const rest = equilibrium(rates())
  const n = count.value
  const field = fieldOn(rates(), SIZE, n)
  // Equal arrows are measured in pixels, so their length depends on the window.
  const equalArrows = (window: Window) => {
    const cell = window.toPixel([SIZE / n, 0])[0] - window.toPixel([0, 0])[0]
    return arrows(field, { length: 0.75 * cell, anchor: 'middle', width: 1.2, role: 'second' })
  }
  const H = (x: number, y: number) => (x > 0 && y > 0 ? conserved(rates(), [x, y]) : Infinity)
  const lowest = H(...rest)

  plane.draw([
    levels.value
      ? contours(
          H,
          [0.1, 0.3, 0.7, 1.2, 2, 3, 4.5, 6.5].map(h => lowest + h),
          { role: 'muted', width: 1 },
        )
      : [],
    lengths.value === 'equal'
      ? equalArrows
      : arrows(fitted(field, (1.5 * SIZE) / n), { anchor: 'middle', width: 1.2, role: 'second' }),
    axes({ x: 'x', y: 'y' }),
    curve(loop),
    points([rest], { size: 8 }),
    label('equilibrium', rest),
    arrows([[now, velocity(rates(), now)]], { length: 44, role: 'accent', width: 2.5 }),
    points([now], { role: 'accent', size: 10 }),
    points([start], { size: 12 }),
    label('start', start),
  ])

  const { period } = solution
  const moment = time % period
  clock.setView({ x: [0, period], y: [0, 1.08 * Math.max(tops[0]![1], tops[1]![1])] })
  clock.draw([
    axes({ x: 't' }),
    horizontal(rest[0], { role: 'curve', width: 1, dash: [5, 4] }),
    horizontal(rest[1], { role: 'second', width: 1, dash: [5, 4] }),
    graph(t => solution.at(t)[0], { from: 0, to: period }),
    graph(t => solution.at(t)[1], { from: 0, to: period, role: 'second' }),
    vertical(moment, { role: 'muted' }),
    points(
      [
        [moment, now[0]],
        [moment, now[1]],
      ],
      { role: 'accent', size: 9 },
    ),
    label('prey x', tops[0]!, { role: 'curve' }),
    label('predators y', tops[1]!, { role: 'second' }),
  ])
  page.say(
    `H = ${conserved(rates(), now).toFixed(6)} at this moment and ${conserved(rates(), start).toFixed(6)} at the start. Period ${period.toFixed(3)}. ` +
      `Average (${mean.map(t => t.toFixed(4)).join(', ')}), equilibrium (${rest.map(t => t.toFixed(4)).join(', ')}).`,
  )
}

/** The time at which there are most prey, or most predators, and how many. */
function highest(i: 0 | 1): Pair {
  const steps = 4000
  let best: Pair = [0, solution.at(0)[i]]
  for (let k = 1; k <= steps; k++) {
    const t = (solution.period * k) / steps
    const height = solution.at(t)[i]
    if (height > best[1]) best = [t, height]
  }
  return best
}

plane.grab({
  press: pointer => pointer.near([start], 40),
  move(pointer) {
    const inside = (t: number) => Math.min(SIZE, Math.max(0.02, t))
    start = [inside(pointer.at[0]), inside(pointer.at[1])]
    time = 0
    solve()
  },
})
clock.grab({
  press: () => true,
  move(pointer) {
    playing = false
    time = Math.max(0, Math.min(solution.period * 0.9999, pointer.at[0]))
    draw()
  },
})

let last = 0
function tick(milliseconds: number) {
  if (!playing) {
    last = 0
    return
  }
  if (last) time += Math.min(0.05, (milliseconds - last) / 1000) * 1.5
  last = milliseconds
  draw()
  requestAnimationFrame(tick)
}
addEventListener('resize', draw)
solve()
