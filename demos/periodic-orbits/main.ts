import {
  study,
  plot,
  el,
  gold,
  mint,
  rose,
  blue,
  muted,
  type Pair,
} from '../_shared/equations/study.ts'
import { families, family, replay, returns, type Orbit } from './model.ts'

let ghosts: Pair[][],
  branch: Orbit[],
  changes: number[],
  animation = 0
const metric = () => (el('metric') as HTMLSelectElement).selectedIndex
const ui = study(
  {
    title: 'Periodic orbits',
    subtitle: 'Hénon–Heiles  ·  Pᴱ(q₂, p₂) = (q₂, p₂)',
    back: '<a href="../continuation/">← Pseudo-arclength</a>',
    link: '<a href="../henon-heiles-section/">Explore the section →</a>',
    names: families.map(f => f.name),
    panels: ['Configuration space', 'Poincaré section', 'Orbit family'],
    controls:
      '<select aria-label="Family plot" id="metric"><option>Stability trace</option><option>Period</option><option>Section coordinate</option></select><button id="jump">Next transition</button>',
    math: `<h2>Shooting a periodic orbit</h2>
 <p>H = ½(p₁² + p₂² + q₁² + q₂²) + q₁²q₂ − q₂³/3.</p>
 <p>Launch at q₁ = 0 with p₁ positive, determined by E. Integrate to the next upward crossing. A fixed point of this return map closes the orbit. Starting near E = 0.05, correct an approximate seed and trace in both directions using the same pseudo-arclength solver as the Bratu problem.</p>
 <p>The left view shows the allowed central well, ghost orbits from this family, and a fresh integration at the selected energy. The moving dot advances in physical time. The dashed vertical line marks the section. The middle view shows crossings from nearby and more distant launches at this energy. Gold marks the selected fixed point. The cloud accumulates when playback pauses.</p>
 <h3>Differentiate the crossing</h3>
 <p>Integrate three variations for q₂, p₂ and E. If v is a variation at the nominal return time, its time correction is δT = −v₁/p₁. Add δT times the vector field to v before projecting to the section. Subtract the identity in the first two columns for Newton.</p>
 <h3>Linear stability</h3>
 <p>The two eigenvalues of the fixed-energy return derivative are the transverse Floquet multipliers. Their product is one in exact arithmetic. Mint indicates an elliptic pair on the unit circle. Pink indicates a real hyperbolic pair. Dashed lines at trace ±2 mark repeated multipliers. Next transition selects the first sample across a change of type. This brackets a transition without proving a bifurcation.</p>
 <p>The straight family approaches a +1 multiplier near E = 0.16155. The tracker stops at a suspected loss of rank. Other families stop at the study’s energy bounds. The replay closure compares all four state coordinates after one computed period using tighter tolerances.</p>`,
  },
  i => {
    branch = family(i)
    changes = branch.flatMap((o, j) => (j && o.disc * branch[j - 1]!.disc < 0 ? [j] : []))
    ;(el('jump') as HTMLButtonElement).disabled = !changes.length
    ghosts = branch.filter((_, j) => j % 9 === 0).map(o => points(replay(o).values))
    return branch.length
  },
  show,
)
function current() {
  return +(el('position') as HTMLInputElement).value
}
el('metric').onchange = () => show(current())
el('jump').onclick = () => ui.go(changes.find(k => k > current()) ?? changes[0]!)
function points(v: Float64Array) {
  return Array.from({ length: v.length / 4 }, (_, k): Pair => [v[4 * k]!, v[4 * k + 1]!])
}
function boundary(E: number, section: boolean) {
  // Polar rays in the inner component, below the first saddle.
  return Array.from({ length: 301 }, (_, i): Pair => {
    const t = (i * Math.PI) / 150,
      x = Math.cos(t),
      y = Math.sin(t)
    const cubic = section ? -(x ** 3) / 3 : x * x * y - y ** 3 / 3
    let a = 0,
      b = 1
    for (let j = 0; j < 32; j++) {
      const r = (a + b) / 2
      if (r * r * (0.5 + r * cubic) < E) a = r
      else b = r
    }
    return [a * x, a * y]
  })
}
function show(j: number) {
  cancelAnimationFrame(animation)
  const o = branch[j]!,
    E = o.z[2]!,
    fixed: Pair = [o.z[0]!, o.z[1]!]
  const run = replay(o),
    orbit = points(run.values)
  const left = plot(0, -0.9, 0.9, -0.75, 1.05, 'q₁', 'q₂', true)
  left.line(boundary(E, false), muted, 1.3)
  left.g.fillStyle = '#79c0e015'
  left.g.fill()
  left.line(
    [
      [0, -0.75],
      [0, 1.05],
    ],
    muted,
    1,
    true,
  )
  for (const path of ghosts) left.line(path, '#8fbaff37', 1)
  left.line(orbit, mint, 2.3)
  left.dot(orbit[0]!, gold, 4)
  el('info0').textContent =
    'Period ' + o.period.toFixed(6) + ' · closure ' + run.closure.toExponential(1)
  const section = plot(1, -0.6, 1, -0.8, 0.8, 'q₂', 'p₂', true)
  const rim = boundary(E, true)
  section.line(rim, muted)
  const center = () => section.mark(fixed)
  center()
  el('info1').textContent =
    'Fixed point  ( ' +
    fixed.map(x => (Math.abs(x) < 0.000005 ? 0 : x).toFixed(5)).join(', ') +
    ' )'
  const k = metric()
  const graph =
    k === 0
      ? plot(2, 0, 0.18, -4, 8, 'energy', 'tr DP')
      : k === 1
        ? plot(2, 0, 0.18, 5, 10, 'energy', 'period')
        : plot(2, 0, 0.18, -0.5, 0.5, 'energy', 'q₂, p₂')
  if (!k)
    for (const y of [-2, 2])
      graph.line(
        [
          [0, y],
          [0.18, y],
        ],
        muted,
        1,
        true,
      )
  const pair = (b: Orbit): Pair => [b.z[2]!, k === 0 ? b.tr : k === 1 ? b.period : b.z[0]!]
  for (let i = 1; i < branch.length; i++) {
    const v = branch[i]!
    graph.line([pair(branch[i - 1]!), pair(v)], v.disc > 0 ? rose : mint, 2.6)
  }
  if (k === 2) {
    graph.line(
      branch.map(v => [v.z[2]!, v.z[1]!]),
      blue,
      2,
    )
    graph.dot([E, fixed[1]], blue, 4)
  }
  graph.mark(pair(o))
  const mult =
    o.disc < 0
      ? (o.tr / 2).toFixed(3) + ' ± ' + (Math.sqrt(-o.disc) / 2).toFixed(3) + 'i'
      : [(o.tr + Math.sqrt(o.disc)) / 2, (o.tr - Math.sqrt(o.disc)) / 2]
          .map(x => x.toFixed(3))
          .join(', ')
  el('info2').textContent =
    (k === 2 ? 'Blue p₂ · ' : '') + (o.disc < 0 ? 'Elliptic' : 'Hyperbolic') + ' · μ = ' + mult
  el('readout').textContent =
    'E = ' +
    E.toFixed(7) +
    '   ·   trace ' +
    o.tr.toFixed(5) +
    '   ·   |det DP − 1| = ' +
    Math.abs(o.det - 1).toExponential(1) +
    '   ·   ' +
    (o.stop === 'possible rank loss'
      ? 'Branch ends near rank loss at E ≈ ' + branch.at(-1)!.z[2]!.toFixed(6)
      : 'Branch ends at energy bounds')
  const bg = document.createElement('canvas'),
    src = left.g.canvas
  bg.width = src.width
  bg.height = src.height
  bg.getContext('2d')!.drawImage(src, 0, 0)
  let count = 0
  function frame(now: number) {
    left.g.clearRect(0, 0, left.w, left.h)
    left.g.drawImage(bg, 0, 0, left.w, left.h)
    left.mark(orbit[Math.floor((((now / 1000) % o.period) / o.period) * 400)]!)
    // Spread neighbouring trajectories across frames so scrubbing stays responsive.
    if (count < 72) {
      for (let i = 0; i < 3; i++) {
        const a = count * 2.399963,
          r = 0.96 * Math.sqrt((count + 0.5) / 72)
        const edge = rim[Math.round(((a % (2 * Math.PI)) * 150) / Math.PI)]!
        const near = count < 9
        const seed = near
          ? [fixed[0] + 0.012 * Math.cos(a), fixed[1] + 0.012 * Math.sin(a), E]
          : [r * edge[0], r * edge[1], E]
        for (const p of returns(seed, 450))
          section.dot(p, near ? '#ffd089bb' : count % 2 ? '#81b8ff95' : '#68dfca99', 0.92)
        count++
      }
      center()
    }
    animation = requestAnimationFrame(frame)
  }
  frame(performance.now())
}
