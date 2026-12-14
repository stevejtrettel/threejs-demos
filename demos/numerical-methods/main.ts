import { lab, tabs, slider } from '../_shared/studies/lab.ts'
import { plot } from '../_shared/studies/plot.ts'
import { compare, grids, symbol } from './model.ts'
const page = lab({
  title: 'The price of a <em>grid</em>',
  description:
    'Compare two calculations at the same instant. Refine the mesh, push a step past stability, or watch short waves fall behind.',
  sidebar:
    tabs('law', 'Equation', ['Heat', 'Wave', 'Quantum']) +
    tabs('grid', 'Grid intervals', grids.map(String)) +
    tabs('panel', 'Lower panel', ['Refinement', 'Frequency']),
  controls:
    slider('param', 'Step ratio', 0.1, 1, 0.4, 0.01) +
    slider('mode', 'Mode', 2, 13, 8) +
    slider('time', 'Time', 0, 1000, 100),
  hint: 'Scrub time to freeze the comparison',
  math: `<h2>What does a step do?</h2>
  <p>Heat on the unit interval starts with three sine modes and fixed zero ends. Gray is the exact decaying sum. Set r = Δt / h². Forward Euler uses old neighbors. Backward Euler uses unknown new neighbors, so each step eliminates a tridiagonal system and back-substitutes.</p>
  <div class="formula">−r u′ᵢ₋₁ + (1+2r)u′ᵢ − r u′ᵢ₊₁ = uᵢ</div>
  <p>For z = 4r sin²(kh/2), their multipliers are 1 − z and 1/(1 + z). Above r = ½, short waves can grow in the explicit scheme, even from roundoff. The plot clips at ±1. The explicit run stops above 10⁸. A final shorter step matches the clock.</p>
  <p>Wave and quantum use a periodic packet of fifteen Fourier modes. Both reconstructions sum these modes directly. Only the frequency changes. For a right-moving wave, r = Δt/h and leapfrog gives sin(ωΔt/2) = r sin(kh/2). Evaluating its phase between steps lets us compare grids at identical times.</p>
  <p>Free Schrödinger evolution rotates by ω = k²/2. The three-point stencil gives ω = 2 sin²(kh/2)/h². Time evolution here is exact for each operator. We draw the real part and measure complex RMS error.</p>
  <p>Refinement uses log axes. A drop of two powers of two per doubling means second order. Frequency runs from zero to the grid limit π/h, plotting heat amplification or the ratio of numerical to exact frequency.</p>`,
})
const { canvas, value, el, input } = page
const { begin, label, line, curve, ctx } = plot(canvas)
const blue = '#55dece',
  gold = '#ffb569',
  gray = '#8197b1'
let law = 0,
  grid = 1,
  panel = 0,
  clock = 100
const horizon = [0.007, 0.72, 0.012]
function reset() {
  clock = 0
  page.invalidate()
}
page.bind('law', (k) => {
  law = k
  input('param').disabled = k === 2
  input('param').value = k === 0 ? '.4' : '.65'
  page.output('param', k === 2 ? '—' : String(value('param')))
  reset()
})
page.bind('grid', (k) => (grid = k), grid)
page.bind('panel', (k) => (panel = k))
input('time').oninput = () => {
  clock = value('time')
  page.toggle(false)
}
el('reset').onclick = reset
const errorText = (x: number) => (Number.isFinite(x) ? 'RMS ' + x.toExponential(2) : 'Diverged')
page.start((dt) => {
  if (dt) clock = (clock + dt * 85) % 1000
  const t = (clock * horizon[law]!) / 1000,
    p = value('param'),
    mode = value('mode')
  input('time').value = String(Math.round(clock))
  page.output('time', t.toFixed(law === 1 ? 3 : 5))
  const runs = grids.map((n) => compare(law, n, t, p, mode))
  const { a, b, reference, errorA, errorB } = runs[grid]!
  begin()
  const names =
    law === 0
      ? ['Forward Euler', 'Backward Euler']
      : ['Fourier', law === 1 ? 'Leapfrog' : 'Spatial stencil']
  for (const j of [0, 1]) {
    const y = 114 + j * 182,
      c = j ? gold : blue
    label(names[j]!, 24, y - 74, c)
    label(
      j ? errorText(errorB) : law === 0 ? errorText(errorA) : 'Reference',
      616,
      y - 74,
      undefined,
      true,
    )
    line(24, y, 616, y)
    if (j || !law) curve(reference, y, 74, gray)
    curve(j ? b : a, y, 74, c)
  }
  line(0, 388, 640, 388)
  if (panel === 0) {
    label('RMS error at fixed time', 24, 425)
    const e = runs.map((z) => z.errorB)
    const order = Math.log2(e[2]! / e[3]!)
    label(
      e[3]! > 1e-13 && Number.isFinite(order) ? 'Order ≈ ' + order.toFixed(2) : 'At roundoff',
      616,
      425,
      gold,
      true,
    )
    const x = (i: number) => 100 + 158 * i
    const y = (a: number) => 452 - 22 * Math.log10(Math.max(1e-6, Math.min(1, a)))
    for (const k of [0, -2, -4, -6]) {
      label('1e' + k, 24, y(10 ** k) + 5)
      line(90, y(10 ** k), 592, y(10 ** k))
    }
    grids.forEach((n, i) => label(String(n), x(i) - 11, 616, i === grid ? 'white' : gray))
    function series(errors: number[], c: string) {
      errors.forEach((err, i) => {
        if (i) line(x(i - 1), y(errors[i - 1]!), x(i), y(err), c)
        ctx.beginPath()
        ctx.arc(x(i), y(err), i === grid ? 6 : 3, 0, 2 * Math.PI)
        ctx.fillStyle = c
        ctx.fill()
      })
    }
    if (!law)
      series(
        runs.map((z) => z.errorA),
        blue,
      )
    series(e, gold)
  } else {
    label(law ? 'Relative frequency' : 'Amplification per step', 24, 425)
    label(
      law ? 'ω grid / ω exact' : p > 0.5 ? 'Unstable band' : 'Stable',
      616,
      425,
      law === 0 && p > 0.5 ? gold : blue,
      true,
    )
    const y = law ? 586 : 486,
      h = law ? 128 : 36
    for (const j of law ? [0, 1] : [-3, -1, 0, 1]) {
      line(70, y - j * h, 616, y - j * h)
      label(String(j), 32, y - j * h + 5)
    }
    for (let j = 0; j < 2; j++) {
      const scale = law ? 1 : 3
      curve(
        symbol(law, p, j).map((x) => x / scale),
        y,
        h * scale,
        j ? gold : blue,
        546,
        70,
      )
    }
    label('0', 70, 620)
    label('Wave number →', 275, 620)
    label('π/h', 616, 620, undefined, true)
  }
  el('stats').textContent = law === 0 ? 'r = Δt / h²' : law === 1 ? 'r = Δt / h' : 'Exact phase in time'
})
