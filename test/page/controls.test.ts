// The controls, on a stand-in for the few parts of a browser that they use.
import assert from 'node:assert/strict'
import test from 'node:test'
import { makeModel } from '../../demos/_shared/page/core/model.ts'
import { makeControls } from '../../demos/_shared/page/web/controls.ts'

class FakeElement extends EventTarget {
  children: FakeElement[] = []
  style = {}
  classList = { toggle() {} }
  offsetWidth = 0
  textContent = ''
  type = ''
  value = ''
  max = 0
  step = 0
  valueAsNumber = 0
  append(...children: FakeElement[]) {
    this.children.push(...children)
  }
  setAttribute() {}
  /** Send events, as a browser would. */
  send(...types: string[]) {
    for (const type of types) this.dispatchEvent(new Event(type))
  }
}
Object.assign(globalThis, {
  HTMLInputElement: FakeElement,
  document: { createElement: () => new FakeElement() },
})

function setup() {
  const bar = new FakeElement()
  const model = makeModel(() => {})
  const controls = makeControls(model, bar as unknown as HTMLElement, error => {
    throw error
  })
  /** The input element of the last control. */
  const input = () => bar.children.at(-1)!.children[1]!
  return { model, controls, input }
}

test('A slider reaches its greatest value although its steps round past it', () => {
  const { controls, input } = setup()
  const angle = controls.slider('angle', { min: 0, max: 2 * Math.PI, value: 1 })
  const { max, step } = input()
  assert.ok(200 * step > 2 * Math.PI)
  assert.ok(200 * step <= max)
  input().valueAsNumber = 200 * step
  input().send('input', 'change')
  assert.equal(angle.value, 2 * Math.PI)
})

test('An arrow key that is held down is one undo', () => {
  const { model, controls, input } = setup()
  const n = controls.slider('n', { min: 0, max: 10, value: 0 })
  for (const x of [1, 2, 3]) {
    input().send('keydown')
    input().valueAsNumber = x
    input().send('input', 'change')
  }
  input().send('keyup')
  assert.equal(n.value, 3)
  model.undo()
  assert.deepEqual([n.value, model.canUndo], [0, false])
})

test('Typing something and taking it back leaves undo working', () => {
  const { model, controls, input } = setup()
  const n = controls.slider('n', { min: 0, max: 10, value: 0 })
  const f = controls.formula('f', 'sin(x)', ['x'])
  n.set(5)
  for (const text of ['2sin(x)', '2', '', 'sin(x)']) {
    input().value = text
    input().send('input')
  }
  input().send('blur') // and no change, because the text is what it was
  assert.equal(f.value(1), Math.sin(1))
  assert.ok(model.undo())
  assert.equal(n.value, 0)
})

test('Starting again clears words that could not be read', () => {
  const { model, controls, input } = setup()
  controls.formula('f', 'sin(x)', ['x'])
  controls.refresh()
  input().value = 'sin('
  input().send('input', 'change')
  controls.refresh()
  assert.equal(input().value, 'sin(')
  model.reset()
  controls.restart()
  controls.refresh()
  assert.equal(input().value, 'sin(x)')
})

test('A state that leaves the limits of its slider is refused, however it left them', () => {
  const { model, controls } = setup()
  const point = model.state('point', [], () => [1, 2] as const)
  controls.slider('x', {
    of: point,
    min: 0,
    max: 5,
    read: ([x]) => x,
    write: ([, y], x) => [x, y] as const,
  })
  point.set([5, 2])
  point.set([5.1, 2])
  assert.deepEqual(point.value, [5, 2])
  assert.match(model.problem!.message, /x is 5.1, outside its slider from 0 to 5/)
})
