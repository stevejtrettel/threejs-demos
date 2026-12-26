import type * as T from 'three-study/webgpu'
import { Fn, instanceIndex as id, instancedArray, storage, uint, vec2 } from 'three-study/tsl'
import { chartCapture } from './capture.ts'
import { n, m, initial, metric } from './model.ts'

export function surface(r: T.WebGPURenderer) {
  const a = instancedArray(n * m, 'vec2'),
    b = instancedArray(n * m, 'vec2'),
    rows = instancedArray(m, 'vec4')
  const x = id.mod(uint(n)),
    y = id.div(uint(n))
  const pass = (src: typeof a, dst: typeof a, kind: number) =>
    Fn(() => {
      const c = src.element(id).toVar(),
        w = rows.element(y)
      const diff = (i: number, j: number) =>
        src
          .element(
            y
              .add(uint(m + j))
              .mod(uint(m))
              .mul(uint(n))
              .add(x.add(uint(n + i)).mod(uint(n))),
          )
          .sub(c)
      const lap = diff(1, 0)
        .add(diff(-1, 0))
        .mul(w.x)
        .add(diff(0, 1).mul(w.y))
        .add(diff(0, -1).mul(w.z))
      const u = c.x,
        v = c.y,
        reaction = u.mul(v).mul(v)
      const next =
        kind === 0
          ? vec2(u.add(lap.x.mul(0.2)), v)
          : kind === 1
            ? vec2(u.add(u.sub(v).mul(0.999)).add(lap.x.mul(0.36)), u)
            : c
                .add(lap.mul(vec2(0.16, 0.08)))
                .add(vec2(u.oneMinus().mul(0.029).sub(reaction), reaction.sub(v.mul(0.086))))
      dst.element(id).assign(next)
    })().compute(n * m)
  const kernels = [0, 1, 2].map(k => [pass(a, b, k), pass(b, a, k)])
  let kind = 0,
    flat = false,
    step = 0
  async function read() {
    // A reset can precede the first GPU upload. At step zero the CPU owns the data.
    if (step === 0) return new Float32Array(a.value.array)
    // Three r187 submits copyBufferToBuffer into private storage before awaiting mapAsync.
    return new Float32Array(await r.getArrayBufferAsync(a.value))
  }
  const chart = chartCapture(read)
  return {
    field: storage(a.value, 'vec2', n * m).toReadOnly(),
    reset(k: number, useFlat = false) {
      chart.cancel()
      step = 0
      flat = useFlat
      kind = k
      a.value.array.set(initial(kind))
      a.value.needsUpdate = true
      rows.value.array.set(metric(flat))
      rows.value.needsUpdate = true
    },
    advance(pairs: number) {
      if (!Number.isSafeInteger(pairs) || pairs < 0) throw new RangeError('Invalid step count')
      for (let i = 0; i < pairs; i++) {
        r.compute(kernels[kind]!)
        step += 2
      }
    },
    get step() {
      return step
    },
    read,
    capture: () => chart.take({ step, kind, flat }),
    cancel: chart.cancel,
    get pending() {
      return chart.pending
    },
  }
}
