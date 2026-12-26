import type * as T from 'three-study/webgpu'
import {
  Break,
  Fn,
  If,
  Loop,
  cos,
  float,
  hash,
  instanceIndex as id,
  instancedArray,
  sin,
  storage,
  uint,
  uniform,
  vec2,
} from 'three-study/tsl'
import { epsilon, maxSteps, type Region } from './model.ts'
export const size = 256
export function walks(renderer: T.WebGPURenderer) {
  const sums = instancedArray(size * size, 'float')
  const center = uniform(0),
    radius = uniform(0),
    sample = uniform(0, 'uint')
  let count = 0
  const run = Fn(() => {
    const p = vec2(float(id.mod(uint(size))), float(id.div(uint(size))))
      .mul(2 / (size - 1))
      .sub(1)
      .toVar()
    // Each (pixel, sample, step) gets a distinct 32-bit counter for 512 samples.
    const seed = id.add(sample.mul(uint(size * size))).toVar()
    const hot = () => p.sub(vec2(center, 0)).length().sub(radius)
    const cold = () => p.length().oneMinus()
    Loop(maxSteps, ({ i }) => {
      const r = hot().min(cold()).toVar()
      If(r.lessThanEqual(epsilon), () => {
        Break()
      })
      const angle = hash(seed.add(i.toUint().mul(uint(size * size * 512))))
        .mul(2 * Math.PI)
        .toVar()
      p.addAssign(vec2(cos(angle), sin(angle)).mul(r))
    })
    const bucket = sums.element(id)
    const hit = hot().lessThan(cold()).select(float(1), float(0))
    bucket.assign(sample.equal(0).select(float(0), bucket).add(hit))
  })().compute(size * size)
  return {
    field: storage(sums.value, 'float', size * size).toReadOnly(),
    reset({ c, r }: Region) {
      center.value = c
      radius.value = r
      count = 0
    },
    get count() {
      return count
    },
    advance(n: number) {
      if (count + n > 512) throw new RangeError('Counter exhausted')
      for (let j = 0; j < n; j++) {
        sample.value = count++
        renderer.compute(run)
      }
    },
    async read() {
      return new Float32Array(await renderer.getArrayBufferAsync(sums.value))
    },
    dispose() {
      run.dispose()
    },
  }
}
