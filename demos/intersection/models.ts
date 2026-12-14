import type { V, Pair, Surface } from './trace.ts'
type Patch = (u: number, v: number) => V
type Model = {
  pair: Pair
  patches: [Patch, Patch]
  seed: V
  sections: number[]
  equations: [string, string]
  radius: number
  note: string
}
const sphere: Surface = ([x, y, z]) => [x * x + y * y + z * z - 1, [2 * x, 2 * y, 2 * z]]
const globe: Patch = (u, v) => {
  const phi = Math.PI * (v - 0.5),
    theta = 2 * Math.PI * u
  return [Math.cos(phi) * Math.cos(theta), Math.cos(phi) * Math.sin(theta), Math.sin(phi)]
}
export const examples = [
  { name: 'Lifted nodal cubic', min: -0.35, max: 1.2, a: 1 },
  { name: 'Sphere and saddle', min: 0, max: 3, a: 1.6 },
  { name: 'Viviani’s curve', min: 0.4, max: 1.45, a: 1 },
]
export function model(index: number, a: number, side = 1): Model {
  if (index === 0) {
    const limit = Math.sqrt(a + 1),
      root = Math.sqrt(Math.max(0, a))
    return {
      pair: [([x, , z]) => [z * z - x - a, [-1, 0, 2 * z]], ([x, y, z]) => [y - x * z, [-z, 1, -x]]],
      seed: [-a, 0, 0],
      sections: [-limit, ...(a > 0 ? [-root, root] : []), limit],
      equations: ['z² = x + a', 'y = xz'],
      radius: 1.55,
      patches: [
        (u, v) => {
          const z = (2 * u - 1) * limit
          return [z * z - a, (2 * v - 1) * 1.6, z]
        },
        (u, v) => {
          const x = (1 + a) * u - a,
            z = (2 * v - 1) * limit
          return [x, x * z, z]
        },
      ],
      note:
        a > 0
          ? 'Two heights project to the same node. Jump between them below.'
          : a === 0
            ? 'At the cusp, the projected velocity vanishes. The space tangent is vertical.'
            : 'The projected loop has disappeared. The space curve stays regular.',
    }
  }
  if (index === 1)
    return {
      pair: [sphere, ([x, y, z]) => [z - a * x * y, [-a * y, -a * x, 1]]],
      seed: [1, 0, 0],
      sections: [],
      equations: ['x² + y² + z² = 1', 'z = axy'],
      radius: 1.15,
      patches: [
        globe,
        (u, v) => {
          const theta = 2 * Math.PI * u,
            r = (1.15 * v) / Math.sqrt(Math.max(1, a * Math.abs(Math.sin(2 * theta)) * 0.66)),
            x = r * Math.cos(theta),
            y = r * Math.sin(theta)
          return [x, y, a * x * y]
        },
      ],
      note: 'Follow a closed loop over four alternating crests and troughs. Set a to zero for the equator.',
    }
  return {
    pair: [sphere, ([x, y]) => [x * x + y * y - a * x, [2 * x - a, 2 * y, 0]]],
    seed: [0, 0, side],
    sections: [],
    equations: ['x² + y² + z² = 1', 'x² + y² = ax'],
    radius: 1.22,
    patches: [
      globe,
      (u, v) => [
        (a * (1 + Math.cos(2 * Math.PI * u))) / 2,
        (a * Math.sin(2 * Math.PI * u)) / 2,
        2.3 * (v - 0.5),
      ],
    ],
    note:
      a === 1
        ? 'The normals align at (1, 0, 0). The tracer stops at this genuine tangency.'
        : a < 1
          ? 'Two disjoint loops have identical xy projections. Switch poles to trace the other one.'
          : 'One closed curve connects both poles. Its xy projection retraces a circular arc.',
  }
}

// At a=1 the strict transform has two points over (1,0,0). The tangent
// must pass through the differential of (x,v,z) ↦ (x,zv,z) as well.
export const vivianiLift: Pair = [
  ([x, , z]) => [x + z * z - 1, [1, 0, 2 * z]],
  ([x, v]) => [v * v - x, [-1, 2 * v, 0]],
]
export function blowDown({ p: [x, v, z], t: [dx, dv, dz] }: { p: V; t: V }): { p: V; t: V } {
  const tangent: V = [dx, z * dv + v * dz, dz]
  const speed = Math.hypot(...tangent)
  return { p: [x, z * v, z], t: [dx / speed, tangent[1] / speed, dz / speed] }
}
