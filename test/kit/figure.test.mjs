import { curve as mathCurve, EvaluationError } from 'kit/math'
import assert from 'node:assert/strict'
import test from 'node:test'
import { PNG } from 'pngjs'
import { samplePath } from 'kit/paths'
import {
  area,
  axes,
  contours,
  curve,
  field,
  graph,
  horizontal,
  label,
  line,
  makeWindow,
  multiplesOfPi,
  panned,
  points,
  region,
  render,
  resolve,
  vertical,
  zoomed,
} from 'kit/figure'
import { compose } from '../../kit/figure/picture.ts'
import { roundTicks } from '../../kit/figure/axes.ts'
import { lookWith } from '../../kit/figure/look.ts'
import { textMarkup } from '../../kit/figure/text.ts'

const square = makeWindow({ x: [-5, 5], y: [-5, 5] }, 800, 600)
const strokes = (f, options, window = square) => graph(f, options)(window).strokes
const close = (a, b, tolerance) =>
  assert.ok(Math.abs(a - b) <= tolerance, `${a} is not within ${tolerance} of ${b}`)
const near = ([a, b], [c, d], tolerance) => {
  close(a, c, tolerance)
  close(b, d, tolerance)
}
const picture = (drawing, window = square, previous) =>
  compose(drawing, window, lookWith(), previous)

/** Distance in pixels from the graph of f to the polyline, at points between its corners. */
function graphError(f, window) {
  let worst = 0
  for (const stroke of strokes(f, {}, window)) {
    for (let i = 1; i < stroke.length; i++) {
      for (const t of [0.23, 0.5, 0.81]) {
        const x = stroke[i - 1][0] + t * (stroke[i][0] - stroke[i - 1][0])
        const y = stroke[i - 1][1] + t * (stroke[i][1] - stroke[i - 1][1])
        worst = Math.max(worst, Math.abs(window.toPixel([x, f(x)])[1] - window.toPixel([x, y])[1]))
      }
    }
  }
  return worst
}

/** Signed area of a loop, by the shoelace formula. */
function shoelace(loop) {
  return loop.reduce((sum, [x, y], i) => {
    const [u, v] = loop[(i + 1) % loop.length]
    return sum + (x * v - u * y) / 2
  }, 0)
}

// Windows

test('pixels and coordinates are inverse, with y upward', () => {
  near(square.toPixel([-5, 5]), [0, 0], 0)
  near(square.toPixel([5, -5]), [800, 600], 0)
  const log = makeWindow({ x: [1e-8, 10], y: [-2, 3] }, 900, 500, { log: 'x' })
  for (const w of [square, log]) near(w.toPixel(w.fromPixel([123, 456])), [123, 456], 1e-9)
  close(log.toPixel([1e-8 * 10 ** 4.5, 0])[0], 450, 1e-9)
})

test('zooming fixes the point under the pointer and panning carries it along, on linear and log axes', () => {
  for (const options of [{}, { log: 'x' }, { log: 'xy' }]) {
    const w = makeWindow({ x: [0.1, 1000], y: [2, 7] }, 640, 480, options)
    const q = [200, 150],
      p = w.fromPixel(q)
    near(makeWindow(zoomed(w, q, 3), 640, 480, options).toPixel(p), q, 1e-9)
    near(makeWindow(panned(w, [30, -20]), 640, 480, options).toPixel(p), [230, 130], 1e-9)
  }
})

test('equal axes keep circles round and show at least what was asked for', () => {
  const w = makeWindow({ x: [-1, 1], y: [-1, 1] }, 800, 400, { equal: true })
  assert.deepEqual(
    [w.x, w.y],
    [
      [-2, 2],
      [-1, 1],
    ],
  )
})

test('impossible windows are refused', () => {
  assert.throws(() => makeWindow({ x: [1, 1], y: [0, 1] }, 9, 9), /increasing interval/)
  assert.throws(() => makeWindow({ x: [0, NaN], y: [0, 1] }, 9, 9), /increasing interval/)
  assert.throws(() => makeWindow({ x: [0, 1], y: [0, 1] }, 9, 9, { log: 'x' }), /positive interval/)
  assert.throws(
    () => makeWindow({ x: [1, 2], y: [1, 2] }, 9, 9, { log: 'x', equal: true }),
    /linear/,
  )
})

