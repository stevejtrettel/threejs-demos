import { monodromy } from 'kit/math/continuation'
import { polynomial, type Degree } from './polynomial.ts'
import { certifyGenerator } from './proof.ts'

const zero = () => new Float64Array(2)
export function loops(n: Degree) {
  // Critical values (1-n) times the (n-1)st roots of unity.
  const d = n - 1
  return [
    [-d, 0],
    [d, 0],
    [0, d],
    [0, -d],
  ]
    .slice(0, d)
    .map(([u, v]) => {
      const point = (x: number, y: number) => Float64Array.of(x * u! - y * v!, y * u! + x * v!)
      return {
        critical: point(1, 0),
        vertices: [zero(), point(1, -0.5), point(1.5, 0), point(1, 0.5), zero()],
      }
    })
}

export function cover(n: Degree) {
  const { map, branch } = polynomial(n),
    paths = loops(n)
  const orbit = monodromy(
    branch([0, 0], [0, 0]),
    paths.map((p) => p.vertices),
    { maxSheets: n, steps: 64 },
  )
  const roots = orbit.roots
  if (roots.length !== n) throw new RangeError('Orbit did not exhaust the fiber')
  const generators = orbit.generators.map((g, i) => ({ ...g, critical: paths[i]!.critical }))
  const proofs = generators.map((g) => certifyGenerator(n, roots, g))
  if (proofs.some((p) => !p.valid)) throw new RangeError('Could not certify the generator lifts')
  return { map, branch, roots, generators, proofs, elements: orbit.group(), route: orbit.route }
}
