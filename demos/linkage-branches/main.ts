import { platformLoop } from '../../experiments/math/linkages/platform.ts'
import { certifyPose, separate } from '../../experiments/math/linkages/certificate.ts'
import { scene } from './scene.ts'
import './style.css'

const get = <E extends HTMLElement = HTMLElement>(s: string) => document.querySelector<E>(s)!
document.title = 'Same lengths, four poses'
document.body.innerHTML = `
<header><a href="../linkage-flex/">← Linkage studies</a><a href="../linkage-monodromy/">Monodromy →</a></header>
<main>
<section class="stage"><canvas aria-label="Six-leg platform. Drag to rotate, scroll to zoom."></canvas>
<div class="view"><label><input type="checkbox"> Show pose A</label><button id="reset">Reset view</button></div>
</section>
<section class="info">
<h1>Same lengths, four poses</h1>
<p>Choose a pose. All six legs have the same lengths at A, B, C and D. Extend leg 5 in red to see which way the red joint moves.</p>
<div class="columns labels"><span>Pose</span><span>Height</span><span>Height change<br>per unit length</span></div>
<div id="choices">Tracing the mechanism…</div>
<button id="extend" disabled>Extend leg 5 by 0.01</button> <output></output>
<p id="proof"></p>
</section>
</main>
<section class="plot">
<div class="playback"><button id="play" disabled>Play loop</button><button id="turn" disabled>Next fold</button>
<div class="live"><span>Leg 5 <b id="length"></b></span><span>Height <b id="height"></b></span></div></div>
<svg role="img" aria-label="Leg 5 length along the loop. Blue dots indicate matched poses, gold rings mark folds."></svg>
<input type="range" min="0" max="1" step="any" value="0" disabled aria-label="Position on the loop">
<div class="legend"><span>Drag along the loop · Five legs stay fixed</span><span id="status"></span></div>
</section>`

