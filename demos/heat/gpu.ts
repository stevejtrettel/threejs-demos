import type * as T from 'three-study/webgpu'
import {
  Fn,
  float,
  instanceIndex as i,
  instancedArray,
  storage,
  uint,
  uniform,
  vec2,
  vec4,
} from 'three-study/tsl'
import { edges, n, r, iterations, stride, type Edge, type Stroke } from './model.ts'

export function heatGPU(renderer: T.WebGPURenderer) {
  const a = instancedArray(n * n, 'float'),
    b = instancedArray(n * n, 'float')
  const rhs = instancedArray(n * n, 'float')
  const freeze = Fn(() => {
    rhs.element(i).assign(a.element(i))
  })().compute(n * n)
  const boundary = uniform(0, 'int'),
    brush = uniform(vec4(0, 0, 1, 0))
  const x = i.mod(uint(n)),
    y = i.div(uint(n))
  const pass = (src: typeof a, dst: typeof b, implicit = false) =>
    Fn(() => {
      const u = src.element(i).toVar()
      const ghost = boundary.equal(1).select(u.negate(), u)
      // Always form valid indices, even for unselected branches.
      const read = (j: T.Node<'uint'>, wall: T.Node<'bool'>) =>
        wall.and(boundary.notEqual(2)).select(ghost, src.element(j))
      const left = read(y.mul(uint(n)).add(x.add(uint(n - 1)).mod(uint(n))), x.equal(0))
      const right = read(y.mul(uint(n)).add(x.add(uint(1)).mod(uint(n))), x.equal(n - 1))
      const up = read(i.add(uint(n * n - n)).mod(uint(n * n)), y.equal(0))
      const down = read(i.add(uint(n)).mod(uint(n * n)), y.equal(n - 1))
      const sum = left.add(right).add(up).add(down)
      dst.element(i).assign(
        implicit
          ? rhs
              .element(i)
              .add(sum.mul(stride * r))
              .div(1 + 4 * stride * r)
          : u.add(sum.sub(u.mul(4)).mul(r)),
      )
    })().compute(n * n)
  const pair = [pass(a, b), pass(b, a)]
  const relax = [pass(a, b, true), pass(b, a, true)]
  const solve = [freeze, ...Array.from({ length: iterations / 2 }, () => relax).flat()]
  const dab = Fn(() => {
    const d = vec2(float(x), float(y)).add(0.5).div(n).sub(brush.xy)
    const w = d.dot(d).div(brush.z.pow2()).oneMinus().max(0).pow2()
    const u = a.element(i)
    u.assign(u.add(brush.w.sub(u).mul(w)))
  })().compute(n * n)
  return {
    field: storage(a.value, 'float', n * n).toReadOnly(),
    upload(data: Float32Array) {
      a.value.array.set(data)
      a.value.needsUpdate = true
    },
    async read() {
      return new Float32Array(await renderer.getArrayBufferAsync(a.value))
    },
    advance(pairs: number, edge: Edge) {
      boundary.value = edges.indexOf(edge)
      for (let j = 0; j < pairs; j++) renderer.compute(pair)
    },
    backward(edge: Edge) {
      boundary.value = edges.indexOf(edge)
      renderer.compute(solve)
    },
    paint(s: Stroke) {
      brush.value.set(s.x, s.y, s.radius, s.value)
      renderer.compute(dab)
    },
    dispose() {
      for (const pass of [...pair, ...relax, freeze, dab]) pass.dispose()
    },
  }
}
