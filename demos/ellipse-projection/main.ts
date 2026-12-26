import './style.css'
import { ellipse } from '../../experiments/math/nonlinear/examples.ts'
import type { Pair } from 'kit/math'

document.title = 'Two points on an ellipse'
document.body.innerHTML = `<main>
<header><div><small>NUMERICAL GEOMETRY</small>
<h1>Two points on an <i>ellipse</i></h1></div>
<nav><button id="axis">On axis</button><button id="gap">Above center</button><button id="reset">Reset</button></nav></header>
<section>
<svg viewBox="0 0 900 500" tabindex="0" role="group" aria-label="Move the exterior point with the arrow keys or drag it outside the ellipse">
<defs><pattern id="grid" width="50" height="50" patternUnits="userSpaceOnUse">
<path d="M50 0H0V50" stroke="#e0e5e2" fill="none"/></pattern></defs>
<rect width="900" height="500" fill="url(#grid)"/>
<path d="M0 350H900 M350 0V500" stroke="#bdcac9" fill="none"/>
<ellipse cx="350" cy="350" rx="300" ry="100" fill="#deebe9" fill-opacity=".67" stroke="#344e53" stroke-width="2"/>
<text x="350" y="336" text-anchor="middle" class="equation">x² / 9 + y² = 1</text>
<g id="drawing"></g>
</svg>
<footer>Drag outside the ellipse or use arrow keys. Hold Shift for fine steps.<output id="coords"></output></footer>
</section>
<article aria-live="polite">
<div><h2 class="orange">● &nbsp; Level correction</h2><strong id="distance"></strong>
<p>Distance to the endpoint after <span id="steps"></span> minimum-length corrections. The dotted line traces the steps.</p></div>
<div><h2 class="teal">● &nbsp; Nearest point</h2><strong id="minimum"></strong>
<p>The shortest segment meets the ellipse at a right angle to its tangent.</p></div>
<div><h2>Extra distance</h2><strong id="extra"></strong>
<p>Both endpoints satisfy the equation. On either axis the two constructions agree.</p></div>
</article></main>`

const svg = document.querySelector('svg')!
const byId = (id: string) => document.getElementById(id)!
const px = (x: number) => 350 + 100 * x
const py = (y: number) => 350 - 100 * y
const at = (p: Iterable<number>) => {
  const [x, y] = p
  return [px(x!), py(y!)].join(',')
}
let query: Pair = [4, 2]

function show(x: number, y: number) {
  x = Math.max(-3.3, Math.min(5.25, x))
  y = Math.max(-1.32, Math.min(3.2, y))
  if ((x * x) / 9 + y * y < 1.001) return
  query = [x, y]
  const { corrected, path, nearest, distance, minimum } = ellipse(query)
  const tangent = (Math.atan2(nearest.get(0) / 9, nearest.get(1)) * 180) / Math.PI
  byId('drawing').innerHTML = `
  <g fill="none" stroke-width="2.3">
    <path d="M${at(query)} L${at(nearest)}" stroke="#008579"/>
    <path d="M${at(query)} L${at(corrected.x)}" stroke="#cd5924"/>
    <polyline points="${path.map(at).join(' ')}" stroke="#cd5924" stroke-dasharray="1 6" stroke-linecap="round"/>
  </g>
  <g transform="translate(${at(nearest)}) rotate(${tangent})">
    <path d="M-48 0H48 M10 0V-10H0" fill="none" stroke="#008579" stroke-width="1.5"/>
    <circle r="7" fill="#008579" stroke="white" stroke-width="2"/>
  </g>
  ${path
    .slice(1, -1)
    .map(p => `<circle transform="translate(${at(p)})" r="3" fill="#cd5924"/>`)
    .join('')}
  <circle transform="translate(${at(corrected.x)})" r="5" fill="#cd5924" stroke="white" stroke-width="1.5"/>
  <g transform="translate(${at(query)})">
    <circle r="16" fill="#253a48" opacity=".12"/>
    <circle r="9" fill="#253a48" stroke="white" stroke-width="2"/>
  </g>`
  byId('coords').textContent = `q = (${x.toFixed(2)}, ${y.toFixed(2)})`
  byId('steps').textContent = String(corrected.iterations)
  byId('distance').textContent = distance.toFixed(5)
  byId('minimum').textContent = minimum.toFixed(5)
  byId('extra').textContent = Math.max(0, 100 * (distance / minimum - 1)).toFixed(2) + '%'
}

function move(e: PointerEvent) {
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse())
  show((p.x - 350) / 100, (350 - p.y) / 100)
}
svg.onpointerdown = e => {
  svg.setPointerCapture(e.pointerId)
  move(e)
}
svg.onpointermove = e => {
  if (svg.hasPointerCapture(e.pointerId)) move(e)
}
svg.onkeydown = e => {
  const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
  const dy = Number(e.key === 'ArrowUp') - Number(e.key === 'ArrowDown')
  if (!dx && !dy) return
  e.preventDefault()
  const step = e.shiftKey ? 0.01 : 0.1
  show(query[0] + step * dx, query[1] + step * dy)
}
byId('reset').onclick = () => show(4, 2)
byId('axis').onclick = () => show(4, 0)
byId('gap').onclick = () => show(1.5, 3)
show(...query)
