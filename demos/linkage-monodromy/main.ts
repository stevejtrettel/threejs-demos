import { platformLoop } from '../../experiments/math/linkages/platform.ts'
import { squareLoop } from '../../experiments/math/linkages/monodromy.ts'
import { certifyLoop } from '../../experiments/math/linkages/certificate.ts'
import { scene } from '../linkage-branches/scene.ts'
import '../linkage-branches/style.css'
import './style.css'

const get = <E extends HTMLElement = HTMLElement>(s: string) => document.querySelector<E>(s)!
document.title = 'Monodromy · A loop in leg lengths'
document.body.innerHTML = `
<header><a href="../linkage-branches/">← Same lengths, four poses</a><a href="../root-braids/">Complex monodromy →</a></header>
<main>
<section class="stage"><canvas aria-label="Six-leg platform. Drag to rotate."></canvas>
<div class="view"><label><input type="checkbox" checked> Show starting pose</label><button id="reset">Reset view</button></div>
</section>
<section class="info">
<h1>A loop in leg lengths</h1>
<p>Move one leg at a time around the square. All six lengths return to their starting values. Where does the red joint end up?</p>
<div class="modes">
<button>From A</button><button>Reverse from C</button><button>Second lap</button><button>Small loop</button>
</div>
<div class="readings">
<svg viewBox="0 0 180 165" role="img" aria-label="Changes in squared length of legs 5 and 6">
<path d="M37 20 H159 V142 H37 Z" class="level"/>
<text x="98" y="12" class="five">Leg 5² →</text>
<text transform="translate(17 81) rotate(-90)" class="six">Leg 6² →</text>
<text x="98" y="161" id="scale"></text>
<path id="trail" class="curve"/>
<circle cx="37" cy="20" r="5" class="hit"/>
<circle id="dot" r="6"/>
</svg>
<div class="metrics">
<div>Leg 5 <b id="five" class="five"></b></div>
<div>Leg 6 <b id="six" class="six"></b></div>
<div>Height <b id="z"></b></div>
<div>Δ height <b id="delta"></b></div>
</div>
</div>
<p id="proof">Checking the path…</p>
</section></main>
<section class="plot">
<div class="playback">
<button id="play" disabled>Play</button><button id="next" disabled>Next corner</button>
<button id="finish" disabled>Go to end</button>
<div class="live" id="status"></div>
</div>
<svg id="graph" role="img" aria-label="Red joint height as you move around the square"></svg>
<input type="range" min="0" max="4" step="any" value="0" disabled aria-label="Travel around the square">
<div class="legend"><span>Red joint height · One leg moves per interval</span><span id="progress"></span></div>
</section>`

