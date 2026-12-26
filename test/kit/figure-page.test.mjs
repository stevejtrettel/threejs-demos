/** The figure on a page: dragging, moving the window and going back. The page is a stand-in with
 * just the parts of the DOM that kit/figure uses. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { figure, points } from 'kit/figure'

const WIDTH = 620 // leaves a window of 600 by 400 pixels
const HEIGHT = 420

class Element extends EventTarget {
  style = {}
  children = []
  attributes = {}
  scale = 1
  constructor(tagName) {
    super()
    this.tagName = tagName
  }
  setAttribute(name, value) {
    this.attributes[name] = value
  }
  removeAttribute(name) {
    delete this.attributes[name]
  }
  get lastElementChild() {
    return this.children.at(-1)
  }
  append(...elements) {
    for (const element of elements) element.parent = this
    this.children.push(...elements)
  }
  appendChild(element) {
    this.append(element)
    return element
  }
  remove() {
    this.parent.children.splice(this.parent.children.indexOf(this), 1)
  }
  getBoundingClientRect() {
    const { scale } = this.parent ?? this
    return { left: 0, top: 0, width: scale * WIDTH, height: scale * HEIGHT }
  }
  /** A browser reports what a listener throws and carries on. */
  addEventListener(type, listen) {
    super.addEventListener(type, event => {
      try {
        listen(event)
      } catch (error) {
        this.thrown = error
      }
    })
  }
  /** The browser ends a capture when that pointer goes up. */
  setPointerCapture(id) {
    this.captured = id
  }
}
globalThis.document = {
  createElement: tag => new Element(tag),
  createElementNS: (_, tag) => new Element(tag),
}
globalThis.WheelEvent = { DOM_DELTA_LINE: 1 }
globalThis.ResizeObserver = class {
  observe() {}
  disconnect() {}
}

function open(options) {
  const chart = figure(new Element('div'), { x: [0, 6], y: [0, 4], ...options })
  const svg = chart.element.children[0]
  chart.draw([])
  function send(type, [x, y], { id = 1, scale = 1, ...more } = {}) {
    const [u, v] = [100 * x + 10, 400 - 100 * y + 10] // pixels in the original window
    svg.dispatchEvent(
      Object.assign(new Event(type, { cancelable: true }), {
        pointerId: id,
        pointerType: 'mouse',
        button: 0,
        buttons: 0,
        clientX: scale * u,
        clientY: scale * v,
        ...more,
      }),
    )
    if (type === 'pointerup' && svg.captured === id)
      svg.dispatchEvent(Object.assign(new Event('lostpointercapture'), { pointerId: id }))
  }
  function drag(from, to) {
    send('pointerdown', from)
    send('pointermove', to)
    send('pointerup', to)
  }
  return { chart, svg, send, drag }
}

/** A figure with one point that can be dragged. */
function withPoint(options) {
  const page = open(options)
  const held = { at: [1, 1], moves: 0 }
  page.chart.grab({
    press: pointer => pointer.near([held.at]),
    move: pointer => {
      held.at = pointer.at
      held.moves++
      held.then?.()
    },
  })
  page.chart.draw(points([held.at]))
  return { ...page, held }
}

const near = (a, b) => a.forEach((t, i) => assert.ok(Math.abs(t - b[i]) < 1e-9, `${a} is not ${b}`))

test('a point follows the pointer, stops at the edge of the window and is let go', () => {
  const { send, held } = withPoint()
  send('pointerdown', [1, 1])
  send('pointermove', [2, 3])
  near(held.at, [2, 3])
  send('pointermove', [90, -7])
  near(held.at, [6, 0])
  send('pointerup', [90, -7])
  send('pointermove', [3, 3])
  near(held.at, [6, 0])
})