test('a window narrower than its numbers can resolve is refused', () => {
  const wide = [0, 1]
  assert.throws(() => makeWindow({ x: [1, 1 + 1e-15], y: wide }, 600, 400), /rounding/)
  assert.throws(() => makeWindow({ x: wide, y: [1e16, 1e16 + 4] }, 600, 400), /rounding/)
  makeWindow({ x: [1, 1 + 1e-10], y: [1e-300, 2e-300] }, 600, 400)
})

// Graphs

test('the pen lifts at each pole and jump, and nowhere else', () => {
  const pieces = f => strokes(f).length
  assert.equal(pieces(Math.tan), 5)
  assert.equal(
    pieces(x => 1 / x),
    2,
  )
  assert.equal(
    pieces(x => 1 / (x - Math.SQRT2)),
    2,
  )
  assert.equal(
    pieces(x => (x < 1 / 3 ? -1 : 1)),
    2,
  )
  assert.equal(pieces(Math.floor), 10)
  assert.equal(
    pieces(x => x ** 3),
    1,
  )
  assert.equal(
    pieces(x => Math.atan(1e6 * x)),
    1,
  )
})

test('no stroke crosses the window at a pole, wherever the pole falls', () => {
  for (let k = 0; k < 200; k++) {
    const pole = -4.9 + 9.8 * ((k * 0.6180339887) % 1)
    for (const stroke of strokes(x => 1 / (x - pole))) {
      assert.ok(stroke.every(([x]) => x < pole) || stroke.every(([x]) => x > pole))
    }
  }
})

test('a steep rise is drawn through values that were found', () => {
  const [stroke] = strokes(x => Math.atan(1e6 * x))
  assert.ok(stroke.filter(([, y]) => Math.abs(y) < 1.4).length > 10)
})

test('a graph is within a fifth of a pixel, and is sampled again after zooming', () => {
  assert.ok(graphError(x => 3 * Math.sin(x * x), square) < 0.2)
  const deep = makeWindow({ x: [1 - 1e-8, 1 + 1e-8], y: [1 - 1e-8, 1 + 1e-8] }, 800, 600)
  assert.ok(graphError(x => x * x, deep) < 0.2)
  const log = makeWindow({ x: [1e-4, 1e4], y: [1e-8, 1] }, 800, 600, { log: 'xy' })
  assert.ok(graphError(x => 1 / (1 + x * x), log) < 0.2)
})

test('endless oscillation and noise stop at the budget', () => {
  let count = 0
  const counted = f => x => {
    count++
    return f(x)
  }
  strokes(counted(x => Math.sin(1 / x)))
  strokes(counted(x => Math.sin(1e9 * x)))
  assert.ok(count < 450000, `${count} evaluations`)
})

test('the domain is found to rounding error, NaN is reported and an infinite value is not', () => {
  const root = graph(Math.sqrt)(square)
  assert.ok(root.strokes[0][0][0] < 1e-12)
  assert.match(root.note, /cannot be drawn at x = -5/)
  assert.equal(graph(Math.sqrt, { from: 0 })(square).note, undefined)
  assert.equal(graph(x => 1 / x)(square).note, undefined)
  const log = makeWindow({ x: [-1, 1], y: [0.01, 1] }, 800, 600, { log: 'y' })
  assert.match(graph(x => Math.abs(x - 0.3), { pins: [0.3] })(log).note, /at x = 0.3/)
  assert.equal(graph(x => x, { from: 6, to: 7 })(square).strokes.length, 0)
})

test('from, to and pins are sampled exactly', () => {
  const spike = x => Math.max(0, 4 - 1e4 * Math.abs(x - 0.123))
  const xs = strokes(spike, { from: -1.5, to: 2.25, pins: [0.123] })
    .flat()
    .map(([x]) => x)
  assert.equal(xs[0], -1.5)
  assert.equal(xs.at(-1), 2.25)
  assert.ok(xs.includes(0.123))
  assert.equal(
    Math.max(
      ...strokes(spike, { pins: [0.123] })
        .flat()
        .map(([, y]) => y),
    ),
    4,
  )
})

