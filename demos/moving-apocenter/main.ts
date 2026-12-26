import './style.css'
import license from '../../kit/math/integrate/dop853-license.txt?raw'
import { evaluate } from 'kit/math/functions'
import { kepler } from '../../experiments/math/flows/examples.ts'

const { orbit, peak } = kepler()
const reference = 1.1
const event = peak.shootDirection([reference], [1], { record: true })
const fixed = orbit.atTime(event.t)
const derivative = event.fixedVariation[1]!
const motion = event.value[3]! * event.timeVariation

document.title = 'When to measure an orbit'
document.body.innerHTML = `<main>
<header><div><small>KEPLER ORBITS &nbsp; / &nbsp; FIRST VARIATION</small>
<h1>When to measure <i>an orbit</i></h1></div>
<p>Launch from (1, 0) with velocity (0, s). At s = 1.1000 the fifth apocenter occurs at T₀ = ${event.t.toFixed(5)}. Change the speed and compare two observations.</p></header>
<section>
<figure><figcaption>Orbital plane <span>x, y</span></figcaption>
<svg viewBox="0 0 480 380" role="img" aria-label="Orbit with markers at the fixed observation time and at the fifth apocenter">
<path d="M24 190H456 M275 12V368" class="axis"/>
<path id="base" class="ghost"/>
<path id="orbit" class="ink"/>
<circle cx="275" cy="190" r="8" fill="#dda438"/>
<circle cx="399" cy="190" r="4" fill="#253c52"/>
<text x="390" y="177" text-anchor="end">launch</text>
<path id="height" class="orange dashed"/>
<g id="positions"></g>
</svg></figure>
<figure><figcaption>Vertical position <span>y versus s</span></figcaption>
<svg viewBox="0 0 480 380" role="img" aria-label="Vertical position as a function of launch speed. The dashed tangent gives the fixed-time derivative at s = 1.1.">
<path d="M54 54H454 M54 190H454 M54 326H454 M54 26V344 M254 26V344 M454 26V344" class="axis"/>
<text x="18" y="59">+1</text><text x="27" y="195">0</text><text x="18" y="331">−1</text>
<g text-anchor="middle"><text x="54" y="365">1.09</text><text x="254" y="365">1.10</text><text x="454" y="365">1.11</text></g>
<path id="tangent" class="ink dashed"/>
<path id="response" class="orange"/>
<path id="moving" class="teal"/>
<g id="readings"></g>
</svg></figure>
</section>
<div class="control"><label for="speed">Launch speed <output id="s"></output></label>
<input type="range" id="speed" min="1.09" max="1.11" step="0.0001" value="1.106"/>
<button>Reference speed</button></div>
<article>
<div><b class="fixed">● &nbsp; Fixed time</b><output id="now"></output><p>Each orange point uses the same clock time T₀. The dashed tangent has slope ${derivative.toFixed(3)} at the reference speed.</p></div>
<div><b class="event">● &nbsp; Fifth apocenter</b><output id="later"></output><p>At the fifth maximum of distance, the particle is on the negative x-axis. The observation time moves with the orbit.</p></div>
<div><b>Derivative at s = 1.1000</b><output>${derivative.toFixed(3)} − ${(-motion).toFixed(3)} ≈ 0</output><p>The time shift contributes vᵧ dT/ds. Here it cancels the entire fixed-time change in y.</p></div>
</article>
<details><summary>Which crossing did we differentiate?</summary>
<p>One integration records the orbit and the variation with respect to launch speed.
The fifth detected descending zero of position dotted with velocity has slope
${event.slope!.toFixed(6)} and dT/ds = ${event.timeVariation.toFixed(6)}.
The vertical variation at the moving endpoint is ${event.endpointVariation[1]!.toExponential(2)}.
The Kepler period gives an independent check of the crossing number.</p>
<details><summary>DOP853 license</summary><pre></pre></details>
</details></main>`
document.querySelector('pre')!.textContent = license

const id = (key: string) => document.getElementById(key)!
const slider = document.querySelector('input')!
const horizontal = (s: number) => 254 + 20000 * (s - reference)
const vertical = (y: number) => 190 - 136 * y
const point = (v: Float64Array) => [275 + 124 * v[0]!, 190 - 124 * v[1]!]
const marker = (x: number, y: number, r: number, color: string) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" stroke="white" stroke-width="1.8"/>`
const orange = '#bb4f23',
  teal = '#007f76'

function trace(s: number) {
  const run = s === reference ? event : peak.record([s])
  const path = run.trajectory!
  // Starting at periapsis, the fifth apocenter occurs after 4½ revolutions.
  const d = Array.from({ length: 241 }, (_, i) => point(path.evaluate((run.t * i) / 1080)))
  return { t: run.t, y: 'value' in run ? run.value : run.y, d: 'M' + d.join('L') + 'Z' }
}
id('base').setAttribute('d', trace(reference).d)
const samples = Array.from({ length: 41 }, (_, i) => 1.09 + i / 2000)
function graph(key: string, y: (s: number) => number) {
  id(key).setAttribute('d', 'M' + samples.map(s => [horizontal(s), vertical(y(s))]).join('L'))
}
const atReferenceTime = (s: number) => (s === reference ? event.value : evaluate(fixed, [s]))
graph('response', s => atReferenceTime(s)[1]!)
graph('moving', s => (s === reference ? event.value[1]! : evaluate(peak, [s])[1]!))
graph('tangent', s => derivative * (s - reference))

function draw() {
  const s = slider.valueAsNumber
  const run = trace(s)
  const now = atReferenceTime(s)
  const [x, y] = point(now),
    [u, v] = point(run.y)
  id('orbit').setAttribute('d', run.d)
  id('height').setAttribute('d', `M${x} ${y}V190`)
  id('positions').innerHTML = marker(u!, v!, 8, teal) + marker(x!, y!, 5.5, orange)
  const a = horizontal(s)
  id('readings').innerHTML =
    `<path class="guide" d="M${a} 25V344"/>` +
    marker(a, vertical(run.y[1]!), 8, teal) +
    marker(a, vertical(now[1]!), 5.5, orange)
  id('s').textContent = s.toFixed(4)
  id('now').textContent = 'y = ' + (Math.abs(now[1]!) < 1e-6 ? 0 : now[1]!).toFixed(5)
  id('later').textContent = 'T = ' + run.t.toFixed(5)
}
slider.oninput = draw
document.querySelector('button')!.onclick = () => {
  slider.value = String(reference)
  draw()
}
draw()
