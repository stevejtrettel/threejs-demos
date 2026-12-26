import type * as T from 'three-study/webgpu'
import {
  Fn,
  instanceIndex as id,
  instancedArray,
  storage,
  uint,
  vec2,
  workgroupArray,
  workgroupBarrier,
  workgroupId,
  invocationLocalIndex,
} from 'three-study/tsl'
import { n, screen, count, dt, dx, bonds, type prepare } from './model.ts'

type Z = T.Node<'vec2'>
type I = T.Node<'uint'>
const mul = (z: Z, w: Z) => vec2(z.x.mul(w.x).sub(z.y.mul(w.y)), z.y.mul(w.x).add(z.x.mul(w.y)))

// The type declarations omit the element accessor on TSL workgroup arrays.
const shared = () => workgroupArray('vec2', n) as unknown as { element(i: I): Z }

export function quantum(renderer: T.WebGPURenderer) {
  const state = instancedArray(count, 'vec2'),
    phase = instancedArray(count, 'vec2')
  const potential = instancedArray(count, 'float'),
    twiddle = instancedArray(n / 2, 'vec2'),
    kinetic = instancedArray(n, 'vec2')
  for (let i = 0; i < n; i++) {
    const k = (2 * Math.PI * (i < n / 2 ? i : i - n)) / (n * dx)
    kinetic.value.array.set([Math.cos((-dt * k * k) / 2), Math.sin((-dt * k * k) / 2)], 2 * i)
    if (i < n / 2)
      twiddle.value.array.set(
        [Math.cos((2 * Math.PI * i) / n), -Math.sin((2 * Math.PI * i) / n)],
        2 * i,
      )
  }
  const kick = Fn(() => {
    const z = state.element(id).toVar()
    state.element(id).assign(mul(z, phase.element(id)))
  })().compute(count)
  // One workgroup per row or column. Each thread owns one radix-2
  // butterfly. Stockham reorders the data as it goes, with natural output.
  function fft(vertical: boolean, inverse: boolean) {
    const a = shared(),
      b = shared()
    return Fn(() => {
      const j = invocationLocalIndex
      const pos = (k: I) =>
        vertical ? k.mul(uint(n)).add(workgroupId.x) : workgroupId.x.mul(uint(n)).add(k)
      const other = j.add(uint(n / 2))
      a.element(j).assign(state.element(pos(j)))
      a.element(other).assign(state.element(pos(other)))
      let src = a,
        dst = b
      for (let m = 1; m < n; m *= 2) {
        workgroupBarrier()
        const k = j.mod(uint(m))
        const dest = j.sub(k).mul(uint(2)).add(k)
        const w = twiddle.element(k.mul(uint(n / (2 * m)))).toVar()
        const z = src.element(j).toVar()
        const v = mul(src.element(other), inverse ? vec2(w.x, w.y.negate()) : w).toVar()
        dst.element(dest).assign(z.add(v))
        dst.element(dest.add(uint(m))).assign(z.sub(v))
        const tmp = src
        src = dst
        dst = tmp
      }
      workgroupBarrier()
      for (const k of [j, other]) {
        const z = src.element(k)
        state.element(pos(k)).assign(inverse ? z.div(n) : mul(z, kinetic.element(k)))
      }
    })().compute(count / 2, [n / 2])
  }
  const trace = instancedArray(n, 'float')
  const observe = Fn(() => {
    const z = state.element(id.mul(uint(n)).add(uint(screen))).toVar()
    trace.element(id).addAssign(z.dot(z).mul(dt))
  })().compute(n)
  const spectral = [
    kick,
    fft(false, false),
    fft(true, false),
    fft(true, true),
    fft(false, true),
    kick,
    observe,
  ]
  const stencil = [
    kick,
    ...bonds.map(([stride, odd, t]) =>
      Fn(() => {
        const line = id.div(uint(n / 2)),
          j = id
            .mod(uint(n / 2))
            .mul(uint(2))
            .add(uint(odd))
        const base = line.mul(uint(stride === 1 ? n : 1))
        const a = state.element(base.add(j.mul(uint(stride))))
        const b = state.element(base.add(j.add(uint(1)).mod(uint(n)).mul(uint(stride))))
        const da = mul(
          a.sub(b),
          vec2(0.5 * (Math.cos(t / (dx * dx)) - 1), -0.5 * Math.sin(t / (dx * dx))),
        ).toVar()
        a.addAssign(da)
        b.subAssign(da)
      })().compute(count / 2),
    ),
    kick,
    observe,
  ]
  return {
    field: storage(state.value, 'vec2', count).toReadOnly(),
    walls: storage(potential.value, 'float', count).toReadOnly(),
    setup(data: ReturnType<typeof prepare>) {
      phase.value.array.set(data.kick)
      phase.value.needsUpdate = true
      potential.value.array.set(data.potential)
      potential.value.needsUpdate = true
      state.value.array.set(data.psi)
      state.value.needsUpdate = true
    },
    setTrace(data: Float32Array) {
      trace.value.array.set(data)
      trace.value.needsUpdate = true
    },
    async exposure() {
      return new Float32Array(await renderer.getArrayBufferAsync(trace.value))
    },
    upload(data: Float32Array) {
      state.value.array.set(data)
      state.value.needsUpdate = true
    },
    advance(fourier: boolean) {
      renderer.compute(fourier ? spectral : stencil)
    },
    async read() {
      return new Float32Array(await renderer.getArrayBufferAsync(state.value))
    },
    dispose() {
      for (const pass of new Set([...spectral, ...stencil])) pass.dispose()
    },
  }
}