test('areas agree with calculus, against a level or another graph', () => {
  const total = drawing => drawing(square).loops.reduce((sum, loop) => sum - shoelace(loop), 0)
  close(total(area(Math.sin, { from: 0, to: Math.PI })), 2, 1e-4)
  close(total(area(x => x, { from: -1, to: 2 })), 1.5, 1e-9)
  close(total(area(x => x + 2, { base: x => x * x, from: -1, to: 2 })), 4.5, 1e-4)
  assert.equal(area(x => 1 / x, { from: -1, to: 1 })(square).loops.length, 2)
  assert.match(area(Math.sqrt)(square).note, /cannot be drawn/)
  // Where either graph has a hole there is no area between them.
  const both = area(x => (x < 1 ? 1 : 3), { base: x => (x < 2 ? 0 : -1), from: 0, to: 3 })(square)
  assert.equal(both.loops.length, 3)
  close(
    both.loops.reduce((sum, loop) => sum - shoelace(loop), 0),
    1 + 3 + 4,
    1e-9,
  )
})

test('oscillation too fast for the pixels is not drawn as a slower wave', () => {
  // At evenly spaced samples, some of these agree with a sine of one period.
  for (const periods of [398, 401, 793, 801, 1199, 1601]) {
    const unit = makeWindow({ x: [0, 1], y: [-2, 2] }, 800, 600)
    const heights = strokes(x => Math.sin(2 * Math.PI * periods * x), {}, unit)
      .flat()
      .map(([, y]) => y)
    const crossings = heights.filter((y, i) => i > 0 && y * heights[i - 1] < 0).length
    assert.ok(crossings > periods, `${periods} periods drawn with ${crossings} zeros`)
  }
})

test('the ends of a graph or an area may come in either order, and NaN is refused', () => {
  const loop = options => area(Math.sin, options)(square).loops
  assert.equal(loop({ from: 3, to: 0 }).length, 1)
  assert.deepEqual(loop({ from: 3, to: 0 }), loop({ from: 0, to: 3 }))
  assert.deepEqual(strokes(Math.sin, { from: 2, to: -1 }), strokes(Math.sin, { from: -1, to: 2 }))
  assert.throws(() => loop({ from: 0, to: NaN }), /ends/)
})

test('a value too large for a pixel is off the picture, not missing', () => {
  const wide = makeWindow({ x: [-30, 30], y: [-1, 4] }, 800, 600)
  assert.equal(graph(x => Math.exp(x * x), { pins: [26.63] })(wide).note, undefined)
})

// Lines and contours

test('whole lines reach the edges of the window', () => {
  assert.deepEqual(vertical(2)(square).strokes, [
    [
      [2, -5],
      [2, 5],
    ],
  ])
  assert.deepEqual(horizontal(1)(square).strokes, [
    [
      [-5, 1],
      [5, 1],
    ],
  ])
  const [[a, b]] = line([0, 1], [1, -1])(square).strokes
  near(a, [-4, 5], 1e-12)
  near(b, [5, -4], 1e-12)
  assert.deepEqual(line([0, 1], [0, 3])(square).strokes, [
    [
      [0, -5],
      [0, 5],
    ],
  ])
  assert.equal(line([0, 11], [1, 1])(square).strokes.length, 0)
  assert.equal(line([9, 0], [0, 1])(square).strokes.length, 0)
  assert.throws(() => line([0, 0], [0, 0]), /nonzero/)
})

test('contours of x² + y² are closed circles', () => {
  const { strokes } = contours((x, y) => x * x + y * y, [1, 4, 100])(square)
  assert.equal(strokes.length, 2)
  for (const [k, circle] of strokes.entries()) {
    assert.deepEqual(circle[0], circle.at(-1))
    for (const [x, y] of circle) close(Math.hypot(x, y), k + 1, 1e-4)
  }
})

test('a contour is not drawn along a pole or a jump, but a steep one is', () => {
  const count = (f, c) => contours(f, [c])(square).strokes.length
  assert.equal(
    count((x, y) => 1 / (x + 0.01 * y - 0.3), 0),
    0,
  )
  assert.equal(
    count(x => Math.floor(x + 0.123), 0.5),
    0,
  )
  assert.equal(
    count(x => Math.atan(1e6 * (x - 0.3)), 0.5),
    1,
  )
  // y = tan x: five branches, with no poles between them.
  assert.equal(
    count((x, y) => y - Math.tan(x), 0),
    5,
  )
})

test('strands that meet in one cell of the grid join on the right side', () => {
  // The saddle point is in the middle of a cell, and both strands of each level pass through that cell.
  const [a, b] = square.fromPixel([402, 302])
  for (const c of [1e-6, -1e-6]) {
    const { strokes } = contours((x, y) => (x - a) * (y - b), [c])(square)
    assert.equal(strokes.length, 2)
    for (const stroke of strokes) assert.equal(new Set(stroke.map(([x]) => x > a)).size, 1)
  }
})

