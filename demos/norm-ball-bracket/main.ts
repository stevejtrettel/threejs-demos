/**
 * Polygons inside and outside the stable norm ball. norm-ball-estimates, rebuilt
 * on kit/subjects/stable-norm.
 *
 * Left, the Teichmüller space of the punctured torus, as the surface
 * x² + y² + z² = xyz seen along (1,1,1). Move over it to choose a torus.
 * Right, its unit ball, between a polygon inside and a polygon outside.
 */
import './style.css'
import type { Pair } from 'kit/math'
import { markedTorus, normBall, tracesAbove } from 'kit/subjects/stable-norm'
import { copies, domainEdges } from './moduli.ts'

const radius = 3
const hexagonal = markedTorus([3, 3, 3])
const square = markedTorus([2 * Math.SQRT2, 2 * Math.SQRT2, 4])

document.title = 'Bracketing a stable norm ball'
const root = document.createElement('main')
root.innerHTML = `
<section>
  <h1>Hyperbolic punctured tori</h1>
  <p><i>x² + y² + z² = xyz</i>, projected along (1, 1, 1)</p>
  <ul>
    <li class="hexagonal">hexagonal torus (3, 3, 3)</li>
    <li class="square">square torus (2√2, 2√2, 4)</li>
    <li class="domain">one fundamental domain</li>
  </ul>
  <svg id="plane" viewBox="-3.1 -3.1 6.2 6.2">
    <clipPath id="disk"><circle r="${radius}"/></clipPath>
    <circle class="disk" r="${radius}"/>
    <path class="domain" clip-path="url(#disk)"/>
    <g id="copies"></g>
    <circle id="chosen" r=".07"/>
  </svg>
  <pre id="traces"></pre>
</section>
<section>
  <h1>Unit ball of the stable norm</h1>
  <p id="sides"></p>
  <ul>
    <li class="inner">polygon inside</li>
    <li class="outer">polygon outside</li>
  </ul>
  <svg id="ball" viewBox="-1.5 -1.5 3 3">
    <path class="axes" d="M-1.4 0H1.4M0 -1.4V1.4"/>
    <path class="outer"/><path class="inner"/>
  </svg>
  <pre id="areas"></pre>
  <label>cutoff <output id="n"></output><input id="cutoff" type="range" min="1" max="24" value="2"></label>
</section>`
document.body.append(root)

const find = <E extends Element = HTMLElement>(selector: string) => root.querySelector<E>(selector)!
const plane = find<SVGSVGElement>('#plane')
const cutoff = find<HTMLInputElement>('#cutoff')

// The y axis of an SVG points down.
const path = (points: readonly Pair[]) => 'M' + points.map(([x, y]) => `${x},${-y}`).join('L') + 'Z'

function drawPlane() {
  const { hexToSquare, squareToCusp, hexToCusp } = domainEdges(0.02)
  const steps = Array.from({ length: 61 }, (_, i) => i / 60)
  const outline = [
    ...steps.map(hexToSquare),
    ...steps.map(squareToCusp),
    ...steps.map(hexToCusp).reverse(),
  ]
  find('#plane .domain').setAttribute('d', path(outline))
  const dots = (points: Pair[], name: string) =>
    points.map(([a, b]) => `<circle class="${name}" cx="${a}" cy="${-b}" r=".05"/>`).join('')
  find('#copies').innerHTML =
    dots(copies(hexagonal, radius), 'hexagonal') + dots(copies(square, radius), 'square')
}

function show(point: Pair) {
  const traces = tracesAbove(point)
  const torus = markedTorus(traces)
  const { inner, outer, excess, unresolved } = normBall(torus, cutoff.valueAsNumber)
  find('#n').textContent = cutoff.value
  find('#chosen').setAttribute('cx', String(point[0]))
  find('#chosen').setAttribute('cy', String(-point[1]))
  find('#ball .inner').setAttribute('d', path(inner.points))
  find('#ball .outer').setAttribute('d', outer ? path(outer.points) : '')
  find('#sides').textContent =
    `${inner.points.length} sides inside, ${outer?.points.length ?? 'none'} outside`
  find('#traces').textContent =
    `traces    ${traces.map(t => t.toFixed(4)).join('  ')}\n` +
    `shortest  ${torus.shortest.map(({ slope }) => `(${slope})`).join('  ')}`
  find('#areas').textContent = outer
    ? `inside   ${inner.area.toFixed(12)}\noutside  ${outer.area.toFixed(12)}\nbetween  ${excess!.toExponential(3)}`
    : `inside   ${inner.area.toFixed(12)}\noutside  withheld, ${unresolved.length} caps too thin`
}

let chosen: Pair = [0.35, 0.8]
plane.onpointermove = plane.onpointerdown = event => {
  const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(
    plane.getScreenCTM()!.inverse(),
  )
  if (Math.hypot(x, y) > radius) return
  chosen = [x, -y]
  show(chosen)
}
cutoff.oninput = () => show(chosen)
drawPlane()
show(chosen)
if (import.meta.hot) import.meta.hot.dispose(() => root.remove())
