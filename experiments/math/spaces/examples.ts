import { compose, formula, scalar, space } from 'kit/math/functions'
import { chart, field, map, pairing } from './chart.ts'
import { induced, metric, symmetric } from './metric.ts'

export function sphere() {
  const inside = (u: number, v: number) => Math.abs(u) < Math.PI && Math.abs(v) < Math.PI / 2
  const U = chart('longitude and latitude', inside)
  const W = chart('bent coordinates', (a, b) => inside(a, b + a * a))
  const X = formula(U.coords, space('ambient', 3), (u, v) => [
    u.cos().mul(v.cos()),
    u.sin().mul(v.cos()),
    v.sin(),
  ])
  const z = scalar(X.target, (_x, _y, z) => z!)
  const height = compose(z, X)
  const change = formula(W.coords, U.coords, (a, b) => [a, b.add(a.square())])
  const bent = compose(X, change)
  const round = induced(U, X)
  const flat = metric(
    U,
    formula(U.coords, symmetric, () => [1, 0, 1]),
  )
  return {
    U,
    W,
    X,
    height,
    round,
    flat,
    change,
    transition: map(W, U, change),
    bent,
    bentHeight: compose(height, change),
    bentRound: induced(W, bent),
  }
}

export function heightStudy() {
  const { U, W, height, round, transition, bentHeight, bentRound } = sphere()
  const p = W.point(0, Math.PI / 6)
  const v = p.tangent(1, 1)
  const L = transition.linearize(p)
  const q = L.value
  const w = L.push(v)
  const dh = field(U, height).linearize(q).pull(1)
  const gradient = bentRound.at(p).raise(L.pull(dh))
  const H = round.hessian(height)(q)
  const series = bentRound.series(6)(v)
  return { gradient, second: pairing(H(w), w), expansion: series.observe(bentHeight) }
}

// Same absolute angles and units as demos/double-pendulum/flow.ts.
// Scale each position by sqrt(mass) to induce the kinetic energy metric.
export function pendulum(m1 = 1, m2 = 1) {
  if (![m1, m2].every((m) => Number.isFinite(m) && m > 0))
    throw new RangeError('Expected positive masses')
  const U = chart('absolute angles on the cover')
  const positions = formula(U.coords, space('weighted bob positions', 4), (a, b) => {
    const x = a.sin(),
      y = a.cos().mul(-1)
    return [
      x.mul(Math.sqrt(m1)),
      y.mul(Math.sqrt(m1)),
      x.add(b.sin()).mul(Math.sqrt(m2)),
      y.sub(b.cos()).mul(Math.sqrt(m2)),
    ]
  })
  const potential = scalar(U.coords, (a, b) =>
    a
      .cos()
      .mul(-1)
      .add(1)
      .mul(m1 + m2)
      .add(b.cos().mul(-1).add(1).mul(m2)),
  )
  const kinetic = induced(U, positions)
  const dynamics = kinetic.flow(potential)
  return { U, positions, potential, kinetic, dynamics }
}