test('contours cross at a saddle without loose ends, and report where f has no value', () => {
  const { strokes } = contours((x, y) => x * y, [0.5, -0.5])(square)
  assert.equal(strokes.length, 4)
  const partial = contours((x, y) => Math.sqrt(x) + y, [1])(square)
  assert.match(partial.note, /no value at \(-5, 5\)/)
  assert.equal(partial.strokes.length, 1)
})

test('a line without a direction or a point is reported', () => {
  for (const [p, d] of [
    [
      [0, NaN],
      [1, 1],
    ],
    [
      [0, 0],
      [1, NaN],
    ],
    [
      [0, 0],
      [1, Infinity],
    ],
  ]) {
    const { problems } = render(line(p, d), { x: [-1, 1], y: [-1, 1] })
    assert.equal(problems.length, 1)
    assert.match(problems[0], /line/)
  }
})

test('contours refuse a value that is not a number', () => {
  assert.throws(() => contours(x => x, [0, NaN]), /value/)
})

// Marks

test('null and path breaks lift the pen', () => {
  const p = [[0, 0], [1, 1], null, [2, 2], [3, 3]]
  assert.deepEqual(curve(p).strokes, [
    [
      [0, 0],
      [1, 1],
    ],
    [
      [2, 2],
      [3, 3],
    ],
  ])
  assert.equal(curve([p, p]).strokes.length, 4)
  assert.equal(curve([]).strokes.length, 0)
  const sampled = samplePath([0, 1], t => [t, t < 0.5 ? 0 : 1], {
    segments: 4,
    connect: (a, b) => a >= 0.5 || b < 0.5,
  })
  assert.deepEqual(
    curve(sampled).strokes.map(s => s.length),
    [2, 3],
  )
  assert.equal(curve([sampled, sampled]).strokes.length, 4)
})

test('what is not finite is reported and left out', () => {
  const { svg, problems } = render(
    [
      curve([
        [0, 0],
        [1, NaN],
        [2, 0],
        [3, 1],
      ]),
      region([
        [0, 0],
        [1, Infinity],
        [1, 0],
      ]),
      points([
        [0.25, 0.5],
        [NaN, 1],
      ]),
    ],
    { x: [-5, 5], y: [-5, 5] },
  )
  assert.doesNotMatch(svg, /NaN|Infinity|undefined/)
  assert.equal(problems.length, 3)
  assert.match(problems[0], /curve .*\(1, NaN\)/)
  assert.match(problems[1], /region/)
  assert.match(problems[2], /set of points/)
  const log = render(
    points([
      [1, 0],
      [1, -2],
    ]),
    { x: [0, 2], y: [0.1, 10], log: 'y' },
  )
  assert.match(log.problems[0], /\(1, 0\) and 1 more/)
  assert.throws(
    () =>
      render(
        field(() => [NaN, 0, 0]),
        { x: [0, 1], y: [0, 1] },
      ),
    /no color/,
  )
})

test('an unknown role is named', () => {
  assert.throws(
    () =>
      render(
        curve(
          [
            [0, 0],
            [1, 1],
          ],
          { role: 'acent' },
        ),
        { x: [0, 1], y: [0, 1] },
      ),
    /'acent'.*accent/,
  )
})

test('distant coordinates stay near the window and keep their direction', () => {
  const { svg } = render(
    [
      curve([
        [-1e12, -1e12],
        [1e12, 1e12],
      ]),
      region([
        [-1e9, -1e9],
        [1e9, -1e9],
        [0, 1e9],
      ]),
    ],
    { x: [-1, 1], y: [-1, 1], width: 420, height: 420 },
  )
  const [stroke, loop] = [...svg.matchAll(/ d="([^"]*)"/g)].map(m =>
    [...m[1].matchAll(/-?[\d.]+ -?[\d.]+/g)].map(p => p[0].split(' ').map(Number)),
  )
  assert.deepEqual(stroke, [
    [-60, 460],
    [460, -60],
  ])
  assert.ok(loop.flat().every(t => t >= -60 && t <= 460))
  close(Math.abs(shoelace(loop)), 520 * 520, 1)
})