async function run() {
  const P = platformLoop()
  const { curve, matches, turns, leg } = P
  if (curve.reason !== 'closed' || matches.length !== 4)
    throw new Error('Could not recover the complete example loop')
  const boxes = matches.map((m) => certifyPose(m.point))
  const certified =
    separate(boxes) &&
    boxes.every((b, i) => b.above && b.unique && b.signs[leg] === Math.sign(matches[i].gradient[leg]))
  get('#proof').textContent = certified
    ? 'Exact arithmetic verifies four distinct poses above the base and the direction of each response.'
    : 'Some poses or signs could not be verified.'
  const view = await scene(get<HTMLCanvasElement>('canvas'), P)
  const svg = document.querySelector('svg')!,
    slider = get<HTMLInputElement>('[type=range]'),
    ghost = get<HTMLInputElement>('[type=checkbox]')
  const play = get<HTMLButtonElement>('#play'),
    fold = get<HTMLButtonElement>('#turn')
  const label = (i: number) => 'ABCD'[i]!
  const fmt = (x: number) => x.toFixed(4)
  const reference = P.lengths[leg]!
  const options = get('#choices')
  options.replaceChildren()
  const buttons = matches.map(({ height, gradient, s }, i) => {
    const b = document.createElement('button')
    const slope = gradient[leg]!
    b.className = 'columns'
    b.innerHTML =
      '<strong>' +
      label(i) +
      '</strong><span>' +
      fmt(height) +
      '</span><span class="' +
      (slope > 0 ? 'up' : 'down') +
      '">' +
      (slope > 0 ? '↑ +' : '↓ −') +
      fmt(Math.abs(slope)) +
      '</span>'
    b.onclick = () => seek(s)
    options.append(b)
    return b
  })
  const extend = get<HTMLButtonElement>('#extend')
  const extended = curve.crossings(reference + 0.01)
  if (extended.length !== matches.length) throw new Error('Different branch count at extended setting')
  let playing = false,
    previous = 0,
    s = 0,
    animation = 0
  const lo = 1.46,
    hi = 2.98
  const y = (z: number) => 18 + ((hi - z) / (hi - lo)) * (svg.clientHeight - 38)
  const x = (t: number) => 10 + (t / curve.length) * (svg.clientWidth - 20)
  function plot() {
    const right = svg.clientWidth - 10
    const path = curve.samples.map((v, i) => (i ? 'L' : 'M') + x(v.s) + ',' + y(v.value)).join(' ')
    svg.innerHTML = `
    <path d="M10 ${y(reference)} H${right}" class="level"/>
    <path d="${path}" class="curve"/>
    ${turns.map((t) => `<circle class="fold" cx="${x(t.s)}" cy="${y(t.value)}" r="4.4"/>`).join('')}
    ${matches.map((t, i) => `<circle class="hit" cx="${x(t.s)}" cy="${y(t.value)}" r="4"/><text x="${x(t.s)}" y="${y(t.value) + 22}">${label(i)}</text>`).join('')}
    <line id="cursor" y1="2" y2="100%"/><circle id="dot" r="6"/>`
    cursor(curve.at(s).value)
  }
  function cursor(z: number) {
    const bar = svg.querySelector('line')!,
      p = svg.querySelector('#dot')!
    bar.setAttribute('x1', String(x(s)))
    bar.setAttribute('x2', String(x(s)))
    p.setAttribute('cx', String(x(s)))
    p.setAttribute('cy', String(y(z)))
  }
  function display() {
    const q = curve.at(s),
      f = turns.find((t) => Math.abs(t.s - s) < 1e-8)
    const index = matches.findIndex(
      (m) => Math.abs(m.s - s) < 1e-8 || (m.s === 0 && Math.abs(curve.length - s) < 1e-8),
    )
    const other = extended.findIndex((m) => Math.abs(m.s - s) < 1e-8)
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(index === i || other === i)))
    extend.disabled = index < 0 && other < 0
    extend.textContent = other < 0 ? 'Extend leg 5 by 0.01' : 'Restore lengths'
    extend.onclick = () => seek(other < 0 ? extended[index]!.s : matches[other]!.s)
    const delta = other < 0 ? 0 : q.point[8]! - matches[other]!.height
    get('output').textContent = other < 0 ? '' : 'Δ height ' + (delta > 0 ? '+' : '') + delta.toFixed(5)

    slider.value = String(s / curve.length)
    get('#length').textContent = fmt(q.value)
    get('#height').textContent = fmt(q.point[8]!)
    get('#status').textContent = f
      ? (f.second > 0 ? 'Minimum' : 'Maximum') + ' · dℓ/ds = 0'
      : other >= 0
        ? 'Pose ' + label(other) + ' · extended'
        : index >= 0
          ? 'Pose ' + label(index) + ' · original lengths'
          : (q.rate > 0 ? 'Extending' : 'Shortening') + ' leg 5'
    view.draw(q.point, ghost.checked)
    cursor(q.value)
  }
  function seek(t: number) {
    cancelAnimationFrame(animation)
    playing = false
    play.textContent = 'Play loop'
    s = t
    display()
  }
  function frame(now: number) {
    if (!playing) return
    s = (s + (Math.min(now - previous, 60) * curve.length) / 22000) % curve.length
    previous = now
    display()
    animation = requestAnimationFrame(frame)
  }
  play.onclick = () => {
    if (playing) return seek(s)
    playing = true
    play.textContent = 'Pause'
    previous = performance.now()
    animation = requestAnimationFrame(frame)
  }
  fold.onclick = () => seek((turns.find((f) => f.s > s + 1e-7) ?? turns[0]!).s)
  get('#reset').onclick = view.reset
  slider.oninput = () => seek(slider.valueAsNumber * curve.length)
  ghost.onchange = display
  function jump(event: PointerEvent) {
    const u = event.clientX - svg.getBoundingClientRect().left
    const snap = [...matches, ...turns].sort((a, b) => Math.abs(x(a.s) - u) - Math.abs(x(b.s) - u))[0]!
    seek(
      Math.abs(x(snap.s) - u) < 7
        ? snap.s
        : Math.max(0, Math.min(1, (u - 10) / (svg.clientWidth - 20))) * curve.length,
    )
  }
  svg.onpointerdown = (e) => {
    svg.setPointerCapture(e.pointerId)
    jump(e)
  }
  svg.onpointermove = (e) => {
    if (svg.hasPointerCapture(e.pointerId)) jump(e)
  }
  play.disabled = fold.disabled = slider.disabled = false
  new ResizeObserver(plot).observe(svg)
  plot()
  seek(0)
}
requestAnimationFrame(() =>
  run().catch((e) => {
    get('#choices').textContent = 'Unable to load the study. ' + String(e)
  }),
)
