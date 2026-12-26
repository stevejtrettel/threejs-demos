// Compares the traced rays with what is known of Kerr light by other means:
//   node demos/ten-kerr/check.ts
import { capturedBeam, kerr, lightRay, traceRay } from './model.ts'

for (const a of [0, 0.5, 0.9, 0.998]) {
  const g = kerr(a)
  const known = capturedBeam(a)
  console.log(`\nspin ${a}`)
  // Where rays stop escaping, found by bisection, against Bardeen's formula.
  for (const [name, edge] of Object.entries(known)) {
    console.log(
      `  edge ${name}: formula ${edge.toFixed(6)}, traced ${capturedEdge(a, edge).toFixed(6)}`,
    )
  }
  for (const b of [known.against - 0.3, known.along + 0.3, 12]) {
    const ray = traceRay(g, a, b)
    const { turned, closest } = byRadialEquation(a, b)
    console.log(
      `  b = ${b.toFixed(3)}: turned ${ray.turned.toFixed(6)} (integral ${turned.toFixed(6)}),`,
      `closest ${ray.closest.toFixed(5)} (cubic ${closest.toFixed(5)}),`,
      `drift of E, L, g(v,v): ${drift(a, b)}`,
    )
  }
}

function capturedEdge(a: number, near: number) {
  const g = kerr(a)
  let inside = near * 0.9
  let outside = near * 1.1
  while (Math.abs(outside - inside) > 1e-8) {
    const b = (inside + outside) / 2
    if (lightRay(g, a, b).endedBy?.name === 'horizon') inside = b
    else outside = b
  }
  return inside
}

/** E, L and the length of the velocity, which start as E, b E and 0, are conserved. */
function drift(a: number, b: number) {
  const g = kerr(a)
  const ray = lightRay(g, a, b)
  const constants = (s: number) => {
    const { point, velocity } = ray.at(s)
    const p = g.at(point).lower(velocity)
    const L = point[1]! * p[2]! - point[2]! * p[1]!
    return [-p[0]!, L / -p[0]!, g.at(point).inner(velocity, velocity)]
  }
  const start = constants(0)
  const worst = [0, 0, 0]
  for (let i = 0; i <= 2000; i++) {
    constants((ray.t * i) / 2000).forEach((c, k) => {
      worst[k] = Math.max(worst[k]!, Math.abs(c - start[k]!))
    })
  }
  return `${worst.map(w => w.toExponential(1)).join(', ')}; L/E − b = ${(start[1]! - b).toExponential(1)}`
}

/** The classical answer, in Boyer–Lindquist coordinates and without a geodesic solver.
 * With u = 1/r, (du/ds)² = u⁴ U(u) where U = 1 + (a² − b²)u² + 2(b − a)²u³. */
function byRadialEquation(a: number, b: number) {
  const U = (u: number) => 1 + (a * a - b * b) * u * u + 2 * (b - a) ** 2 * u ** 3
  // U falls to its minimum, and the light turns at the root on the way.
  let low = 0
  let high = (b * b - a * a) / (3 * (b - a) ** 2)
  for (let i = 0; i < 200; i++) {
    const middle = (low + high) / 2
    if (U(middle) > 0) low = middle
    else high = middle
  }
  const turn = low
  // dφ/du = (b − 2(b − a)u) / ((1 − 2u + a²u²) √U). With u = turn sin θ the integrand is smooth.
  // U/(turn − u) is divided out exactly, because the difference loses digits near the turn.
  const c2 = a * a - b * b
  const c3 = 2 * (b - a) ** 2
  const V = (u: number) => -(c2 * (turn + u) + c3 * (turn * turn + turn * u + u * u))
  const integrand = (theta: number) => {
    const u = turn * Math.sin(theta)
    const rate = (b - 2 * (b - a) * u) / (1 - 2 * u + a * a * u * u)
    return rate * Math.sqrt((turn * (1 + Math.sin(theta))) / V(u))
  }
  const n = 20000
  const h = Math.PI / 2 / n
  let sum = 0
  for (let i = 0; i < n; i++) sum += integrand((i + 0.5) * h)
  return { turned: 2 * sum * h - Math.PI * Math.sign(b), closest: 1 / turn }
}
