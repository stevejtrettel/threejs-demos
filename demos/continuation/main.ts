import {
  study,
  plot,
  el,
  gold,
  mint,
  rose,
  muted,
  blue,
  type Pair,
} from '../_shared/equations/study.ts'
import { models, run } from './models.ts'
import { correct } from '../_shared/equations/branch.ts'
import { dot, shift } from '../_shared/equations/rows.ts'
let index = 0,
  path: ReturnType<typeof run>
const select = (s: string) => el(s) as HTMLSelectElement
let foldIndex = -1
const ui = study(
  {
    title: 'Pseudo-arclength',
    subtitle: '',
    back: '<a href="../homotopy/">← Homotopy</a>',
    link: '<a href="../periodic-orbits/">Periodic orbits →</a>',
    names: models.map(m => m.name),
    panels: ['Solution branch', 'At fixed λ', 'Predict & correct'],
    controls:
      '<select aria-label="Jacobian" id="method"><option>Analytic Jacobian</option><option>Finite differences</option></select><select aria-label="Maximum step" id="size"><option>Standard steps</option><option>Half steps</option><option>Double steps</option></select><button id="fold">Next fold</button>',
    math: `<h2>Through a fold</h2>
 <p>For n equations F(u, λ) = 0, track all n + 1 coordinates together. At a regular point the Jacobian has a one-dimensional null space. Orient the unit tangent τ along the preceding step.</p>
 <p>Predict x* = x + hτ. Solve F(x) = 0 together with τ · (x − x*) = 0 by Newton iteration. The right plot uses local coordinates along τ and along the net correction, magnifying the normal displacement. The mint curve samples additional corrected points between consecutive steps. A large correction or sharp turn triggers a smaller step.</p>
 <p>Pink dots mark reversals of the λ component of the tangent, refined by bisection. The system can remain regular even when solving at fixed λ fails. A sign change in the oriented augmented determinant suggests a different event, a loss of rank. We approach it from one side and stop. This test can miss even-order zeros and closely spaced events.</p>
 <h3>Three experiments</h3>
 <p>Bratu uses 31 interior unknowns with zero boundary data at both ends. The three-point second difference approximates u″. Two different profiles can have the same λ. The displayed fold belongs to this mesh.</p>
 <p>The tilted sine turns four times. The symmetry-breaking example follows the trivial solution u = 0 toward λ = 1, where the full gradient vanishes. Its other branches are visible in the residual equation for λ above 1. The tracker does not select a new branch automatically.</p>
 <p>Switch Jacobians to replace all supplied derivatives with central differences. The row independence score is the smallest relative row length left after orthogonalization. It depends on the equation order.</p>`,
  },
  i => {
    foldIndex = -1
    index = i
    path = run(i, !!select('method').selectedIndex, [1, 0.5, 2][select('size').selectedIndex]!)
    el('sub').textContent = models[i]!.formula
    ;(el('fold') as HTMLButtonElement).disabled = !path.folds.length
    return path.nodes.length
  },
  show,
)
select('method').onchange = select('size').onchange = ui.reset
el('fold').onclick = () => {
  const { nodes, folds } = path
  const positions = folds.map(f =>
    nodes.findIndex(n => n.x[models[index]!.axis]! >= f.x[models[index]!.axis]!),
  )
  foldIndex = positions.findIndex(j => j > +(el('position') as HTMLInputElement).value)
  if (foldIndex < 0) foldIndex = 0
  ui.go(positions[foldIndex]!)
}
function show(j: number) {
  const m = models[index]!,
    { nodes, folds } = path
  const a = nodes[Math.max(0, j - 1)]!
  let b = nodes[j]!
  const fold = folds[foldIndex]
  if (fold && a.x[m.axis]! < fold.x[m.axis]! && b.x[m.axis]! >= fold.x[m.axis]!) {
    const h = dot(shift(fold.x, a.x, -1), a.tangent)
    b = correct(path.system, shift(a.x, a.tangent, h), a.tangent) ?? b
  } else foldIndex = -1
  const l = b.x.at(-1)!,
    u = b.x[m.axis]!
  const pair = (x: number[]): Pair => [x.at(-1)!, x[m.axis]!]
  const graph =
    index === 0
      ? plot(0, 0, 4, 0, 4.4, 'λ', m.label)
      : index === 1
        ? plot(0, -0.4, 3.2, 0, 14, 'λ', 'u')
        : plot(0, 0, 1.6, -1, 1, 'λ', 'u')
  if (index === 2) {
    // Independent reference locus obtained by inversion, including both signs.
    for (const s of [-1, 1])
      graph.line(
        Array.from({ length: 89 }, (_, k) => {
          const x = k / 100
          return [x ? Math.atanh(x) / x : 1, s * x]
        }),
        muted,
        1.4,
        true,
      )
    graph.line(
      [
        [1, 0],
        [1.6, 0],
      ],
      muted,
      1,
      true,
    )
  }
  graph.line(
    nodes.map(n => pair(n.x)),
    muted,
  )
  graph.line(
    nodes.slice(0, j + 1).map(n => pair(n.x)),
    mint,
    2.7,
  )
  graph.line([[l, 0], pair(b.x)], gold, 1, true)
  for (const f of folds) graph.dot(pair(f.x), rose, 5)
  graph.mark(pair(b.x))
  el('info0').textContent = folds.length
    ? folds.length +
      ' fold' +
      (folds.length > 1 ? 's' : '') +
      ' at λ ≈ ' +
      folds.map(f => f.x.at(-1)!.toFixed(4)).join(', ')
    : 'Possible rank loss near λ = 1 · dashed reference branches'
  if (index === 0) {
    const p = plot(1, 0, 1, 0, 4.4, 'position', 'u')
    const profile = (x: number[]) => [0, ...x.slice(0, -1), 0].map((v, k): Pair => [k / 32, v])
    nodes.forEach((n, k) => {
      if (k % 6 === 0) p.line(profile(n.x), '#8ec9ff33', 1)
    })
    p.line(profile(b.x), mint, 2.6)
    p.mark([0.5, u])
    el('info1').textContent = '31 interior values · u(½) = ' + u.toFixed(5)
  } else {
    const r = index === 1 ? 2 : 1.2
    const p = plot(1, u - r, u + r, -r, r, 'u', 'F')
    p.line(
      [
        [u - r, 0],
        [u + r, 0],
      ],
      muted,
    )
    p.line(
      Array.from({ length: 201 }, (_, k) => {
        const x = u - r + (r * k) / 100
        return [x, m.system([x, l])![0]![0]]
      }),
      mint,
      2,
    )
    p.mark([u, 0])
    el('info1').textContent = '∂F/∂u = ' + m.system(b.x)![0]![1][0]!.toFixed(5)
  }
  const h = Math.hypot(...shift(b.prediction, a.x, -1)),
    delta = shift(b.x, b.prediction, -1),
    d = Math.hypot(...delta)
  const span = Math.max(0.035 * h, 1.15 * d, 1e-10)
  const local = plot(2, 0, 1.2, -0.15, 1, 'tangent / h', 'normal × ' + (1 / span).toPrecision(2))
  const project = (x: number[]): Pair => {
    const v = shift(x, a.x, -1)
    return [dot(v, a.tangent) / (h || 1), d > 1e-12 ? dot(v, delta) / (d * span) : 0]
  }
  const points: Pair[] = [[0, 0]]
  if (j && d > 1e-12)
    for (let k = 1; k < 9; k++) {
      const mid = correct(path.system, shift(a.x, a.tangent, (h * k) / 9), a.tangent)
      if (mid) points.push(project(mid.x))
    }
  points.push(project(b.x))
  local.line(
    [
      [0, 0],
      [1, 0],
    ],
    blue,
    2,
    true,
  )
  local.line(
    [
      [1, -0.15],
      [1, 1],
    ],
    muted,
    1,
    true,
  )
  local.dot([0, 0], mint)
  if (j) {
    local.dot([1, 0], blue)
    local.line([[1, 0], points.at(-1)!], gold, 2)
    local.line(points, mint, 1.5)
    local.mark(points.at(-1)!)
  }
  el('info2').textContent = j
    ? 'Blue prediction · gold correction ' +
      d.toExponential(2) +
      ' · ' +
      b.iterations +
      ' Newton steps'
    : 'Initial solution'
  el('readout').textContent =
    'λ = ' +
    l.toFixed(6) +
    '   ·   dλ/ds = ' +
    b.tangent.at(-1)!.toFixed(5) +
    '   ·   h = ' +
    h.toFixed(4) +
    '   ·   retries ' +
    b.retries +
    '   ·   row independence ' +
    b.quality.toExponential(2) +
    '   ·   max residual ' +
    b.error.toExponential(1)
}
