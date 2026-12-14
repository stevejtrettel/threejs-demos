import './style.css'
import { examples, nodes, resolve, type Node } from './tree.ts'
import { format, polynomial, number, type Axis, type Poly } from './polynomial.ts'
import { plot, track } from './plot.ts'
import type { Point } from '../find-curve/field.ts'

document.title = 'Automatic blow-ups · Steve Trettel'
document.body.innerHTML = `<main><aside>
<header><a href="../find-curve/">← Find a curve</a><button id="why">The mathematics</button></header>
<h1>Automatic <em>blow-ups</em></h1>
<select id="example" aria-label="Example">${examples.map(([name]) => '<option>' + name + '</option>').join('')}<option disabled>Custom polynomial</option></select>
<form id="edit"><label for="expr">F(x, y) = 0</label><div><input id="expr" spellcheck="false" maxlength="240"><button>Resolve</button></div></form>
<p id="error" role="alert"></p>
<div class="row"><strong>Resolution tree</strong><small id="count"></small></div>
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
</section>
<dialog><form method="dialog"><button>Close</button></form>
<h2>Resolving a real branch</h2>
<p>Enter a polynomial in x and y with explicit multiplication, parentheses and positive integer powers. The degree limit is nine. Remove repeated factors first. We search the square [−2, 2]².</p>
<h3>Find the centers</h3>
<p>Project onto w = y − tx in two directions. At a singular point the polynomial F(z, tz + w) shares a root with its z derivative. Their resultant vanishes. Compute these projection polynomials with integer determinants and interpolation, remove repeated factors and find real roots numerically. Intersect the candidates and check F, Fₓ and Fᵧ.</p>
<h3>Blow up a point</h3>
<p>Translate the center to the origin. The lowest nonzero homogeneous part is the tangent cone. Its degree m is the multiplicity. Substitute (s, sv) or (sv, s) and cancel sᵐ term by term. The pink line s = 0 represents directions at the old center. Both charts cover diagonal directions. We assign each direction once using a slope of magnitude at most one, favoring x in a tie.</p>
<p>Select a singular row to blow it up. Select a smooth leaf to trace that branch. The gold path comes from ordinary predictor–corrector continuation at the smooth lift, projected through every earlier substitution. The pale curves are sampled independently along rows and columns. Step back up the tree to see the same branch in earlier charts.</p>
<h3>Limits</h3>
<p>We stop when the strict transform is smooth at a real lift, even if it is tangent to an exceptional divisor. Only the newest exceptional line is shown. This does not construct a full normal-crossings resolution. No real tangent direction can signal an isolated real point.</p>
<p>Input expansion, candidate validation, coordinate translations and traces use floating point. Coefficients must scale to small integers. Close or ill-conditioned roots can be missed or merged. Depth and work limits leave unresolved points marked. A finite plot is local.</p>
</dialog></main>`
const el = (id: string) => document.getElementById(id)!
const select = el('example') as HTMLSelectElement
const expr = el('expr') as HTMLInputElement
const time = el('time') as HTMLInputElement
const left = plot(el('plane') as HTMLCanvasElement, 'left'),
  right = plot(el('chart') as HTMLCanvasElement, 'right')
const coords = (p: Point) => '(' + number(p.x) + ', ' + number(p.y) + ')'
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
  left.draw(data, t)
  right.draw(data, t)
  time.value = String(Math.round(t * 1000))
}
function choose(node: Node, dir?: Axis) {
  center = node.m === 1 ? node.parent! : node
  axis = dir ?? (node === center ? center.children[0]?.axis : node.axis) ?? 'x'
  const choices = center.children.filter((c) => c.axis === axis)
  const options = nodes(choices)
  leaf = node.m === 1 ? node : leaf && options.includes(leaf) ? leaf : options.find((q) => q.m === 1)
  t = 0.25
  play(!!leaf)
  render()
}
function render() {
  const root = el('tree')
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
  const children = c?.children.filter((n) => n.axis === axis) ?? []
  const stage = children.find((n) => selected.has(n))
  data = leaf && stage ? track(leaf, stage) : null
  let orig = c
  while (orig?.parent) orig = orig.parent
  left.base(
    poly,
    tree.map((n) => n.center),
    orig?.center,
  )
  right.base(
    chart,
    children.map((n) => n.center),
    stage?.center,
  )
  for (const name of ['x', 'y']) {
    el(name).setAttribute('aria-pressed', String(axis === name))
    ;(el(name) as HTMLButtonElement).disabled = !c?.charts
  }
  for (const id of ['play', 'visit', 'time']) (el(id) as HTMLInputElement).disabled = !data
  const branches = list.filter((n) => n.m === 1).length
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
  paint()
}
function load(text: string) {
  try {
    const p = polynomial(text),
      next = resolve(p)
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
select.onchange = () => {
  expr.value = examples[select.selectedIndex]![1]
  history.replaceState(null, '', select.selectedIndex === 7 ? '#nested' : location.pathname)
  load(expr.value)
}
el('edit').onsubmit = (e) => {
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
  select.selectedIndex = location.hash === '#nested' ? 7 : 0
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