test('a loop inside another is a hole, whichever way it turns', () => {
  const [outer, inner] = [2, 1].map(r => [
    [-r, -r],
    [r, -r],
    [r, r],
    [-r, r],
  ])
  for (const hole of [inner, inner.toReversed()]) {
    assert.match(render(region([outer, hole]), { x: [-3, 3], y: [-3, 3] }).svg, /fill-rule:evenodd/)
  }
})

test('a field is a PNG with the right color in the right place', () => {
  const { svg } = render(
    field((x, y) => (x < 0 ? null : y > 0 ? [1, 0, 0] : [0, 0, 1, 128 / 255]), { every: 1 }),
    { x: [-1, 1], y: [-1, 1], width: 320, height: 220 },
  )
  const { width, height, data } = PNG.sync.read(
    Buffer.from(svg.match(/base64,([^"]*)/)[1], 'base64'),
  )
  assert.deepEqual([width, height], [300, 200])
  const pixel = (i, j) => [...data.subarray(4 * (j * width + i), 4 * (j * width + i) + 4)]
  assert.deepEqual(pixel(10, 10), [0, 0, 0, 0])
  assert.deepEqual(pixel(299, 0), [255, 0, 0, 255])
  assert.deepEqual(pixel(150, 199), [0, 0, 255, 128])
})

test('a mark that has not changed keeps its shape until the window moves', () => {
  const steady = curve([
    [0, 0],
    [1, 1],
  ])
  const first = picture([steady, graph(Math.sin)])
  const second = picture([steady, graph(Math.cos)], square, first)
  assert.equal(second.shapes[0], first.shapes[0])
  assert.notEqual(second.shapes[1], first.shapes[1])
  const moved = picture([steady], makeWindow({ x: [0, 1], y: [0, 1] }, 800, 600), first)
  assert.notEqual(moved.shapes[0], first.shapes[0])
})

// Axes and text

test('ticks are round, distinct and inside the interval', () => {
  const texts = (...a) => roundTicks(...a).map(t => t[1])
  assert.deepEqual(texts([0, 1], 5), ['0', '0.2', '0.4', '0.6', '0.8', '1.0'])
  assert.deepEqual(texts([-10, 10], 4), ['−10', '−5', '0', '5', '10'])
  assert.deepEqual(texts([1e-8, 10], 4, true), ['10^{−6}', '10^{−3}', '1'])
  assert.deepEqual(texts([2, 5], 3, true), ['2', '3', '4', '5'])
  assert.deepEqual(texts([0, 3e6], 3), ['0', '1·10^{6}', '2·10^{6}', '3·10^{6}'])
  assert.deepEqual(
    multiplesOfPi(2)([-Math.PI, 2 * Math.PI]).map(t => t[1]),
    ['−π', '−π/2', '0', 'π/2', 'π', '3π/2', '2π'],
  )
  for (let e = -12; e <= 12; e++)
    for (const start of [0, 1, -7.3]) {
      const interval = [start, start + 10 ** e]
      if (10 ** e < 1e-10 * Math.abs(start)) continue
      const ticks = roundTicks(interval, 6)
      assert.equal(new Set(ticks.map(t => t[1])).size, ticks.length)
      assert.ok(ticks.length >= 3 && ticks.length <= 13, `${ticks.length} ticks on ${interval}`)
    }
})

test('axes cross at zero, or at the edge when zero is out of view', () => {
  const lines = view =>
    resolve(axes(), makeWindow(view, 800, 600)).filter(m => m.role === 'axis')[0].strokes
  const [across, up] = lines({ x: [-1, 3], y: [-2, 2] })
  close(across[0][1], 0, 1e-12)
  close(up[0][0], 0, 1e-12)
  assert.equal(lines({ x: [2, 3], y: [-9, -4] })[1][0][0], 2)
  close(lines({ x: [2, 3], y: [-9, -4] })[0][0][1], -4, 1e-12)
})

test('long numbers move inside instead of being cut off by the margin', () => {
  const sides = y =>
    new Set(
      resolve(axes(), makeWindow({ x: [0, 1], y }, 800, 600))
        .filter(m => m.role === 'number' && m.side !== 's')
        .map(m => m.side),
    )
  assert.deepEqual([...sides([0, 1])], ['w'])
  assert.deepEqual([...sides([1, 1 + 1e-8])], ['e'])
})

test('subscripts, superscripts and Greek become spans', () => {
  assert.equal(
    textMarkup('x_1'),
    '<tspan font-style="italic">x</tspan><tspan dy="0.314em" font-size="70%">1</tspan>',
  )
  assert.match(textMarkup('e^{-γt} < 1'), /−<\/tspan>.*γt.*dy="0.38em".* &lt; 1/)
  assert.match(textMarkup('γ'), /italic/)
  assert.match(textMarkup('x = -2'), /= −2/)
  assert.match(textMarkup('half-plane'), /half.*-.*plane/)
  assert.doesNotMatch(textMarkup('sin'), /italic/)
})

test('no number on an axis is cut off by the edge of the picture', () => {
  for (const x of [
    [0, 1],
    [1e5, 1e5 + 10],
    [1, 1 + 1e-9],
    [-1e-6, 1e-6],
    [-1e5 - 10, -1e5],
  ]) {
    const window = makeWindow({ x, y: [0, 1] }, 586, 384)
    const { labels } = picture(axes(), window)
    assert.ok(labels.filter(({ label }) => label.side === 's').length >= 2)
    for (const { x: left, width, label } of labels) {
      assert.ok(left >= -40 && left + width <= 586 + 14, `${label.text} is cut off on [${x}]`)
    }
  }
})

test('multiples of π thin out when many are in view', () => {
  for (const d of [1, 2, 4, 6])
    for (const reach of [10, 100, 1e4, 1e9]) {
      const ticks = multiplesOfPi(d)([-reach, reach])
      assert.ok(ticks.length >= 3 && ticks.length <= 25, `${ticks.length} ticks to ±${reach}`)
      assert.ok(ticks.some(([t]) => t === 0))
      for (const [t, text] of ticks) {
        const [, sign, over, under] = text.match(/^(−?)(\d*)π(?:\/(\d+))?$/) ?? [0, '', '0', '1']
        close((((sign ? -1 : 1) * (over || 1)) / (under || 1)) * Math.PI, t, 1e-12 * reach)
      }
    }
})

// Labels

test('a label sits clear of the curves when there is room', () => {
  const f = x => 2 * Math.sin(x)
  for (let x = -4; x <= 4; x += 0.25) {
    const {
      labels: [placed],
    } = picture([axes(), graph(f), label('P_1', [x, f(x)])])
    const { x: left, y: top, width, height } = placed
    for (let u = left; u <= left + width; u++) {
      const v = square.toPixel([0, f(square.fromPixel([u, 0])[0])])[1]
      assert.ok(v < top || v > top + height, `the label at ${x} covers the curve`)
    }
  }
})

test('labels never overlap, and one without room is reported', () => {
  const crowd = Array.from({ length: 60 }, (_, i) =>
    label('P_{' + i + '}', [0.4 * Math.cos(i), 0.4 * Math.sin(i)]),
  )
  const { labels, problems } = picture([axes({ x: 'x', y: 'y' }), crowd])
  for (const [i, a] of labels.entries())
    for (const b of labels.slice(i + 1)) {
      assert.ok(
        a.x >= b.x + b.width ||
          b.x >= a.x + a.width ||
          a.y >= b.y + b.height ||
          b.y >= a.y + a.height,
      )
    }
  const missing = labels.filter(({ label }) => label.text.startsWith('P')).length + problems.length
  assert.equal(missing, 60)
  assert.ok(problems.length > 0 && problems[0].startsWith('No room for the label P'))
})

test('a label keeps its side while its point moves and its text changes', () => {
  let previous
  let changes = 0
  for (let k = 0; k <= 200; k++) {
    const x = -2 + k / 100
    const next = picture(
      [graph(Math.sin), label(`x = ${x.toFixed(2)}`, [x, Math.sin(x)])],
      square,
      previous,
    )
    if (previous && previous.labels[0].choice !== next.labels[0].choice) changes++
    previous = next
  }
  assert.ok(changes <= 2, `${changes} changes of side`)
})

test('a label prefers the side it had', () => {
  function changes(remember) {
    let previous
    let count = 0
    for (let k = 0; k <= 100; k++) {
      const x = -2 + k / 50
      const f = x => 2 * Math.sin(3 * x)
      const next = picture(
        [axes(), graph(f), label(`P = ${x.toFixed(2)}`, [x, f(x)])],
        square,
        remember ? previous : undefined,
      )
      if (previous && previous.labels[0].choice !== next.labels[0].choice) count++
      previous = next
    }
    return count
  }
  assert.ok(changes(true) < changes(false))
})

// Color. Matrices for complete color blindness of each kind: Machado, Oliveira and Fernandes, 2009.

const kinds = {
  none: [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritan: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
}
const linear = hex =>
  [1, 3, 5]
    .map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
const luminance = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b

function lab(rgb) {
  const xyz = [
    [0.4124564, 0.3575761, 0.1804375],
    [0.2126729, 0.7151522, 0.072175],
    [0.0193339, 0.119192, 0.9503041],
  ].map(
    (row, i) =>
      row.reduce((sum, m, j) => sum + m * Math.max(0, Math.min(1, rgb[j])), 0) /
      [0.95047, 1, 1.08883][i],
  )
  const [x, y, z] = xyz.map(t =>
    t > (6 / 29) ** 3 ? Math.cbrt(t) : t / (3 * (6 / 29) ** 2) + 4 / 29,
  )
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}

test('strong colors differ for every kind of color vision, and words have contrast', () => {
  const look = lookWith()
  for (const [kind, matrix] of Object.entries(kinds)) {
    const seen = ['curve', 'accent', 'second'].map(role => {
      const rgb = linear(look[role].color)
      return lab(matrix.map(row => row.reduce((sum, m, j) => sum + m * rgb[j], 0)))
    })
    for (const [i, j] of [
      [0, 1],
      [0, 2],
      [1, 2],
    ]) {
      const difference = Math.hypot(...seen[i].map((t, k) => t - seen[j][k]))
      assert.ok(difference > 25, `${kind}: colors ${i} and ${j} differ by ${difference.toFixed(1)}`)
    }
  }
  const paper = luminance(linear(look.background.color)) + 0.05
  for (const role of ['curve', 'accent', 'label', 'number']) {
    const contrast = paper / (luminance(linear(look[role].color)) + 0.05)
    assert.ok(contrast >= 4.5, `${role} has contrast ${contrast.toFixed(2)}`)
  }
})

test('a curve from kit/math is drawn in the plane, with a gap where it has no value', () => {
  const circle = mathCurve([0, 2 * Math.PI], t => [Math.cos(t), Math.sin(t)])
  const view = { x: [-2, 2], y: [-2, 2] }
  const window = makeWindow({ x: [-2, 2], y: [-2, 2] }, 400, 400)
  assert.deepEqual(render(curve(circle), view).problems, [])
  const [stroke] = curve(circle)(window).strokes
  for (let i = 1; i < stroke.length; i++) {
    // Every chord is within a fifth of a pixel of the circle.
    const middle = Math.hypot(...stroke[i].map((x, k) => (x + stroke[i - 1][k]) / 2))
    assert.ok(100 * (1 - middle) < 0.2)
  }
  const hyperbola = mathCurve([-1, 1], t => [t, 1 / t])
  assert.equal(curve(hyperbola)(window).strokes.length, 2)
  // A small loop in the middle of a long way is not missed.
  const loop = mathCurve([-1000, 1000], t => {
    const turn = Math.PI * Math.tanh(t)
    return [t + Math.sin(turn) * 3, Math.cos(turn)]
  })
  const drawn = curve(loop)(window).strokes.flat()
  assert.ok(Math.max(...drawn.map(p => p[1])) > 0.999)
  const jump = mathCurve([0, 1], t => [t, Math.sign(t - 0.3)])
  assert.equal(curve(jump)(window).strokes.length, 2)
  assert.throws(() => curve(mathCurve([0, 1], t => [t, 0, 0]))(window), /in the plane/)
  // The Weierstrass function is not defined at a lattice point.
  const pole = x => {
    if (Math.abs(x) < 0.1) throw new EvaluationError('nonfinite', 'pole', x)
    return x
  }
  const { svg, problems } = render(graph(pole), view)
  assert.ok(svg.includes('<path') && problems.length === 1)
  assert.throws(
    () =>
      render(
        graph(() => null.x),
        view,
      ),
    TypeError,
  )
})

test('there is room for numbers only where there are any, and a cut label is reported', () => {
  const dot = points([[0, 0]])
  const view = { x: [-1, 1], y: [-1, 1], width: 300, height: 200 }
  const innerWidth = drawing => Number(render(drawing, view).svg.match(/<svg width="([\d.]+)"/)[1])
  assert.equal(innerWidth(dot), 280)
  assert.equal(innerWidth([axes(), dot]), 246)
  const long = label('a name much too long for this', [0.9, 0], { side: 'e' })
  assert.match(render(long, view).problems[0], /runs off the picture/)
})
