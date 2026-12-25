import { bilinear, poisson, reconstruct, sineTransform, squareGrid } from 'kit/math/discrete'
import { prepare, requireComplete, solve } from 'kit/math/problems'
import { page } from './page.ts'
const p = page({ title: 'Paint the <i>heat</i>', about: 'Draw sources on the left. The right shows the steady temperature with the edges held at zero.' })
type Spot = readonly [number, number, number]
const sign = p.choice('Brush', ['Heat', 'Cool'] as const), width = p.slider('Width', { min: .02, max: .12, value: .05 })
const A = poisson(squareGrid({ intervals: 128 })), inverse = prepare(A, sineTransform())
const spots = p.state('sources', [], { start: (): readonly Spot[] => [[.3, .65, 1]], undo: 100 })
const load = p.step('source', [spots, width], (all, w) => (x: number, y: number) => all.reduce((s, [a, b, k]) => { const d = ((x - a)**2 + (y - b)**2)/(w*w); return d < 12 ? s + k*Math.exp(-d) : s }, 0))
const u = p.step('solve', [load], f => requireComplete(solve(A.load(f), inverse))), read = p.step('read', [u], u => reconstruct(u, bilinear()))
const top = p.step('scale', [u], u => Math.max(1e-9, ...[...u.coefficients()].map(Math.abs)))
const ramp = (t: number) => { const s = Math.min(1, Math.abs(t))**.8, c = t > 0 ? [201, 62, 34] : [38, 92, 176]; return [248 - s*(248 - c[0]!), 245 - s*(245 - c[1]!), 238 - s*(238 - c[2]!)] as const }
const I = [0, 1] as const, brush = p.plane(I, I, 'Sources: press and paint'), out = p.plane(I, I, 'Temperature')
brush.shade([load], f => (x, y) => ramp(f(x, y)/2), 200)
out.shade([read, top], (r, m) => (x, y) => { const v = r.evaluate([x, y])/m, d = Math.abs(v*10 - Math.round(v*10)), c = ramp(v); return d < .04 && Math.abs(v) > .05 ? [c[0]*.8, c[1]*.8, c[2]*.8] : c }, 260)
// Fill the stroke between pointer positions, so a fast hand leaves no gaps.
brush.grab(spots, [sign], { move: ([x, y], all, _, from, sign) => { const [a, b] = from ?? [x, y], n = Math.max(1, Math.ceil(Math.hypot(x - a, y - b)/.025))
  return [...all, ...Array.from({ length: n }, (_, i): Spot => [a + (x - a)*(i + 1)/n, b + (y - b)*(i + 1)/n, sign === 'Heat' ? 1 : -1])] } })
p.button('Clear', () => spots.put([])); p.button('Undo', () => spots.undo()); p.readout('Hottest', [u], u => Math.max(...u.coefficients()).toExponential(2))
Object.assign(window, { p, spots, u, sign })
