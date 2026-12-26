import { linearize } from 'kit/math/functions'
import { cover } from '../../experiments/math/monodromy/cover.ts'
import { braid, colors, type Route } from './braid.ts'
import './style.css'

const get = <E extends HTMLElement = HTMLElement>(s: string) => document.querySelector<E>(s)!
document.title = 'Braiding the roots · Complex monodromy'
document.body.innerHTML = `
<header><a href="../linkage-monodromy/">← Platform monodromy</a><span>Complex algebraic geometry</span></header>
<div class="title"><h1>Braiding the roots</h1>
<div class="toggle"><button id="three">Cubic</button><button id="five">Quintic</button></div></div>
<main>
<section class="left">
<div class="bar"><em id="formula"></em><button id="reset">Reset view</button></div>
<div class="stage"><div class="cursor"></div><canvas aria-label="Three-dimensional root braid. Drag up or down to rotate."></canvas><div class="labels"></div></div>
<div class="bar muted"><span>Drag vertically to rotate</span><span>Loop progress →</span></div>
<input type="range" aria-label="Progress through the loops" value="0" min="0" max="1" step="any" disabled>
<div class="bar"><button id="play" disabled>Play</button><button id="next" disabled>Next loop</button><button id="end" disabled>Finish</button><span id="status"></span></div>
<div class="result"><div><small>Final permutation</small><div id="perm"></div></div><div id="group"></div></div>
</section>
<section class="right">
<h2>Build a path</h2>
<p>Loop around a branch value of <i>w</i>. Each loop swaps two roots. Try changing the order.</p>
<div id="generators" class="buttons"></div>
<div id="word"></div>
<div class="buttons"><button id="flip">Reverse order</button><button id="undo">Undo</button><button id="clear">Clear</button></div>
<div class="charts">
<div><small>Parameter w</small><svg id="parameter" viewBox="-100 -100 200 200" role="img" aria-label="Loops around the branch values"></svg></div>
<div><small>Roots z</small><svg id="roots" viewBox="-100 -100 200 200" role="img" aria-label="Moving roots in the complex plane"></svg></div>
</div>
<div class="read"><span>Root A</span><output id="value"></output></div>
<div class="read"><span>Derivative dz/dw at A</span><output id="derivative"></output></div>
</section>
</main>
<footer id="note">Tracking roots and verifying the paths…</footer>`

const tag = (j: number) => 'ABCDE'[j]
const button = (id: string) => get<HTMLButtonElement>('#' + id)
const svg = (id: string) => document.querySelector<SVGSVGElement>('#' + id)!
const display = (z: Float64Array) => {
  const a = Math.abs(z[0]!) < 0.00005 ? 0 : z[0],
    b = Math.abs(z[1]!) < 0.00005 ? 0 : z[1]
  return a!.toFixed(4) + (b! < 0 ? ' − ' : ' + ') + Math.abs(b!).toFixed(4) + 'i'
}
const point = (z: Float64Array, scale: number) => [scale * z[0]!, -scale * z[1]!]
const axes = '<path class="axes" d="M-98 0H98 M0 -98V98"/>'
const dot = (p: number[], color: string, r: number) =>
  `<circle cx="${p[0]}" cy="${p[1]}" r="${r}" fill="${color}" stroke="white" stroke-width="1.6"/>`
const cycles = (p: readonly number[]) => {
  const visited = new Set<number>(),
    parts: string[] = []
  for (let i = 0; i < p.length; i++) {
    if (visited.has(i) || p[i] === i) continue
    const labels = []
    for (let j = i; !visited.has(j); j = p[j]!) {
      visited.add(j)
      labels.push(tag(j))
    }
    parts.push('(' + labels.join(' ') + ')')
  }
  return parts.join(' ') || 'Identity'
}

