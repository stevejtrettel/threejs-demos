import './style.css'
import { webgpu } from '../_shared/studies/field.ts'
import { examples, field, parse, type Point, type Box } from './field.ts'
import { follow, resolve, strictTransform, project, type Lift } from './blowup.ts'
import { graph } from './shader.ts'
import { correct, survey, trace, distance, type Step } from './search.ts'

document.title = 'Finding a curve · Steve Trettel'
document.body.innerHTML = `<main>
<aside><header><a href="../implicit-curves/">← Plane curves</a><button id="why">The mathematics</button></header>
<h1>Finding a <em>curve</em></h1>
<p id="intro">Click near a curve to find a point on it. Watch two tracers follow the branch in opposite directions.</p>
<select aria-label="Example" id="example">${examples.map((e, i) => '<option value="' + i + '">' + e.name + '</option>').join('')}<option value="-1" disabled>Custom equation</option></select>
<form id="edit"><label for="expr">F(x, y) = 0</label><div><input id="expr" spellcheck="false" maxlength="240" autocomplete="off"><button>Apply</button></div><small id="warning" role="alert"></small></form>
<nav><button>Trace</button><button>Cells</button><button>Shader</button></nav>
<div id="resolution" hidden>
<div class="buttons"><button id="stop">Stop</button><button id="continue">Continue</button><select id="chart" aria-label="Blow-up chart"></select></div>
<div id="formula"></div></div>
<div class="sliders">
<label>Parameter a <output id="paramOut"></output><input id="param" type="range" min=".15" max="1.65" step=".01"></label>
<label>Depth <output id="depthOut"></output><input id="depth" type="range" min="2" max="9" value="6"></label>
<label>Max step <output id="stepOut"></output><input id="step" type="range" min=".01" max=".25" step=".005" value=".14"></label>
</div>
<div class="buttons"><button id="play">Pause</button><button id="next">Step →</button><button id="focus">Zoom in</button><button id="reset">Reset view</button></div>
<p id="readout" role="status">Preparing WebGPU…</p></aside>
<section><div id="plot"><canvas id="graph"></canvas><canvas id="overlay" aria-label="Click to trace a branch"></canvas></div>
<footer><span id="legend"></span><span id="zoom"></span></footer></section>
<dialog><form method="dialog"><button>Close</button></form><h2>Finding the zero set</h2>
<p>Enter an expression equal to zero using x, y, a, numbers, +, −, *, positive integer powers, sin and cos. Use explicit multiplication and radians. Try <code>sin(4*x)+cos(5*y)-a</code>.</p>
<h3>Trace</h3><p>From your click, take successive normal steps −F ∇F / ‖∇F‖². If this fails or travels too far, retry from the nearest sampled edge root. This is a local projection and can select a neighboring branch.</p>
<p>Rotate the normal a quarter turn and predict a point at distance h along the tangent. Correct along the original normal with scalar Newton steps. Reduce h if the correction, turning angle or gradient change is too large. A dashed segment shows a prediction and pink marks the correction. The gradient uses centered differences.</p>
<p>The two fronts stop when they meet with aligned normals and a checked midpoint, leave the view, exhaust their budget or fail to advance. Near a singularity the direction can be ambiguous. Closure and singularity detection are numerical tests.</p>
<h3>Resolving a singularity</h3><p><a href="../intersection/">Trace the lifted cubic in 3D ↗</a> · <a href="../blow-ups/">Automatic blow-ups ↗</a></p>
<p>Stop runs the numerical tracer in the plane. Continue uses an exact local model for equations of the form y² = x²ᵏ(b + cx) with real branches at the origin. Start on a regular part of the curve. The colored lines show the two directions from that point.</p>
<p>Write y = xv. Cancel the common x² factor in the equation and retain the resulting curve even at x = 0. This strict transform meets the dashed exceptional line at the limiting slopes. A node gives two distinct points. At a tacnode both slopes are zero, so divide by x again. Now y/x² distinguishes the two quadratic terms. Try cubic contact and see why one more step is needed.</p>
<p>In the final chart v = y/xᵏ we have v² = b + cx. When c ≠ 0 trace with parameter v. Otherwise follow one horizontal line v = ±√b with parameter x. Return to the plane by multiplying by xᵏ. A cusp has a regular lift but zero projected velocity at the tip. A vertical tangent on an already smooth curve needs no blow-up.</p>
<p>The plot in a lifted chart shows the same samples with a separate frame. Switch back to Plane to pan, zoom or pick a new seed. This chart covers the indicated polynomial family at the origin. Other singularities still require analysis.</p>
<h3>Cells</h3><p>Evaluate the expression on a square using interval arithmetic. Discard it if the range excludes zero. Otherwise split it into four. Gold cells have two sign-changing edges at the chosen depth. Bisection locates the white edge samples. Pink cells remain unresolved, including contacts at corners, ambiguous crossings and boxes left at the work limit.</p>
<p>Trigonometric bounds use a Lipschitz estimate with padding for roundoff. These are numerical bounds, without formal certification. Two crossings do not exclude a hidden extra loop. Try Tiny rings at depth 5, then increase the depth.</p>
<h3>Shader</h3><p>WebGPU estimates pixel distance from the function and screen derivatives. At singularities this can produce false strokes. Compare the independent trace and edge samples. Zoom with the wheel, drag to pan and double-click to restore the view.</p></dialog></main>`
const el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement
const canvas = el('overlay') as HTMLCanvasElement,
  ctx = canvas.getContext('2d')!
