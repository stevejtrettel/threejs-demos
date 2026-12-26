// Steepest descent on a graph, after World/worlds/geodesic-program/gradientDescentSingle.
import { chart, Dop853, record, type Pair, type Triple } from 'kit/math'
import {
  formula,
  compile,
  scalar,
  space,
  surfaceFromFormula,
  valueAndGradient,
  type Expr,
} from 'kit/math/functions'

export const D = chart([-5, 5], [-4, 4])
const plane = space('the map', 2)
const xyz = space('space', 3)

type Height = (x: Expr, y: Expr, a: number, b: number) => Expr

export const heights = {
  /** World's surface. */
  Hills: (x, y, a, b) =>
    x.mul(b).sin().add(y.mul(b).sin()).mul(a).div(x.square().add(y.square()).add(1)),
  /** A long valley, steeper across than along. */
  Valley: (x, y, a, b) =>
    x
      .square()
      .mul(a / 40)
      .add(y.square().mul((a * b) / 40))
      .sub(1.5),
  /** Two low points near (±2, 0), with a pass between them at the origin. */
  'Two wells': (x, y, a, b) => {
    const well = (center: number) =>
      x
        .sub(center)
        .square()
        .add(y.square().mul(b / 2))
        .mul(-1)
        .exp()
        .mul(a)
    return x.square().add(y.square()).div(12).sub(well(2)).sub(well(-2))
  },
} satisfies Record<string, Height>

/** The graph of a height function, with its exact gradient. */
export function landscape(height: Height, a: number, b: number) {
  const f = scalar(plane, (x, y) => height(x, y, a, b))
  const run = compile(valueAndGradient(f))
  const out = new Float64Array(3)

  function at(point: ArrayLike<number>) {
    run(Float64Array.of(point[0]!, point[1]!), out)
    return { z: out[0]!, gradient: [out[1]!, out[2]!] as const }
  }

  /** Follow x' = -∇f until the slope is nearly zero, the edge of the map, or t = 200. */
  function descend(start: Pair) {
    const solver = new Dop853(
      {
        dimension: 2,
        rhs(_t, p, out) {
          const [fx, fy] = at(p).gradient
          out[0] = -fx
          out[1] = -fy
        },
      },
      { rtol: 1e-9, atol: 1e-10 },
    )
    const slope = (p: ArrayLike<number>) => Math.hypot(...at(p).gradient)
    const inside = (p: ArrayLike<number>) => Math.min(5 - Math.abs(p[0]!), 4 - Math.abs(p[1]!))
    const still = { time: 0, at: () => start }
    if (slope(start) < REST) return still
    const run = record(solver, start, {
      from: 0,
      to: 200,
      events: [
        { name: 'rest', g: (_t, p) => slope(p) - REST, direction: -1, terminal: true },
        { name: 'edge', g: (_t, p) => inside(p), direction: -1, terminal: true },
      ],
    })
    if (run.status !== 'event' && run.status !== 'ok')
      throw new Error(`The descent stopped early: ${run.status}`)
    const { trajectory, t: time } = run
    if (!trajectory) return still
    return {
      time,
      at(t: number): Pair {
        const p = trajectory.evaluate(Math.min(t, time))
        return [p[0]!, p[1]!]
      },
    }
  }

  return {
    at,
    descend,
    graph: surfaceFromFormula(
      D,
      formula(plane, xyz, (x, y) => [x, y, height(x, y, a, b)]),
    ),
  }
}

export type Landscape = ReturnType<typeof landscape>

/** The slope at which the descent counts as finished. */
const REST = 1e-3

/** -∇f at the points of a square lattice through the origin, as arrows lying in
 * the plane z = level. None touches the edge of the map. */
export function downhill({ at }: Landscape, spacing: number, level: number) {
  function lattice(edge: number) {
    const n = Math.ceil(edge / spacing) - 1
    return Array.from({ length: 2 * n + 1 }, (_, i) => (i - n) * spacing)
  }
  return lattice(D.v.b).flatMap(y =>
    lattice(D.u.b).map((x): [Triple, Triple] => {
      const [fx, fy] = at([x, y]).gradient
      return [
        [x, y, level],
        [-fx, -fy, 0],
      ]
    }),
  )
}