async function run() {
  const view = await braid(get('.stage'))
  let P: ReturnType<typeof cover>, path: Route, word: number[], names: string[]
  let t = 0,
    playing = false,
    last = 0,
    frame = 0
  const slider = get<HTMLInputElement>('input')
  const scale = () => 57 / (P.roots.length - 1)
  function plot() {
    const w = svg('parameter'),
      z = svg('roots')
    w.innerHTML =
      axes +
      P.generators
        .map((g, i) => {
          const [x, y] = point(g.critical, scale())
          return `<path data-loop="${i}" class="loop" d="M${g.vertices.map(p => point(p, scale())).join(' L')}"/>
      <path class="cross" d="M${x! - 4} ${y! - 4}l8 8m-8 0l8 -8"/>`
        })
        .join('') +
      '<g id="moving"></g>'
    const lines = P.roots.map(() => [] as string[])
    for (let j = 0; j <= path.length * 64; j++)
      path.at(j / 64).points.forEach((q, i) => lines[i]!.push(point(q, 42).join(',')))
    z.innerHTML =
      axes +
      lines
        .map((line, i) => `<path stroke="${colors[i]}" class="trace" d="M${line.join(' L')}"/>`)
        .join('') +
      '<g id="dots"></g>'
  }
  function displayTime() {
    const { points, parameter: w } = path.at(t),
      k = Math.floor(t)
    for (const p of svg('parameter').querySelectorAll('path.loop')) {
      const i = Number(p.getAttribute('data-loop'))
      p.setAttribute(
        'class',
        'loop' + (i === word[k] ? ' active' : word.includes(i) ? ' planned' : ''),
      )
    }
    svg('parameter').querySelector('#moving')!.innerHTML = dot(point(w, scale()), '#142f43', 5.7)
    svg('roots').querySelector('#dots')!.innerHTML = points
      .map((z, i) => dot(point(z, 42), colors[i]!, 5.7))
      .join('')
    view.seek(t)
    get('#value').textContent = display(points[0]!)
    const local = P.branch(points[0]!, w)
    get('#derivative').textContent = display(linearize(local.lift, w).push([1, 0]))
    const done = t === path.length
    get('#status').textContent = !word.length
      ? 'Choose a loop'
      : done
        ? 'Back at w = 0'
        : 'Loop ' + (k + 1) + ' of ' + word.length
    get('#word')
      .querySelectorAll('span')
      .forEach((s, i) => s.classList.toggle('current', k === i))
    button('play').textContent = playing ? 'Pause' : done && word.length ? 'Replay' : 'Play'
    button('next').disabled = button('end').disabled = done
    slider.value = String(t)
  }
  function stop() {
    cancelAnimationFrame(frame)
    playing = false
  }
  function seek(s: number) {
    stop()
    t = Math.min(path.length, s)
    displayTime()
  }
  function edit(next: number[]) {
    stop()
    word = next
    path = P.route(word)
    view.set(path)
    get('#word').innerHTML =
      word.map(i => '<span>' + names[i] + '</span>').join(' → ') || 'No loops yet'
    get('#perm').innerHTML = path.permutation
      .map((j, i) => `<span style="color:${colors[i]}">${tag(i)} → ${tag(j)}</span>`)
      .join('')
    get('#group').innerHTML =
      '<small>Cycle notation</small><div>' + cycles(path.permutation) + '</div>'
    button('undo').disabled =
      button('clear').disabled =
      button('play').disabled =
      slider.disabled =
        !word.length
    button('flip').disabled = word.length < 2
    get('#generators')
      .querySelectorAll('button')
      .forEach(b => (b.disabled = word.length >= 8))
    slider.max = String(path.length || 1)
    plot()
    seek(0)
  }
  function select(n: 3 | 5) {
    P = cover(n)
    names = n === 3 ? ['−2', '+2'] : ['−4', '+4', '+4i', '−4i']
    get('#formula').textContent = n === 3 ? 'z³ − 3z = w' : 'z⁵ − 5z = w'
    button('three').setAttribute('aria-pressed', String(n === 3))
    button('five').setAttribute('aria-pressed', String(n === 5))
    const controls = get('#generators')
    controls.replaceChildren()
    names.forEach((name, i) => {
      const b = document.createElement('button')
      b.textContent = '↺ ' + name
      b.title = 'Append loop around ' + name + ' · swap ' + cycles(P.generators[i]!.permutation)
      b.onclick = () => edit([...word, i])
      controls.append(b)
    })
    get('#note').textContent =
      'Starting from z = 0, continuation found all ' +
      n +
      ' roots. The verified swaps generate all ' +
      P.elements.length +
      ' permutations. Gold crosses mark the branch values.'
    edit(n === 3 ? [0, 1] : [0, 1, 2, 3])
  }
  function tick(now: number) {
    t = Math.min(path.length, t + Math.min(60, now - last) / 4000)
    last = now
    if (t === path.length) playing = false
    displayTime()
    if (playing) frame = requestAnimationFrame(tick)
  }
  button('play').onclick = () => {
    if (playing) return seek(t)
    if (t === path.length) t = 0
    playing = true
    last = performance.now()
    frame = requestAnimationFrame(tick)
  }
  button('next').onclick = () => seek(Math.floor(t) + 1)
  button('end').onclick = () => seek(path.length)
  button('reset').onclick = view.reset
  button('three').onclick = () => select(3)
  button('five').onclick = () => select(5)
  button('flip').onclick = () => edit([...word].reverse())
  button('undo').onclick = () => edit(word.slice(0, -1))
  button('clear').onclick = () => edit([])
  slider.oninput = () => seek(slider.valueAsNumber)
  select(3)
}
run().catch(e => (get('#note').textContent = 'Unable to load the study. ' + String(e)))