const select = el('example') as HTMLSelectElement
const plot = graph(await webgpu(el('graph') as HTMLCanvasElement, el('readout')))
const val = (s: string) => input(s).valueAsNumber
const home = (): Box => ({ x: 0, y: 0, h: 2 })
let view = home(),
  seed: Point = { x: 0, y: 0 },
  expr = parse('x'),
  mode = 0
let cells: ReturnType<typeof survey>,
  path: ReturnType<typeof trace>,
  fallback = false
let cursor = 0,
  playing = true,
  dirty = true,
  last = 0
const chart = el('chart') as HTMLSelectElement
let lift: Lift | null = null,
  lifted: ReturnType<typeof follow> = null,
  level = 0,
  continuing = true
function displayBox(): Box {
  if (!level || !lift) return view
  let h = 2
  if (lifted)
    for (const side of [lifted.left, lifted.right])
      for (const p of side.points) {
        const q = project(p, lift, level)
        h = Math.max(h, 1.12 * Math.abs(q.x), 1.12 * Math.abs(q.y))
      }
  return { x: 0, y: 0, h }
}
let displayed: typeof expr | undefined,
  chartKey = ''
function display() {
  const current = mode === 0 && lift
  el('resolution').hidden = !current
  if (!current || !continuing) level = 0
  if (current) {
    const { k, b, c } = current
    const variable = (j: number) => (j === 1 ? 'y/x' : 'y/x^' + j)
    if (chart.options.length !== k + 1) {
      chart.replaceChildren(new Option('Plane', '0'))
      for (let j = 1; j <= k; j++) chart.add(new Option(j + ' · ' + variable(j), String(j)))
    }
    chart.value = String(level)
    chart.disabled = !continuing
    for (const id of ['stop', 'continue'])
      el(id).setAttribute('aria-pressed', String(continuing === (id === 'continue')))
    const power = 2 * (k - level)
    const show = (n: number) => String(Number(n.toPrecision(4)))
    const term = (Math.abs(c) === 1 ? '' : show(Math.abs(c))) + 'x'
    const linear = b ? show(b) + (c ? (c > 0 ? ' + ' : ' − ') + term : '') : (c < 0 ? '−' : '') + term
    const rhs = power ? 'x^' + power + ' · (' + linear + ')' : linear
    el('formula').textContent = !continuing
      ? 'Plane tracer · stop at an unresolved point'
      : level
        ? 'v² = ' +
          rhs +
          '   ·   ' +
          (level < k
            ? level === k - 1 && b
              ? 'node'
              : 'shared tangent'
            : b
              ? 'two lifts'
              : 'one smooth lift')
        : !b
          ? 'Cusp · projected speed vanishes'
          : k === 1
            ? 'Node · distinct tangent lines'
            : 'Shared tangent · compare ' + variable(k)
  }
  if (mode === 0)
    el('legend').innerHTML =
      current && continuing
        ? '<b>●</b> Forward &nbsp; <i>●</i> Backward &nbsp; <strong>○</strong> Over origin'
        : '<b>●</b> Forward &nbsp; <i>●</i> Backward &nbsp; <strong>●</strong> Correction'
  const key = level ? level + '|' + val('param') : 'plane'
  if (displayed !== expr || key !== chartKey) {
    plot.equation(level && lift ? strictTransform(lift, level) : expr)
    displayed = expr
    chartKey = key
  }
  input('focus').disabled = !!level
  canvas.style.cursor = level ? 'default' : 'crosshair'
  plot.draw(displayBox(), val('param'), [0.38, 0, 1][mode]!)
  el('zoom').textContent = level ? 'x = 0 · exceptional line' : (2 / view.h).toFixed(2) + '×'
  dirty = true
}
chart.onchange = () => {
  level = +chart.value
  display()
}
for (const id of ['stop', 'continue'])
  el(id).onclick = () => {
    continuing = id === 'continue'
    level = 0
    retrace()
    refresh(true, false)
  }
