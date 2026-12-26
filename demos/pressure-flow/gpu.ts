import type * as T from 'three-study/webgpu'
import {
  Fn,
  instanceIndex as id,
  instancedArray,
  storage,
  uniform,
  uint,
  vec2,
  vec4,
  float,
  mix,
  hash,
} from 'three-study/tsl'
import { n, initial, rms, divergence } from './model.ts'

export function fluid(r: T.WebGPURenderer) {
  const size = n * n,
    count = 4 * size
  const state = instancedArray(size, 'vec4'),
    star = instancedArray(size, 'vec4')
  const advected = instancedArray(size, 'vec4')
  const p = instancedArray(size, 'float'),
    q = instancedArray(size, 'float'),
    div = instancedArray(size, 'float')
  const dots = instancedArray(count, 'vec2'),
    nu = uniform(0.01),
    force = uniform(vec4(0, 0, 0, 0))
  const x = id.mod(uint(n)),
    y = id.div(uint(n))
  const cell = vec2(float(x), float(y))
  function index(i: number, j: number) {
    return y
      .add(uint(n + j))
      .mod(uint(n))
      .mul(uint(n))
      .add(x.add(uint(n + i)).mod(uint(n)))
  }
  function sample(pos: T.Node<'vec2'>) {
    const a = pos.mod(n).toVar(),
      f = a.fract()
    const at = (i: number, j: number) =>
      state.element(
        uint(a.y)
          .add(uint(j))
          .mod(uint(n))
          .mul(uint(n))
          .add(uint(a.x).add(uint(i)).mod(uint(n))),
      )
    return mix(mix(at(0, 0), at(1, 0), f.x), mix(at(0, 1), at(1, 1), f.x), f.y)
  }
  // Centered velocity for dye and tracers. Each component lives half a cell ahead.
  const velocity = (z: T.Node<'vec2'>) =>
    vec2(sample(z.sub(vec2(0.5, 0))).x, sample(z.sub(vec2(0, 0.5))).y)
  const transport = Fn(() => {
    const s = state.element(id).toVar()
    const at = (i: number, j: number) => state.element(index(i, j))
    const u = vec2(s.x, s.y.add(at(1, 0).y).add(at(0, -1).y).add(at(1, -1).y).mul(0.25))
    const v = vec2(s.x.add(at(0, 1).x).add(at(-1, 0).x).add(at(-1, 1).x).mul(0.25), s.y)
    const back = vec2(sample(cell.sub(u)).x, sample(cell.sub(v)).y)
    const d = cell.sub(force.xy).abs().toVar()
    const weight = d.min(d.negate().add(n)).length().pow(2).mul(-0.025).exp()
    const ink = sample(cell.sub(velocity(cell))).zw
    advected
      .element(id)
      .assign(
        vec4(
          back.add(force.zw.mul(weight)),
          mix(ink, vec2(1, 1), weight.mul(force.zw.length().min(1))),
        ),
      )
  })().compute(size)
  const diffuse = Fn(() => {
    const s = advected.element(id)
    const at = (i: number, j: number) => advected.element(index(i, j)).xy
    const sum = at(-1, 0).add(at(1, 0)).add(at(0, -1)).add(at(0, 1))
    star.element(id).assign(vec4(s.xy.add(sum.sub(s.xy.mul(4)).mul(nu)), s.zw))
  })().compute(size)
  const divergencePass = Fn(() => {
    const s = star.element(id)
    div.element(id).assign(
      s.x
        .sub(star.element(index(-1, 0)).x)
        .add(s.y)
        .sub(star.element(index(0, -1)).y),
    )
  })().compute(size)
  const relax = (a: typeof p, b: typeof p) =>
    Fn(() => {
      const sum = a
        .element(index(-1, 0))
        .add(a.element(index(1, 0)))
        .add(a.element(index(0, -1)))
        .add(a.element(index(0, 1)))
      b.element(id).assign(mix(a.element(id), sum.sub(div.element(id)).mul(0.25), 0.8))
    })().compute(size)
  const pair = [relax(p, q), relax(q, p)]
  const project = Fn(() => {
    const grad = vec2(p.element(index(1, 0)), p.element(index(0, 1))).sub(p.element(id))
    const s = star.element(id)
    state.element(id).assign(vec4(s.xy.sub(grad), s.zw))
  })().compute(size)
  const seed = Fn(() => {
    dots.element(id).assign(vec2(hash(id), hash(id.add(uint(count)))).mul(n))
  })().compute(count)
  const trace = Fn(() => {
    const z = dots.element(id).toVar()
    dots.element(id).assign(z.add(velocity(z.add(velocity(z).mul(0.5)))).mod(n))
  })().compute(count)
  return {
    nu,
    force,
    count,
    dots: dots.toAttribute(),
    field: storage(state.value, 'vec4', size).toReadOnly(),
    pressure: storage(p.value, 'float', size).toReadOnly(),
    reset(kind: number) {
      state.value.array.set(initial(kind))
      state.value.needsUpdate = true
      p.value.array.fill(0)
      p.value.needsUpdate = true
      force.value.set(0, 0, 0, 0)
      r.compute(seed)
    },
    step(pairs: number) {
      r.compute([transport, diffuse, divergencePass])
      for (let j = 0; j < pairs; j++) r.compute(pair)
      r.compute([project, trace])
    },
    async diagnostic() {
      const [a, b] = await Promise.all([
        r.getArrayBufferAsync(div.value),
        r.getArrayBufferAsync(state.value),
      ])
      return [rms(new Float32Array(a)), rms(divergence(new Float32Array(b)))] as const
    },
  }
}
