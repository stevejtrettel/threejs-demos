import { EvaluationError, generatedFailureKey } from '../domain.ts'
import { weights, type Formula } from './formula.ts'

export type Kernel = (x: Float64Array, out: Float64Array) => void
function check(x: Float64Array, size: number) {
  if (x.length !== size) throw new RangeError('Wrong buffer size')
}
function finite(x: number) {
  if (!Number.isFinite(x)) throw new RangeError('Nonfinite expression')
}

// Math.atan2(0, 0) is 0, but the origin has no angle. Return NaN so that the
// finite check reports it, as it does for the logarithm of zero.
export function angle(y: number, x: number) {
  return x === 0 && y === 0 ? NaN : Math.atan2(y, x)
}

// One scratch array per prepared evaluator. Read all inputs before output.
export function prepare(f: Formula): Kernel {
  const v = new Float64Array(f.nodes.length)
  return (x, out) => {
    check(x, f.source.size)
    check(out, f.target.size)
    for (let i = 0; i < v.length; i++) {
      const { op, a, b } = f.nodes[i]!
      switch (op) {
        case 'input':
          v[i] = x[a]!
          break
        case 'constant':
          v[i] = a
          break
        case 'add':
          v[i] = v[a]! + v[b]!
          break
        case 'sub':
          v[i] = v[a]! - v[b]!
          break
        case 'mul':
          v[i] = v[a]! * v[b]!
          break
        case 'div':
          v[i] = v[a]! / v[b]!
          break
        case 'sqrt':
          v[i] = Math.sqrt(v[a]!)
          break
        case 'sin':
          v[i] = Math.sin(v[a]!)
          break
        case 'cos':
          v[i] = Math.cos(v[a]!)
          break
        case 'log':
          v[i] = Math.log(v[a]!)
          break
        case 'exp':
          v[i] = Math.exp(v[a]!)
          break
        case 'atan2':
          v[i] = angle(v[a]!, v[b]!)
          break
      }
      if (!Number.isFinite(v[i]!)) throw new EvaluationError('nonfinite', op, ...x)
    }
    for (let i = 0; i < out.length; i++) out[i] = v[f.outputs[i]!]!
  }
}

// Emit a standalone ES module for a trusted graph at build time. No eval,
// dynamic imports or code generation needed in a deployed application.
export function emit(f: Formula) {
  const lines = [
    emitFailure(),
    'export default function run(x,out) {',
    '  if(x.length!==' +
      f.source.size +
      ' || out.length!==' +
      f.target.size +
      ') throw new RangeError("Wrong buffer size")',
  ]
  lines.push(...emitNodes(f, (a) => 'x[' + a + ']'))
  f.outputs.forEach((id, i) => lines.push('  out[' + i + '] = v' + id))
  return lines.join('\n') + '\n}\n'
}

// Gather coordinates only on failure, even for indexed element kernels.
export function emitFailure(coordinates = 'Array.from(x)') {
  return `function nonfinite(operation,x,indices,t) {
  const coordinates = ${coordinates}
  const error = new RangeError(operation + ": nonfinite at (" + coordinates.join(", ") + ")")
  error.name = "EvaluationError"
  error.problem = { kind: "nonfinite", operation, coordinates }
  error[Symbol.for("${generatedFailureKey}")] = true
  return error
}`
}

// Bind the same scalar operations to either flat inputs or indexed elements.
export function emitNodes(f: Formula, input: (axis: number) => string, args = 'x') {
  const lines: string[] = []
  f.nodes.forEach(({ op, a, b }, i) => {
    const v = 'v' + a,
      w = 'v' + b
    const rhs = {
      input: op === 'input' ? input(a) : '',
      constant: Object.is(a, -0) ? '-0' : String(a),
      add: v + '+' + w,
      sub: v + '-' + w,
      mul: v + '*' + w,
      div: v + '/' + w,
      sin: 'Math.sin(' + v + ')',
      cos: 'Math.cos(' + v + ')',
      sqrt: 'Math.sqrt(' + v + ')',
      log: 'Math.log(' + v + ')',
      exp: 'Math.exp(' + v + ')',
      atan2: `${v}===0 && ${w}===0 ? NaN : Math.atan2(${v},${w})`,
    }[op]
    lines.push(
      '  const v' + i + ' = ' + rhs,
      `  if(!Number.isFinite(v${i})) throw nonfinite("${op}",${args})`,
    )
  })
  return lines
}

// One owned snapshot per call, including its scratch. No dense matrix.
// A different point can be linearized without invalidating previous results.
export function prepareLinearization(f: Formula, backend = prepare) {
  const { values, from, to } = weights(f)
  const run = backend(values),
    n = f.source.size,
    m = f.target.size
  return (x: Float64Array) => {
    const saved = new Float64Array(values.target.size)
    run(x, saved)
    const delta = new Float64Array(f.nodes.length)
    const push: Kernel = (v, out) => {
      check(v, n)
      check(out, m)
      delta.fill(0)
      delta.set(v)
      for (let j = 0; j < n; j++) finite(v[j]!)
      for (let i = 0; i < from.length; i++) {
        const b = to[i]!
        delta[b] = delta[b]! + delta[from[i]!]! * saved[m + i]!
        finite(delta[b]!)
      }
      for (let i = 0; i < m; i++) out[i] = delta[f.outputs[i]!]!
    }
    const pull: Kernel = (w, out) => {
      check(w, m)
      check(out, n)
      delta.fill(0)
      for (let i = 0; i < m; i++) {
        const j = f.outputs[i]!
        delta[j] = delta[j]! + w[i]!
        finite(delta[j]!)
      }
      for (let i = from.length - 1; i >= 0; i--) {
        const a = from[i]!
        delta[a] = delta[a]! + delta[to[i]!]! * saved[m + i]!
        finite(delta[a]!)
      }
      for (let i = 0; i < n; i++) out[i] = delta[i]!
    }
    return { value: saved.slice(0, m), push, pull }
  }
}