const tabs = document.querySelectorAll<HTMLButtonElement>('nav button')
function limit() {
  if (mode === 0 && lift && continuing)
    return lifted ? Math.max(lifted.left.points.length, lifted.right.points.length) - 1 : 0
  return mode === 1
    ? val('depth')
    : path
      ? Math.max(path.left.steps.length, path.right.steps.length) + path.start.points.length
      : 0
}
function playback(on: boolean) {
  playing = on && limit() > 0 && mode !== 2
  el('play').textContent = playing ? 'Pause' : cursor >= limit() ? 'Replay' : 'Play'
  input('next').disabled = mode === 2 || cursor >= limit()
  input('play').disabled = mode === 2 || !limit()
  dirty = true
}
function retrace() {
  const f = field(expr, val('param'))
  const maxStep = (val('step') * view.h) / 2
  lift = resolve(expr, val('param'))
  if (!lift || level > lift.k) level = 0
  lifted = null
  fallback = false
  path = null
  if (continuing && lift) {
    if (seed.x === 0 && seed.y === 0) return
    const start = correct(f, seed, view.h * 0.6)
    if (start) lifted = follow(lift, start.p, view, maxStep)
    if (!lifted && cells.hits.length) {
      const near = cells.hits.filter((p) => Math.abs(p.x) > 1e-7 && distance(p, seed) < view.h * 0.5)
      near.sort((p, q) => distance(p, seed) - distance(q, seed))
      for (const hit of near.slice(0, 8)) {
        const retry = correct(f, hit, view.h * 0.05)
        if (retry) lifted = follow(lift, retry.p, view, maxStep)
        if (lifted) {
          fallback = true
          break
        }
      }
    }
    return
  }
  path = trace(f, seed, view, maxStep)
  if (!path && cells.hits.length) {
    const closest = cells.hits.reduce((p, q) => (distance(p, seed) < distance(q, seed) ? p : q))
    if (distance(closest, seed) < view.h * 0.5) {
      path = trace(f, closest, view, maxStep)
      fallback = !!path
    }
  }
}
function refresh(animate = false, rebuild = true) {
  if (rebuild) {
    cells = survey(field(expr, val('param')), view, val('depth'))
    retrace()
  }
  cursor = animate ? 0 : limit()
  playback(animate)
  display()
  for (const id of ['param', 'depth', 'step'])
    el(id + 'Out').textContent =
      id === 'step' ? ((val(id) * view.h) / 2).toPrecision(3) : String(val(id))
}
function choose(i: number, animate = true) {
  mode = i
  tabs.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)))
  el('intro').textContent = [
    'Click near a curve to find a point on it. Watch two tracers follow the branch in opposite directions.',
    'Split each possible region into four. Pink cells need another look. Increase depth to reveal smaller loops.',
    'Each pixel estimates its distance to the zero set. Compare this fast approximation with the traced branch.',
  ][i]!
  el('legend').innerHTML = [
    '<b>●</b> Forward &nbsp; <i>●</i> Backward &nbsp; <strong>●</strong> Correction',
    '<i>■</i> Crossing &nbsp; <strong>■</strong> Unresolved &nbsp; ○ Edge root',
    'Scroll to zoom · drag to pan',
  ][i]!
  input('step').disabled = i !== 0
  input('depth').disabled = i === 2
  refresh(animate, false)
}
function example() {
  const e = examples[+select.value]!
  view = home()
  seed = { x: e.x, y: e.y }
  input('expr').value = e.formula
  input('param').value = String(e.a)
  el('warning').textContent = ''
  expr = parse(e.formula)
  level = 0
  continuing = true
  refresh(true)
}
select.onchange = example
el('edit').onsubmit = (e) => {
  e.preventDefault()
  try {
    const next = parse(input('expr').value)
    level = 0
    continuing = true
    expr = next
    select.value = '-1'
    el('warning').textContent = ''
    refresh(true)
  } catch (err) {
    el('warning').textContent = String(err)
  }
}
tabs.forEach((b, i) => (b.onclick = () => choose(i)))
el('why').onclick = () => document.querySelector('dialog')!.showModal()
el('play').onclick = () => {
  if (cursor >= limit()) cursor = 0
  playback(!playing)
}
el('next').onclick = () => {
  cursor = Math.min(limit(), Math.floor(cursor) + 1)
  playback(false)
}
function reset() {
  level = 0
  view = home()
  refresh(true)
}
el('reset').onclick = reset
el('focus').onclick = () => {
  const p = lifted && lift ? project(lifted.left.points[0]!, lift) : (path?.start.p ?? seed)
  view = { x: p.x, y: p.y, h: Math.max(0.008, view.h / 4) }
  seed = p
  refresh()
}
for (const id of ['param', 'step', 'depth']) input(id).oninput = () => refresh()
let drag: Point | undefined,
  moved = false
