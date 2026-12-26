import './style.css'
import { examples, nodes, resolve, inherited, type Node } from './tree.ts'
import { format, polynomial, number, type Axis, type Poly } from './polynomial.ts'
import { diagram, expansion } from './diagram.ts'
import { multiplicities } from './embedded.ts'
import { plot, track } from './plot.ts'
import type { Point } from '../find-curve/field.ts'

document.title = 'Automatic blow-ups · Steve Trettel'
document.body.innerHTML = `<main><aside>
<header><a href="../find-curve/">← Find a curve</a><button id="why">The mathematics</button></header>
<h1>Automatic <em>blow-ups</em></h1>
<select id="example" aria-label="Example">${examples.map(([name]) => '<option>' + name + '</option>').join('')}<option disabled>Custom polynomial</option></select>
<form id="edit"><label for="expr">F(x, y) = 0</label><div><input id="expr" spellcheck="false" maxlength="240"><button>Resolve</button></div></form>
<p id="error" role="alert"></p>
<nav id="stop"><button id="smooth">Smooth</button><button id="embedded">Normal crossings</button></nav>
<div class="row"><strong id="label">Resolution tree</strong><small id="count"></small></div>
<div id="dual"></div><small id="weights"></small>
<div id="tree"></div>
<p id="note"></p>
</aside>
<section>
<div id="headline"><div><small id="step"></small><h2 id="equation"></h2></div>
<nav><button id="x">x chart</button><button id="y">y chart</button></nav></div>
<div id="plots">
<div><header>Original curve <span id="point"></span></header><canvas id="plane" aria-label="Original curve and projected trace"></canvas></div>
<div><header>Strict transform <span id="exceptional">s = 0</span></header><canvas id="chart" aria-label="Selected blow-up chart"></canvas></div>
</div>
<div class="row" id="detail"><span id="map"></span><span id="cone"></span></div>
<footer><button id="play">Pause</button><input id="time" aria-label="Position along the branch" type="range" min="0" max="1000" value="500"><button id="visit">At the center</button></footer>
<div id="series" hidden><div class="row"><label><input id="overlay" type="checkbox" checked> Puiseux parametrization</label><label>Order <input id="degree" type="range" min="1" max="12" value="6"><output id="order"></output></label></div><div id="formula"></div><small id="contact"></small></div>
</section>
<dialog><form method="dialog"><button>Close</button></form>
<h2>Resolving a real branch</h2>
<p>Enter a polynomial in x and y with explicit multiplication, parentheses and positive integer powers. The degree limit is nine. Remove repeated factors first. We search the square [−2, 2]².</p>
<h3>Find the centers</h3>
<p>Project onto w = y − tx in two directions. At a singular point the polynomial F(z, tz + w) shares a root with its z derivative. Their resultant vanishes. Compute these projection polynomials with integer determinants and interpolation, remove repeated factors and find real roots numerically. Intersect the candidates and check F, Fₓ and Fᵧ.</p>
<h3>Blow up a point</h3>
<p>Translate the center to the origin. The lowest nonzero homogeneous part is the tangent cone. Its degree m is the multiplicity. Substitute (s, sv) or (sv, s) and cancel sᵐ term by term. The pink line s = 0 represents directions at the old center. Both charts cover diagonal directions. We assign each direction once using a slope of magnitude at most one, favoring x in a tie.</p>
<p>Select a singular row to blow it up. Select a smooth leaf to trace that branch. The gold path comes from ordinary predictor–corrector continuation at the smooth lift, projected through every earlier substitution. The pale curves are sampled independently along rows and columns. Step back up the tree to see the same branch in earlier charts.</p>
<h3>Normal crossings</h3>
<p>Smooth stops once the strict transform is regular. Normal crossings continues until each real lift crosses one exceptional curve transversely, away from the other exceptional curves. Try the cusp. Its first lift is tangent, and its second meets a corner. A third blow-up separates them.</p>
<p>Select an E vertex to see the chart that created it. The graph shows final incidence, with self-intersections underneath. A new exceptional curve starts at −1. Each later blow-up on it decreases that number by one. Blowing up a crossing replaces the edge with two edges. Pink marks the new exceptional line and violet marks an inherited line through the center. B vertices select real branches.</p>
<p>The pullback order is the local multiplicity plus the orders of the divisors at that center. I is the local intersection number of two distinct branches, summed over their common centers using the product of their branch multiplicities.</p>
<h3>Branch series</h3>
<p>Transversality lets us solve for v as a power series in s. Compose the blow-down maps, then change parameter so one original coordinate differs from its center by ±tᵐ. The other coordinate is now a series in a signed mth root. The mint dashes show the truncation for |t| ≤ 0.9. Compare them with the independent gold continuation. The series is local and can diverge away from the center.</p>
<h3>Limits</h3><p>We follow real directions only. An isolated real point can have no real tangent direction. The graph records the real centers visited and uses algebraic self-intersection weights. It need not be a minimal resolution or include complex branches.</p>
<p>Input expansion, candidate validation, coordinate translations and traces use floating point. Coefficients must scale to small integers. Close or ill-conditioned roots can be missed or merged. Depth and work limits leave unresolved points marked. A finite plot is local.</p>
<p>Follow the cusp and its tangent over ℂ in <a href="../homotopy/#4">Homotopy continuation →</a></p>
</dialog></main>`
const el = (id: string) => document.getElementById(id)!
const select = el('example') as HTMLSelectElement
const expr = el('expr') as HTMLInputElement
const time = el('time') as HTMLInputElement
const left = plot(el('plane') as HTMLCanvasElement, 'left'),
  right = plot(el('chart') as HTMLCanvasElement, 'right')