async function run() {
  const P = platformLoop()
  const cases = [
    { start: 0, reverse: false, side: 2 },
    { start: 2, reverse: true, side: 2 },
    { start: 2, reverse: false, side: 2 },
    { start: 0, reverse: false, side: 0.125 },
  ]
  const paths = cases.map((options) => squareLoop(P, options))
  const proofs = paths.map((path, i) =>
    path.complete && path.arrival >= 0
      ? certifyLoop(path.samples, P.matches[cases[i].start].point, P.matches[path.arrival].point)
      : null,
  )
  const fold = platformLoop(5, { direction: -1 }, P.matches[2].point).turns[0]
  const view = await scene(get<HTMLCanvasElement>('canvas'), P, 5)
  const ghost = get<HTMLInputElement>('[type=checkbox]'),
    slider = get<HTMLInputElement>('[type=range]')
  const graph = document.querySelector<SVGSVGElement>('#graph')!
  const play = get<HTMLButtonElement>('#play'),
    next = get<HTMLButtonElement>('#next'),
    finish = get<HTMLButtonElement>('#finish')
  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('.modes button'))
  let index = 0,
    t = 0,
    playing = false,
    last = 0,
    frame = 0
  const fmt = (z: number) => z.toFixed(4)
  const label = (i: number) => 'ABCD'[i]
  const x = (s: number) => 12 + (s / 4) * (graph.clientWidth - 24)
  const y = (h: number) => 12 + ((hi - h) / (hi - lo)) * (graph.clientHeight - 40)
  let hi = 3,
    lo = 1
  function draw() {
    const path = paths[index],
      { side, start } = cases[index]
    const { input, point } = path.at(t)
    const origin = P.matches[start],
      h = point[8]
    const length = (i: number) => fmt(Math.sqrt(P.lengths[i] ** 2 + input[12 + i]))
    get('#five').textContent = length(4)
    get('#six').textContent = length(5)
    get('#z').textContent = fmt(h)
    get('#delta').textContent = (h > origin.height ? '+' : '') + fmt(h - origin.height)
    view.draw(point, ghost.checked, origin.point)
    slider.value = String(t)
    const xy = (p: Float64Array) => [37 + (p[16] / side) * 122, 20 - (p[17] / side) * 122]
    const [u, v] = xy(input)
    get('#dot').setAttribute('cx', String(u))
    get('#dot').setAttribute('cy', String(v))
    const corners = path.vertices.slice(0, Math.ceil(t))
    get('#trail').setAttribute('d', 'M' + [...corners.map(xy), [u, v]].join(' L'))
    const line = graph.querySelector('#cursor')!,
      dot = graph.querySelector('circle')!
    line.setAttribute('x1', String(x(t)))
    line.setAttribute('x2', String(x(t)))
    dot.setAttribute('cx', String(x(t)))
    dot.setAttribute('cy', String(y(h)))
    const done = t === path.end.t
    next.disabled = finish.disabled = done
    play.textContent = playing ? 'Pause' : done ? 'Replay' : 'Play'
    get('#status').textContent = done
      ? path.complete
        ? 'Same lengths · Pose ' + label(path.arrival)
        : 'Stopped near the fold'
      : t === 0
        ? 'Start · Pose ' + label(start)
        : 'Moving leg ' + ((Math.floor(t) % 2 === 0) !== cases[index].reverse ? 6 : 5)
    get('#progress').textContent = (25 * t).toFixed(1) + '% of loop'
  }
  function plot() {
    const { samples, end, complete } = paths[index],
      h = samples.map((s) => s.point[8])
    const pad = Math.max(0.008, (Math.max(...h) - Math.min(...h)) * 0.08)
    hi = Math.max(...h) + pad
    lo = Math.min(...h) - pad
    const bottom = graph.clientHeight - 23
    graph.innerHTML = `
    <path class="level" d="M${x(0)} ${y(h[0])} H${x(4)}"/>
    ${[0, 1, 2, 3, 4].map((i) => `<path class="grid" d="M${x(i)} 10 V${bottom}"/><text x="${x(i)}" y="${bottom + 17}">${i === 0 ? label(cases[index].start) : i === 4 && complete ? label(paths[index].arrival) : i}</text>`).join('')}
    <path class="curve" d="M${samples.map((s, i) => x(s.t) + ',' + y(h[i])).join(' L')}"/>
    ${complete ? '' : `<text x="${x((end.t + 4) / 2)}" y="${bottom / 2}">Tracking stopped near the fold</text>`}
    <line id="cursor" y1="4" y2="${bottom}"/><circle r="5" fill="#c94a2b"/>`
    draw()
  }
  function seek(s: number) {
    playing = false
    cancelAnimationFrame(frame)
    t = Math.min(paths[index].end.t, Math.max(0, s))
    draw()
  }
  function choose(i: number) {
    playing = false
    cancelAnimationFrame(frame)
    index = i
    t = 0
    const { side, start } = cases[i],
      path = paths[i],
      proof = proofs[i]
    buttons.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)))
    get('#scale').textContent = 'Side length ' + side
    get('#proof').textContent = proof?.valid
      ? 'Certified · ' +
        label(start) +
        ' → ' +
        label(path.arrival) +
        '. The lift stays nonsingular along all four edges.'
      : i === 2 && !path.complete
        ? 'From C, leg 6 reaches a minimum near ' +
          fold.value.toFixed(5) +
          '. The square asks it to shorten further. This fold is numerical.'
        : 'Path unverified.'
    plot()
  }
  function tick(now: number) {
    if (!playing) return
    const end = paths[index].end.t
    t = Math.min(end, t + Math.min(now - last, 60) / 3000)
    last = now
    if (t === end) playing = false
    draw()
    if (playing) frame = requestAnimationFrame(tick)
  }
  play.onclick = () => {
    if (playing) return seek(t)
    if (t === paths[index].end.t) t = 0
    playing = true
    last = performance.now()
    frame = requestAnimationFrame(tick)
  }
  next.onclick = () => seek(Math.floor(t) + 1)
  finish.onclick = () => seek(paths[index].end.t)
  buttons.forEach((b, i) => (b.onclick = () => choose(i)))
  slider.oninput = () => seek(slider.valueAsNumber)
  ghost.onchange = draw
  get('#reset').onclick = view.reset
  function jump(e: PointerEvent) {
    seek((4 * (e.clientX - graph.getBoundingClientRect().left - 12)) / (graph.clientWidth - 24))
  }
  graph.onpointerdown = (e) => {
    graph.setPointerCapture(e.pointerId)
    jump(e)
  }
  graph.onpointermove = (e) => {
    if (graph.hasPointerCapture(e.pointerId)) jump(e)
  }
  slider.disabled = play.disabled = false
  choose(0)
  new ResizeObserver(plot).observe(graph)
}
run().catch((e) => (get('#proof').textContent = 'Unable to load study. ' + String(e)))