function point(e: MouseEvent) {
  const b = canvas.getBoundingClientRect()
  return {
    x: view.x + view.h * ((2 * (e.clientX - b.left)) / b.width - 1),
    y: view.y + view.h * (1 - (2 * (e.clientY - b.top)) / b.height),
  }
}
canvas.onpointerdown = (e) => {
  if (level) return
  drag = point(e)
  moved = false
  canvas.setPointerCapture(e.pointerId)
}
canvas.onpointermove = (e) => {
  if (!drag || !canvas.hasPointerCapture(e.pointerId)) return
  const q = point(e)
  if (!moved && distance(q, drag) < view.h * 0.01) return
  moved = true
  view.x += drag.x - q.x
  view.y += drag.y - q.y
  refresh()
}
canvas.onpointerup = (e) => {
  if (level) return
  if (!moved) {
    seed = point(e)
    retrace()
    choose(0)
  }
  drag = undefined
}
canvas.ondblclick = reset
canvas.onwheel = (e) => {
  if (level) return
  e.preventDefault()
  const p = point(e)
  view.h = Math.min(
    8,
    Math.max(0.008, view.h * Math.exp(Math.max(-0.3, Math.min(0.3, e.deltaY * 0.002)))),
  )
  const q = point(e)
  view.x += p.x - q.x
  view.y += p.y - q.y
  refresh()
}
const mint = '#6fffe0',
  gold = '#ffbd72',
  pink = '#ff789a'
