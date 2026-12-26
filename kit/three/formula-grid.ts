// Sample a formula surface and its exact normals on a grid, one row at a time.
// Most of the work in a typical surface involves one variable: the sines and
// cosines of a torus, for example. An operation on u alone gives the same row
// for every v, so it runs once. An operation on v alone gives one number per
// row. Only the operations that mix them run at every point.
import type { GridPlan, Problem } from 'kit/math'
import { partial, stack, type Formula } from 'kit/math/functions'
import { writeNormal } from './sheet-normals.ts'

type Op = Formula['nodes'][number]['op']

/** Apply one operation to the first n entries of its arguments. */
function apply(op: Op, x: Float64Array, y: Float64Array, out: Float64Array, n: number) {
  switch (op) {
    case 'add':
      for (let i = 0; i < n; i++) out[i] = x[i]! + y[i]!
      break
    case 'sub':
      for (let i = 0; i < n; i++) out[i] = x[i]! - y[i]!
      break
    case 'mul':
      for (let i = 0; i < n; i++) out[i] = x[i]! * y[i]!
      break
    case 'div':
      for (let i = 0; i < n; i++) out[i] = x[i]! / y[i]!
      break
    case 'sqrt':
      for (let i = 0; i < n; i++) out[i] = Math.sqrt(x[i]!)
      break
    case 'sin':
      for (let i = 0; i < n; i++) out[i] = Math.sin(x[i]!)
      break
    case 'cos':
      for (let i = 0; i < n; i++) out[i] = Math.cos(x[i]!)
      break
    case 'exp':
      for (let i = 0; i < n; i++) out[i] = Math.exp(x[i]!)
      break
    case 'log':
      for (let i = 0; i < n; i++) out[i] = Math.log(x[i]!)
      break
    // The origin has no angle, as in the ordinary evaluator.
    case 'atan2':
      for (let i = 0; i < n; i++) out[i] = x[i] || y[i] ? Math.atan2(x[i]!, y[i]!) : NaN
      break
    default:
      throw new TypeError('Unexpected operation ' + op)
  }
}

/** Gives the points, holes and issues of sampleInto, and a normal wherever
 * the tangents determine one. */
export function sampleFormula(
  X: Formula,
  plan: GridPlan,
  values: Float32Array,
  valid: Uint8Array,
  normals: Float32Array,
) {
  // The operations of X come first in the stack, in their original order.
  const jet = stack(X, partial(X, 0), partial(X, 1))
  const [nu, nv] = plan.samples
  const { u: U, v: V } = plan.domain
  const du = U.b - U.a
  const dv = V.b - V.a
  const rows = jet.nodes.map(() => new Float64Array(nu))
  const usesU: boolean[] = []
  const usesV: boolean[] = []
  for (const { op, a, b } of jet.nodes) {
    const leaf = op === 'input' || op === 'constant'
    usesU.push(leaf ? op === 'input' && a === 0 : usesU[a]! || (b >= 0 && usesU[b]!))
    usesV.push(leaf ? op === 'input' && a === 1 : usesV[a]! || (b >= 0 && usesV[b]!))
  }

  // Zero times a finite number is zero, and anything else gives NaN. The sum
  // over all the operations of X therefore finds the points where one failed.
  const lostForAll = new Float64Array(nu)
  const lost = new Float64Array(nu)
  function run(i: number, sum: Float64Array) {
    const { op, a, b } = jet.nodes[i]!
    const row = rows[i]!
    if (usesU[i]) apply(op, rows[a]!, rows[b]!, row, nu)
    else {
      apply(op, rows[a]!, rows[b]!, row, 1)
      row.fill(row[0]!)
    }
    if (i < X.nodes.length) for (let k = 0; k < nu; k++) sum[k] = sum[k]! + 0 * row[k]!
  }

  const eachRow: number[] = []
  let inputV: Float64Array | undefined
  jet.nodes.forEach(({ op, a }, i) => {
    const row = rows[i]!
    if (op === 'constant') row.fill(a)
    else if (op === 'input' && a === 0)
      for (let k = 0; k < nu; k++) row[k] = plan.coordinate(k, 0)[0]
    else if (op === 'input') inputV = row
    else if (usesV[i]) eachRow.push(i)
    else run(i, lostForAll)
  })

  const issues = new Map<number, Problem>()
  const [x, y, z, xu, yu, zu, xv, yv, zv] = jet.outputs.map(i => rows[i]!) as [
    Float64Array,
    Float64Array,
    Float64Array,
    Float64Array,
    Float64Array,
    Float64Array,
    Float64Array,
    Float64Array,
    Float64Array,
  ]
  for (let j = 0; j < nv; j++) {
    const v = plan.coordinate(0, j)[1]
    inputV?.fill(v)
    lost.set(lostForAll)
    for (const i of eachRow) run(i, lost)
    for (let i = 0; i < nu; i++) {
      const k = j * nu + i
      values[3 * k] = x[i]!
      values[3 * k + 1] = y[i]!
      values[3 * k + 2] = z[i]!
      // Reading the stored values also catches a Float32 overflow.
      if (lost[i]! + 0 * (values[3 * k]! + values[3 * k + 1]! + values[3 * k + 2]!) === 0) {
        valid[k] = 1
        writeNormal(
          normals,
          k,
          du * xu[i]!,
          du * yu[i]!,
          du * zu[i]!,
          dv * xv[i]!,
          dv * yv[i]!,
          dv * zv[i]!,
        )
      } else {
        valid[k] = 0
        values.fill(0, 3 * k, 3 * k + 3)
        normals.fill(0, 3 * k, 3 * k + 3)
        const failed = X.nodes.find((_, node) => !Number.isFinite(rows[node]![i]!))
        issues.set(k, {
          kind: 'nonfinite',
          operation: failed?.op ?? 'sampleInto',
          coordinates: [plan.coordinate(i, j)[0], v],
        })
      }
    }
  }
  return issues
}