test('zooming out on a logarithmic axis stops at the ends of the number line', () => {
  const { chart, send } = open({ x: [1e-3, 1e3], log: 'x' })
  for (let i = 0; i < 60; i++) send('keydown', [0, 0], { key: '-' })
  const [a, b] = chart.window.x
  assert.ok(a > 0 && a < 1e-100 && b > 1e100 && Number.isFinite(b))
  assert.deepEqual(chart.problems, [])
})

test('a drag is let go even if its first movement threw', () => {
  const { svg, send, held } = withPoint()
  held.then = () => {
    throw new Error('mistake in a demo')
  }
  send('pointerdown', [1, 1])
  assert.match(svg.thrown.message, /mistake/)
  held.then = undefined
  send('pointerup', [1, 1])
  send('pointermove', [3, 3])
  assert.equal(held.moves, 1)
})

test('a second finger does not take over a drag or end it', () => {
  const { send, held } = withPoint()
  send('pointerdown', [1, 1])
  send('pointerdown', [5, 3], { id: 2 })
  send('pointermove', [5, 2], { id: 2 })
  near(held.at, [1, 1])
  send('lostpointercapture', [5, 2], { id: 2 })
  send('pointermove', [2, 2])
  near(held.at, [2, 2])
})

test('the pointer is found when the page draws the figure at another scale', () => {
  const { chart, send, held } = withPoint()
  chart.element.scale = 0.5
  send('pointerdown', [1, 1], { scale: 0.5 })
  send('pointermove', [4, 3], { scale: 0.5 })
  near(held.at, [4, 3])
})

test('a reset undoes what the reader did, also after the author moved the other axis', () => {
  const { chart, send, drag } = open()
  drag([3, 2], [1, 2])
  near(chart.window.x, [2, 8])
  chart.setView({ y: [0, 9] })
  send('dblclick', [3, 2])
  near([...chart.window.x, ...chart.window.y], [0, 6, 0, 9])
})

test('either of two linked figures returns both to where they began', () => {
  const top = open({ onView: ({ x }) => bottom.chart.setView({ x }, { home: false }) })
  const bottom = open({ onView: ({ x }) => top.chart.setView({ x }, { home: false }) })
  const where = () => [...top.chart.window.x, ...bottom.chart.window.x]
  top.drag([3, 2], [1, 2])
  bottom.drag([3, 2], [2, 2])
  near(where(), [3, 9, 3, 9])
  bottom.send('dblclick', [3, 2])
  near(where(), [0, 6, 0, 6])
})

test('the wheel zooms only with a key, unless the author says otherwise', () => {
  const width = ({
    window: {
      x: [a, b],
    },
  }) => b - a
  const page = open()
  page.send('wheel', [3, 2], { deltaY: -50, deltaMode: 0 })
  assert.equal(width(page.chart), 6)
  page.send('wheel', [3, 2], { deltaY: -50, deltaMode: 0, ctrlKey: true })
  assert.ok(width(page.chart) < 6)
  const eager = open({ wheelNeedsKey: false })
  eager.send('wheel', [3, 2], { deltaY: -50, deltaMode: 0 })
  assert.ok(width(eager.chart) < 6)
})

test('among points that overlap the last one drawn is taken, and only within reach', () => {
  const { chart, send } = open()
  const taken = []
  chart.grab({
    press: pointer =>
      pointer.near([
        [1, 1],
        [1, 1],
        [5, 3],
      ]),
    move: (_, i) => taken.push(i),
  })
  for (const place of [
    [1, 1],
    [1.13, 1],
    [1.15, 1],
    [5, 2.9],
  ]) {
    send('pointerdown', place)
    send('pointerup', place)
  }
  assert.deepEqual(taken, [1, 1, 2])
})

test('with Shift a drag moves the picture even over a point', () => {
  const { chart, send, held } = withPoint()
  send('pointerdown', [1, 1], { shiftKey: true })
  send('pointermove', [2, 1])
  send('pointerup', [2, 1])
  assert.equal(held.moves, 0)
  near(chart.window.x, [-1, 5])
})
