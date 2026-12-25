// The same small demo twice. On the left undo covers the slider, and on the right it does not.
import { axes, graph, line, points, type Pair } from 'kit/figure'
import { page } from '../web/page.ts'

document.body.style.cssText = 'display: grid; grid-template-columns: 1fr 1fr; gap: 1px; background: #0002'

function secant(title: string, undoSliders: boolean) {
  const host = document.createElement('div')
  host.style.cssText = 'min-width: 0; min-height: 0'
  document.body.append(host)
  const p = page({
    title, undoSliders, host,
    about: 'Move the slider, drag a point, move the slider again. Then press Undo a few times, or hold the mouse here and press ⌘Z.',
  })
  const a = p.slider('a', { min: 0.5, max: 4, step: 0.1, value: 1 })
  const ends = p.state('ends', [], (): Pair => [-1, 1])
  const curve = p.step('curve', [a], a => (x: number) => Math.sin(a*x))
  const onCurve = p.step('points', [curve, ends], (f, ends) => ends.map(x => [x, f(x)] as const))
  const slope = p.step('slope', [onCurve], ([p, q]) => {
    if (p![0] === q![0]) throw new RangeError('the two points are the same')
    return (q![1] - p![1])/(q![0] - p![0])
  })
  p.readout('Slope', [slope], slope => slope.toFixed(4))

  const chart = p.chart({ x: [-4, 4], y: [-2, 2], caption: 'y = sin(ax). Drag either point' })
  chart.draw('chart', [curve, onCurve, slope], (curve, onCurve, slope) => [
    axes({ x: 'x', y: 'y' }),
    graph(curve),
    line(onCurve[0]!, [1, slope], { role: 'accent' }),
    points(onCurve, { size: 12 }),
  ])
  chart.grab(ends, {
    press: pointer => pointer.near(onCurve.value),
    move: (pointer, [p, q], end) => end === 0 ? [pointer.at[0], q] : [p, pointer.at[0]],
  })
}

secant('Undo covers sliders', true)
secant('Undo covers only the drawing', false)
