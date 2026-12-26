import type { System, V } from './solve.ts'
type Model = {
  name: string
  cutaway?: boolean
  seed: V
  system: System
  h: number
  formula: string
  view: (p: V, t: number) => number[]
}
// Velocity Verlet for q'' = -q³. Differentiate the same discrete steps
// to obtain the terminal derivative with respect to both initial values.
export function flow(q: number, p: number, time = 1, n = 48) {
  const dt = time / n
  let a = 1,
    b = 0,
    c = 0,
    d = 1
  for (let i = 0; i < n; i++) {
    const k = 1.5 * dt * q * q
    p -= 0.5 * dt * q ** 3
    c -= k * a
    d -= k * b
    q += dt * p
    a += dt * c
    b += dt * d
    const l = 1.5 * dt * q * q
    p -= 0.5 * dt * q ** 3
    c -= l * a
    d -= l * b
  }
  return { q, p, a, b, c, d }
}
export const models: Model[] = [
  {
    name: 'Sphere',
    seed: [1, 0, 0],
    h: 0.22,
    formula: 'x² + y² + z² = 1',
    system: ([x = 0, y = 0, z = 0]) => [[x * x + y * y + z * z - 1, [2 * x, 2 * y, 2 * z]]],
    view: p => p,
  },
  {
    name: 'Torus',
    seed: [1.45, 0, 0],
    h: 0.18,
    formula: '(√(x² + y²) − 1)² + z² = 0.45²',
    system: ([x = 0, y = 0, z = 0]) => {
      const r = Math.hypot(x, y)
      return [
        [(r - 1) ** 2 + z * z - 0.45 ** 2, [(2 * (r - 1) * x) / r, (2 * (r - 1) * y) / r, 2 * z]],
      ]
    },
    view: p => p,
  },
  {
    name: 'Clifford',
    seed: [1, 0, 1, 0],
    h: 0.3,
    formula: 'x² + y² = z² + w² = 1',
    system: ([x = 0, y = 0, z = 0, w = 0]) => [
      [x * x + y * y - 1, [2 * x, 2 * y, 0, 0]],
      [z * z + w * w - 1, [0, 0, 2 * z, 2 * w]],
    ],
    view: ([x = 0, y = 0, z = 0, w = 0], t) => {
      const angle = t * 0.42,
        s = Math.sin(angle),
        c = Math.cos(angle),
        r = Math.SQRT2 - w * c - x * s
      return [(x * c - w * s) / r, y / r, z / r]
    },
  },
  {
    name: 'Flow',
    seed: [0, 0, 1],
    h: 0.19,
    formula: 'q(1)² + p(1)² + z² = 1',
    system: ([x = 0, y = 0, z = 0]) => {
      const { q, p, a, b, c, d } = flow(x, y)
      return [[q * q + p * p + z * z - 1, [2 * (q * a + p * c), 2 * (q * b + p * d), 2 * z]]]
    },
    view: ([x = 0, y = 0, z = 0], t) => {
      const { q, p } = flow(x, y, t)
      return [q, p, z]
    },
  },

  {
    name: 'Quartic',
    cutaway: true,
    seed: [Math.sqrt(1 + Math.sqrt(1.5)), 1, 1],
    h: 0.18,
    formula: 'Σ (xᵢ² − 1)² = 3/2',
    system: p => [
      [p.reduce((s, x) => s + (x * x - 1) ** 2, -1.5), p.map(x => 4 * x * (x * x - 1))],
    ],
    view: p => p,
  },
  {
    name: 'Sextic',
    cutaway: true,
    seed: [2.05, Math.sqrt(3), Math.sqrt(3)],
    h: 0.16,
    formula: 'Σ (xᵢ³ − 3xᵢ)² = 6',
    system: p => [
      [
        p.reduce((s, x) => s + ((x ** 3 - 3 * x) / 2) ** 2, -1.5),
        p.map(x => 1.5 * (x ** 3 - 3 * x) * (x * x - 1)),
      ],
    ],
    view: p => p,
  },
]