const coords = (p: Point) => '(' + number(p.x) + ', ' + number(p.y) + ')'
let embedded = false
let approx: Point[] | undefined
const degree = el('degree') as HTMLInputElement
const overlay = el('overlay') as HTMLInputElement
function terminal(n: Node) {
  return n.m === 1 && !n.charts && !n.limited
}
let poly: Poly = [],
  tree: Node[] = [],
  list: Node[] = [],
  center: Node | undefined,
  leaf: Node | undefined
let axis: Axis = 'x',
  data: ReturnType<typeof track> = null,
  t = 0.25,
  playing = true
function play(on: boolean) {
  playing = on
  el('play').textContent = on ? 'Pause' : 'Play'
}
function seek(u: number) {
  t = u
  play(false)
  paint()
}
function paint() {
  left.draw(data, t, overlay.checked ? approx : undefined)
  right.draw(data, t)
  time.value = String(Math.round(t * 1000))
}
function choose(node: Node, dir?: Axis) {
  center = terminal(node) ? node.parent! : node
  axis = dir ?? (node === center ? center.children[0]?.axis : node.axis) ?? 'x'
  const choices = center.children.filter(c => c.axis === axis)
  const options = nodes(choices)
  leaf = terminal(node) ? node : leaf && options.includes(leaf) ? leaf : options.find(terminal)
  t = 0.25
  play(!!leaf)
  render()
}
function render() {
  const root = el('tree')
  root.hidden = embedded
  el('dual').hidden = el('weights').hidden = !embedded
  el('smooth').setAttribute('aria-pressed', String(!embedded))
  el('embedded').setAttribute('aria-pressed', String(embedded))
  el('label').textContent = embedded ? 'Dual graph' : 'Resolution tree'
  const graph = embedded ? diagram(el('dual'), tree, center, leaf, choose) : undefined
  const d = graph?.selected
  el('weights').textContent = list.some(n => n.limited)
    ? 'Incomplete graph · work limit reached'
    : d
      ? 'E' + d.id + ' · self-intersection ' + d.weight + ' · pullback order ' + d.total
      : ''

  root.replaceChildren()
  const selected = new Set<Node>()
  for (let q = leaf; q; q = q.parent) selected.add(q)
  for (const n of list) {
    const btn = document.createElement('button')
    btn.style.paddingLeft = 10 + Math.min(6, n.depth) * 16 + 'px'
    btn.className = n.m === 1 ? 'smooth' : ''
    btn.setAttribute('aria-pressed', String(n === center))
    if (selected.has(n)) btn.classList.add('path')
    const title = n.parent ? n.axis + ' · v = ' + number(n.center.y) : coords(n.center)
    const state = n.limited ? 'limit' : n.m === 1 ? 'smooth' : 'm = ' + n.m
    btn.innerHTML = '<span>' + (n.depth ? '↳ ' : '') + title + '</span><small>' + state + '</small>'
    btn.onclick = () => choose(n)
    root.append(btn)
  }
  const c = center
  const chart = c?.charts?.[axis] ?? null
  const children = c?.children.filter(n => n.axis === axis) ?? []
  const stage = children.find(n => selected.has(n))
  data = leaf && stage ? track(leaf, stage) : null
  let orig = c
  while (orig?.parent) orig = orig.parent
  left.base(
    poly,
    tree.map(n => n.center),
    orig?.center,
  )
  const old = c && inherited(c, axis)
  right.base(
    chart,
    children.map(n => n.center),
    stage?.center,
    !!old && embedded,
  )
  for (const name of ['x', 'y']) {
    el(name).setAttribute('aria-pressed', String(axis === name))
    ;(el(name) as HTMLButtonElement).disabled = !c?.charts
  }
  for (const id of ['play', 'visit', 'time']) (el(id) as HTMLInputElement).disabled = !data
  const branches = list.filter(terminal).length
  el('count').textContent = branches + ' smooth ' + (branches === 1 ? 'lift' : 'lifts')
  el('step').textContent = c
    ? 'Blow-up ' +
      (c.depth + 1) +
      ' · center ' +
      coords(c.center) +
      ' · cancel s' +
      (c.m === 2 ? '²' : '^' + c.m)
    : 'Search complete'
  el('equation').textContent = chart
    ? format(chart, 's', 'v') + ' = 0'
    : c
      ? 'Depth limit'
      : 'No singularity found'
  el('exceptional').hidden = !chart
  el('exceptional').textContent = d
    ? 'E' + d.id + ' · s = 0' + (old ? '  /  E' + graph?.divisors.get(old)?.id + ' · v = 0' : '')
    : 's = 0'
  el('series').hidden = !embedded || !leaf
  if (graph && leaf)
    el('contact').textContent = [
      'B' + graph.branch + ' · multiplicity ' + Math.max(...multiplicities(leaf).values()),
      ...graph.other,
    ].join('   ·   ')
  updateSeries()
  el('point').textContent = orig ? coords(orig.center) : ''
  el('map').textContent = c ? 'Δ = ' + (axis === 'x' ? '(s, sv)' : '(sv, s)') : ''
  el('cone').textContent = c
    ? 'Tangent cone   ' +
      format(
        c.local.filter(([i, j]) => i + j === c.m),
        'X',
        'Y',
      ) +
      ' = 0'
    : ''
  el('note').textContent = !c
    ? 'No singular point detected in the search square.'
    : c.limited
      ? 'The work limit interrupted this branch.'
      : !c.children.length
        ? 'No real tangent direction. The real point is isolated.'
        : !children.length
          ? 'No new direction assigned here. Try the other chart.'
          : !data
            ? 'This lift could not be traced.'
            : stage === leaf
              ? 'The selected lift is smooth. Its gold trace projects back to the original curve.'
              : 'This lift is still singular. The gold trace comes from a deeper smooth chart. Select the next indented row to continue.'
  if (embedded && c && stage && data) {
    el('note').textContent =
      stage === leaf
        ? 'The branch meets one exceptional curve transversely.'
        : stage.older
          ? 'The branch passes through two exceptional curves. Blow up their crossing.'
          : stage.m === 1
            ? 'The branch is smooth but tangent to the exceptional curve. Blow up once more.'
            : 'The strict transform still has multiplicity ' +
              stage.m +
              '. Select its next divisor.'
  }
  paint()
}
function load(text: string) {
  try {
    const p = polynomial(text),
      next = resolve(p, embedded ? 16 : 10, embedded)
    poly = p
    tree = next
    list = nodes(tree)
    center = undefined
    leaf = undefined
    el('error').textContent = ''
    if (tree.length) choose(tree[0]!)
    else {
      play(false)
      render()
    }
    return true
  } catch (e) {
    el('error').textContent = e instanceof Error ? e.message : String(e)
    return false
  }
}
function switchMode(on: boolean) {
  const prior = embedded
  embedded = on
  if (!load(expr.value)) {
    embedded = prior
    return
  }
  if (select.selectedIndex < examples.length) updateHash()
}
el('smooth').onclick = () => switchMode(false)
el('embedded').onclick = () => switchMode(true)
function updateSeries() {
  approx = undefined
  if (!embedded || !leaf) return
  el('order').textContent = degree.value
  try {
    const result = expansion(leaf, +degree.value)
    approx = result.points
    el('formula').textContent = result.text
  } catch {
    el('formula').textContent = 'Series unavailable at this scale'
  }
}
degree.oninput = () => {
  updateSeries()
  paint()
}
overlay.onchange = () => paint()
function updateHash() {
  const i = select.selectedIndex
  history.replaceState(
    null,
    '',
    embedded ? '#crossings-' + i : i === 7 ? '#nested' : '#smooth-' + i,
  )
}
select.onchange = () => {
  expr.value = examples[select.selectedIndex]![1]
  updateHash()
  load(expr.value)
}
el('edit').onsubmit = e => {
  e.preventDefault()
  if (load(expr.value)) select.selectedIndex = examples.length
}
for (const dir of ['x', 'y'] as const)
  el(dir).onclick = () => {
    if (center) choose(center, dir)
  }
el('play').onclick = () => play(!playing)
el('visit').onclick = () => seek(0.5)
time.oninput = () => seek(+time.value / 1000)
el('why').onclick = () => {
  play(false)
  document.querySelector('dialog')!.showModal()
}
function preset() {
  const match = location.hash.match(/^#(?:smooth|crossings)-(\d+)$/)
  embedded = location.hash.startsWith('#crossings-')
  select.selectedIndex =
    match && +match[1]! < examples.length ? +match[1]! : location.hash === '#nested' ? 7 : 0
  select.dispatchEvent(new Event('change'))
}
window.addEventListener('hashchange', preset)
preset()
new ResizeObserver(() => render()).observe(el('plane'))
let last = performance.now()
function tick(now: number) {
  if (playing && data) {
    t = (t + Math.min(60, now - last) / 9000) % 1
    paint()
  }
  last = now
  requestAnimationFrame(tick)
}
requestAnimationFrame(tick)