function draw() {
  const view = displayBox()
  const size = canvas.clientWidth,
    ratio = Math.min(2, devicePixelRatio),
    n = Math.round(size * ratio)
  if (canvas.width !== n) canvas.width = canvas.height = n
  ctx.setTransform(n / size, 0, 0, n / size, 0, 0)
  ctx.clearRect(0, 0, size, size)
  const unit = size / (view.h * 2)
  const X = (x: number) => size / 2 + (x - view.x) * unit,
    Y = (y: number) => size / 2 - (y - view.y) * unit
  function line(points: Point[], color: string, width = 1.5) {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.beginPath()
    for (const p of points) ctx.lineTo(X(p.x), Y(p.y))
    ctx.stroke()
  }
  function dot(p: Point, r: number, color: string) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(X(p.x), Y(p.y), r, 0, 2 * Math.PI)
    ctx.fill()
  }
  const tick = 2 ** Math.round(Math.log2(view.h / 4))
  ctx.font = '11px system-ui'
  ctx.fillStyle = '#7995ad'
  for (let i = -5; i <= 5; i++) {
    const x = tick * (Math.round(view.x / tick) + i),
      y = tick * (Math.round(view.y / tick) + i)
    line(
      [
        { x, y: view.y - view.h },
        { x, y: view.y + view.h },
      ],
      x === 0 ? '#779eb350' : '#779eb321',
      1,
    )
    line(
      [
        { x: view.x - view.h, y },
        { x: view.x + view.h, y },
      ],
      y === 0 ? '#779eb350' : '#779eb321',
      1,
    )
    if (i % 2 === 0 && i !== -4) {
      ctx.fillText(String(+x.toPrecision(5)), X(x) + 4, size - 9)
      ctx.fillText(String(+y.toPrecision(5)), 7, Y(y) - 4)
    }
  }
  const label = el('readout'),
    frame = Math.floor(cursor)
  if (mode === 2) {
    label.textContent = 'TSL · screen-space gradient'
    return
  }
  if (mode === 1) {
    const visible = new Set<number>()
    let empty = 0,
      unknown = 0,
      crossing = 0
    const count = 2 ** frame,
      w = size / count
    for (const cell of cells.leaves) {
      let x = X(cell.x - cell.h),
        y = Y(cell.y + cell.h),
        s = cell.h * unit * 2
      const pending = cell.level > frame
      if (pending) {
        const i = Math.floor(X(cell.x) / w),
          j = Math.floor(Y(cell.y) / w),
          key = i + count * j
        if (visible.has(key)) continue
        visible.add(key)
        x = i * w
        y = j * w
        s = w
      }
      if (!pending && cell.kind === 'empty') empty++
      else {
        if (pending || cell.kind === 'unknown') {
          unknown++
          ctx.fillStyle = '#ff668755'
        } else {
          crossing++
          ctx.fillStyle = '#ffb7578c'
        }
        ctx.fillRect(x, y, s, s)
      }
      ctx.lineWidth = 0.7
      ctx.strokeStyle = '#78a0c44d'
      ctx.strokeRect(x, y, s, s)
    }
    if (frame === limit()) for (const p of cells.hits) dot(p, Math.min(2, w * 0.25), '#edf6ff')
    label.textContent =
      'Level ' +
      frame +
      ' · ' +
      empty +
      ' excluded · ' +
      crossing +
      ' crossing · ' +
      unknown +
      ' unresolved' +
      (cells.limited ? ' · budget reached' : '')
    return
  }
  if (lift && continuing) {
    const model = lift
    if (level) {
      ctx.setLineDash([6, 5])
      line(
        [
          { x: 0, y: -view.h },
          { x: 0, y: view.h },
        ],
        '#ff9bb9',
        1.8,
      )
      ctx.setLineDash([])
      ctx.fillStyle = pink
      ctx.fillText('v = ' + (level === 1 ? 'y/x' : 'y/x^' + level), X(0) + 8, 18)
    }
    const heights = level === model.k && model.b ? [Math.sqrt(model.b), -Math.sqrt(model.b)] : [0]
    for (const y of heights) {
      ctx.strokeStyle = pink
      ctx.lineWidth = 1.8
      ctx.beginPath()
      ctx.arc(X(0), Y(y), 7, 0, 2 * Math.PI)
      ctx.stroke()
    }
    if (!lifted) {
      label.textContent = 'Pick a regular point away from the origin in Plane.'
      return
    }
    const chartPoint = (p: Point) => project(p, model, level)
    let count = 0,
      passes = 0
    for (const side of [lifted.left, lifted.right]) {
      const points = side.points.slice(0, frame + 1),
        color = side === lifted.left ? gold : mint
      count += points.length - 1
      passes += points.filter((p) => p.x === 0).length
      line(points.map(chartPoint), color, 2.6)
      dot(chartPoint(points.at(-1)!), 3.5, color)
    }
    dot(chartPoint(lifted.left.points[0]!), 4, 'white')
    const state =
      frame < limit()
        ? 'tracing'
        : lifted.left.status === 'edge' && lifted.right.status === 'edge'
          ? 'edge'
          : 'step limit'
    label.textContent =
      (fallback ? 'Edge seed · ' : '') +
      state +
      ' · ' +
      count +
      ' steps · ' +
      passes +
      ' origin ' +
      (passes === 1 ? 'pass' : 'passes')
    return
  }
  dot(seed, 4, '#fff')
  if (!path) {
    label.textContent = 'No regular point found nearby. Try another seed.'
    return
  }
  const { start, left, right } = path
  const k = Math.max(0, frame - start.points.length + 1)
  const seedSteps = start.points.slice(0, frame + 1)
  line(seedSteps, pink, 2)
  for (const p of seedSteps) dot(p, 2.6, pink)
  function branch(steps: Step[], color: string) {
    const done = steps.slice(0, k)
    const tip = done.at(-1)?.p ?? start.p
    line([start.p, ...done.map((s) => s.p)], color, 2.6)
    for (const s of done) {
      if (distance(s.p, s.predict) * unit > 1) {
        ctx.setLineDash([3, 3])
        line([s.from, s.predict], '#f3f6ff80', 1)
        ctx.setLineDash([])
        line(s.points, pink, 1.5)
      }
    }
    const active = steps[k]
    if (active) {
      ctx.setLineDash([4, 3])
      line([active.from, active.predict], 'white', 2)
      ctx.setLineDash([])
      dot(active.predict, 3.5, 'white')
      line(active.points, pink, 2.5)
      dot(active.p, 2.6, pink)
    }
    dot(tip, 3.5, color)
    return tip
  }
  if (frame + 1 < start.points.length) {
    label.textContent = 'Projecting the seed · Newton step ' + frame
    return
  }
  const p = branch(left.steps, gold),
    q = branch(right.steps, mint)
  if (frame === limit() && left.status === 'closed') line([p, q], mint, 2.5)
  dot(start.p, 4, 'white')
  const state =
    frame === limit()
      ? left.status === right.status
        ? left.status
        : left.status + ' / ' + right.status
      : 'tracing'
  label.textContent =
    (fallback ? 'Edge seed · ' : '') +
    state +
    ' · ' +
    (Math.min(k, left.steps.length) + Math.min(k, right.steps.length)) +
    ' steps'
}
function animate(now: number) {
  const dt = Math.min(0.06, (now - last) / 1000)
  last = now
  if (playing) {
    const before = Math.floor(cursor)
    cursor = Math.min(limit(), cursor + dt * (mode === 1 ? 2.2 : Math.max(12, limit() / 7)))
    if (before !== Math.floor(cursor)) dirty = true
    if (cursor >= limit()) playback(false)
  }
  if (dirty) {
    draw()
    dirty = false
  }
  requestAnimationFrame(animate)
}
example()
choose(0)
new ResizeObserver(() => {
  display()
  dirty = true
}).observe(canvas)
requestAnimationFrame(animate)
