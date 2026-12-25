import { complex, exp, type Complex } from 'kit/math/complex'
import { axes, curve, figure, label, points, region, vertical, type Drawing, type Figure, type Pair } from 'kit/figure'
import { figurePage } from '../_shared/figurePage'
import { errors, partialSums, products } from './model.ts'
import './style.css'

const MOST = 100

const page = figurePage('Two roads to eᶻ',
  'Drag z. The first picture multiplies by 1 + z/N again and again, and each step adds a triangle of the same shape. The second adds the terms of the series, and each step turns by the angle of z. Both roads lead to eᶻ. The last picture shows how close they come.')
const view = { x: [-4.2, 4.2] as Pair, y: [-4.2, 4.2] as Pair, equal: true }
const left: Figure = figure(page.panel(1), {
  ...view, title: 'Powers of 1 + z/N', onView: view => middle.setView(view, { home: false }),
})
const middle: Figure = figure(page.panel(1), {
  ...view, title: 'Partial sums of the exponential series', onView: view => left.setView(view, { home: false }),
})
const right = figure(page.panel(0.7), {
  x: [1, MOST], y: [1e-14, 1e3], log: 'xy', zoom: false, title: 'Distance from eᶻ after N steps',
})

const count = page.slider('N', { min: 1, max: MOST, step: 1, value: 12 }, draw)
page.button('z = iπ', () => { takeZ(complex(0, Math.PI)) })
page.button('z = 1', () => { takeZ(complex(1)) })
page.button('z = 1 + 2i', () => { takeZ(complex(1, 2)) })
page.button('swing z', () => {
  swinging = !swinging
  if (swinging) requestAnimationFrame(swing)
})

let z = complex(1, 2)
let swinging = false
const pair = (w: Complex): Pair => [w.re, w.im]

function setZ(next: Complex) {
  z = next
  draw()
}

/** Set z by hand, which stops it swinging. */
function takeZ(next: Complex) {
  swinging = false
  setZ(next)
}

/** What both roads have in common: the axes, the point to drag and the goal. */
function landmarks(): Drawing {
  return [
    points([pair(exp(z))], { role: 'accent', size: 12 }),
    label('e^z', pair(exp(z)), { role: 'accent' }),
    points([pair(z)], { role: 'point', size: 12 }),
    label('z', pair(z)),
  ]
}

function draw() {
  const N = count.value
  const powers = products(z, N).map(pair)
  const sums = partialSums(z, N).map(pair)
  // The powers lie near the curve e^{tz}, for t from 0 to 1.
  const limit = Array.from({ length: 201 }, (_, i) => pair(exp(z.mul(i/200))))

  left.draw([
    axes(),
    region(powers.slice(1).map((p, k): Pair[] => [[0, 0], powers[k]!, p]), { fill: 0.12, outline: true, width: 0.7 }),
    curve(limit, { role: 'accent', width: 1.5, dash: [5, 4] }),
    curve(powers),
    points(powers, { role: 'curve', size: N > 40 ? 3 : 5 }),
    landmarks(),
  ])
  middle.draw([
    axes(),
    curve(sums, { role: 'second' }),
    points(sums, { role: 'second', size: 5 }),
    landmarks(),
  ])
  drawErrors(N)

  const { product, sum } = errors(z, N)
  page.say(`z = ${show(z)}, eᶻ = ${show(exp(z))}. With N = ${N}, the product misses by ${small(product)} and the sum by ${small(sum)}.`)
}

function drawErrors(N: number) {
  const found = Array.from({ length: MOST }, (_, i) => errors(z, i + 1))
  // An error of exactly 0 has no place on a logarithmic axis. The axis ends
  // where rounding takes over.
  const track = (pick: (e: ReturnType<typeof errors>) => number) =>
    found.map((e, i): Pair | null => pick(e) > 0 ? [i + 1, pick(e)] : null)
  right.draw([
    axes({ x: 'N', y: 'error', place: 'edge' }),
    vertical(N, { role: 'muted' }),
    curve(track(e => e.product)),
    curve(track(e => e.sum), { role: 'second' }),
    label('product', [30, found[29]!.product], { side: 'n', role: 'curve' }),
    label('sum', [6, found[5]!.sum], { side: 'w', role: 'second' }),
  ])
}

function show(w: Complex) {
  const [re, im] = [w.re, w.im].map(t => Math.abs(t) < 5e-4 ? 0 : t) as [number, number]
  return `${re.toFixed(3).replace('-', '−')} ${im < 0 ? '−' : '+'} ${Math.abs(im).toFixed(3)}i`
}

function small(distance: number) {
  if (distance < 1e-14) return 'less than the rounding'
  return distance < 0.001 ? distance.toExponential(1) : distance.toPrecision(2)
}

for (const chart of [left, middle]) {
  chart.grab({
    press: pointer => pointer.near([pair(z)], 18),
    move: pointer => takeZ(complex(...pointer.at)),
  })
}
right.grab({
  press: () => true,
  move: pointer => {
    count.value = Math.round(Math.max(1, Math.min(MOST, pointer.at[0])))
    draw()
  },
})

/** Up and down the imaginary axis, where eᶻ goes around the unit circle. */
function swing(milliseconds: number) {
  if (!swinging) return
  setZ(complex(0, 4*Math.sin(milliseconds/2000)))
  requestAnimationFrame(swing)
}
draw()
