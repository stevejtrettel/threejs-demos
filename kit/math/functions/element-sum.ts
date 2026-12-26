import { valueAndGradient, type Formula, type Space } from './formula.ts'
import type { NumericalMap } from './maps.ts'
import { makeJet } from './jet.ts'
import { seededTaylor } from './taylor.ts'
import { emitFailure, emitNodes, compile, type Kernel } from './execute.ts'

// Build-time transformation for sums over indexed elements. One scalar
// formula per element. Every vertex contributes "width" consecutive variables.
function elementSize(energy: Formula, width: number) {
  if (!Number.isSafeInteger(width) || width <= 0 || energy.source.size % width)
    throw new RangeError('Invalid vertex width')
  return energy.source.size / width
}

/** Bind a reusable element loop without runtime code generation.
 * The caller owns the fixed index array and supplies separate x and out buffers.
 */
export function elementSum(energy: Formula, width: number) {
  const count = elementSize(energy, width)
  const local = valueAndGradient(energy)
  return (size: number, indices: Uint32Array) => {
    if (
      !Number.isSafeInteger(size) ||
      size <= 0 ||
      size % width ||
      !(indices instanceof Uint32Array) ||
      !indices.length ||
      indices.length % count ||
      indices.some(i => i * width >= size)
    )
      throw new RangeError('Invalid elements')
    const run = compile(local)
    const x = new Float64Array(energy.source.size),
      y = new Float64Array(local.target.size)
    return (point: Float64Array, out: Float64Array) => {
      if (point.length !== size || out.length !== size || point.buffer === out.buffer)
        throw new RangeError('Invalid buffers')
      out.fill(0)
      let total = 0
      for (let t = 0; t < indices.length; t += count) {
        for (let i = 0; i < count; i++) {
          const offset = width * indices[t + i]!
          for (let j = 0; j < width; j++) x[i * width + j] = point[offset + j]!
        }
        run(x, y)
        total += y[0]!
        for (let i = 0; i < count; i++) {
          const offset = width * indices[t + i]!
          for (let j = 0; j < width; j++) out[offset + j] = out[offset + j]! + y[1 + i * width + j]!
        }
      }
      return total
    }
  }
}

/** Emit the same operation as a standalone ES module for fixed hot kernels. */
export function emitElementSum(energy: Formula, width: number) {
  const count = elementSize(energy, width)
  const f = valueAndGradient(energy)
  const index = (i: number) => 'p' + Math.floor(i / width) + '+' + (i % width)
  const lines = [
    emitFailure(
      `Array.from({length:${f.source.size}}, (_,i) => x[${width}*indices[t+Math.floor(i/${width})]+i%${width}])`,
    ),
    'export default function prepare(size,indices) {',
    '  if(!Number.isSafeInteger(size) || size<=0 || size%' +
      width +
      ' || !(indices instanceof Uint32Array) || !indices.length || indices.length%' +
      count +
      ' || indices.some(i=>i*' +
      width +
      '>=size)) throw new RangeError("Invalid elements")',
    '  return function run(x,out) {',
    '    if(x.length!==size || out.length!==size || x.buffer===out.buffer) throw new RangeError("Invalid buffers")',
    '    out.fill(0)',
    '    let sum=0',
    '    for(let t=0;t<indices.length;t+=' + count + ') {',
  ]
  for (let j = 0; j < count; j++)
    lines.push('      const p' + j + '=' + width + '*indices[t+' + j + ']')
  lines.push(...emitNodes(f, i => 'x[' + index(i) + ']', 'x,indices,t').map(line => '    ' + line))
  lines.push('      sum+=v' + f.outputs[0])
  f.outputs.slice(1).forEach((id, i) => lines.push('      out[' + index(i) + ']+=v' + id))
  return [...lines, '    }', '    return sum', '  }', '}'].join('\n') + '\n'
}

/** Bind fixed connectivity as an ordinary scalar map. The gradient is
 * assembled once per linearization. A path jet gathers only local blocks. */
export function elementEnergy(
  energy: Formula,
  width: number,
  source: Space,
  indices: Uint32Array,
): NumericalMap {
  const count = elementSize(energy, width)
  const faces = indices.slice()
  const assemble = elementSum(energy, width)(source.size, faces)
  const value = compile(energy)
  function accumulate(run: Kernel, columns: Float64Array[]) {
    const stride = columns.length
    const local = new Float64Array(energy.source.size * stride)
    const term = new Float64Array(stride),
      total = new Float64Array(stride)
    for (let t = 0; t < faces.length; t += count) {
      for (let i = 0; i < count; i++)
        for (let j = 0; j < width; j++) {
          const axis = width * faces[t + i]! + j
          for (let k = 0; k < stride; k++) local[(i * width + j) * stride + k] = columns[k]![axis]!
        }
      run(local, term)
      for (let k = 0; k < stride; k++) total[k] = total[k]! + term[k]!
    }
    return total
  }
  return {
    source,
    target: energy.target,
    run(x, out) {
      if (x.length !== source.size || out.length !== 1)
        throw new RangeError('Wrong element buffers')
      out.set(accumulate(value, [x]))
    },
    linearize(x) {
      const gradient = new Float64Array(source.size)
      const total = assemble(x, gradient)
      return {
        value: Float64Array.of(total),
        push(v, out) {
          if (v.length !== source.size || out.length !== 1)
            throw new RangeError('Wrong element buffers')
          let sum = 0
          for (let i = 0; i < v.length; i++) sum += gradient[i]! * v[i]!
          out[0] = sum
        },
        pull(w, out) {
          if (w.length !== 1 || out.length !== source.size)
            throw new RangeError('Wrong element buffers')
          const scale = w[0]!
          for (let i = 0; i < out.length; i++) out[i] = scale * gradient[i]!
        },
      }
    },
    pushJet(input) {
      const plan = seededTaylor(energy, input)
      const terms = accumulate(
        plan.run,
        plan.alpha.map(a => input.coefficient(...a)),
      )
      return makeJet(input.source, energy.target, input.point, input.order, (...alpha) => [
        terms[plan.slot(...alpha)]!,
      ])
    },
  }
}
