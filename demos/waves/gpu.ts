import type * as T from 'three-study/webgpu'
import {
  Fn,
  If,
  float,
  instanceIndex as id,
  instancedArray,
  storage,
  uint,
  uniform,
  vec2,
  vec4,
} from 'three-study/tsl'
import { courant, drive, width, height, pad } from './model.ts'

export function waveGPU(renderer: T.WebGPURenderer) {
  const count = width * height
  const a = instancedArray(count, 'vec4'),
    b = instancedArray(count, 'vec4'),
    mask = instancedArray(count, 'vec4')
  const memory = instancedArray(count, 'vec2'),
    scratch = instancedArray(count, 'vec2')
  const x = id.mod(uint(width)),
    y = id.div(uint(width))
  const inside = x
    .greaterThan(0)
    .and(x.lessThan(width - 1))
    .and(y.greaterThan(0))
    .and(y.lessThan(height - 1))
  const exterior = x
    .lessThanEqual(pad)
    .or(x.greaterThanEqual(width - 1 - pad))
    .or(y.lessThanEqual(pad))
    .or(y.greaterThanEqual(height - 1 - pad))
  const clear = Fn(() => {
    If(exterior, () => {
      a.element(id).assign(vec4(0))
      memory.element(id).assign(vec2(0))
    })
  })().compute(count)
  const first = uniform(0),
    second = uniform(0),
    point = uniform(vec2(0))
  const pass = (src: typeof a, dst: typeof a, force: typeof first, nine: boolean) =>
    Fn(() => {
      const history = src === a ? memory : scratch,
        out = src === a ? scratch : memory
      const s = src.element(id).toVar(),
        m = mask.element(id).toVar()
      // Clamp the stencil center for boundary invocations. The mask pins
      // those sites to zero and every load stays inside the allocation.
      const center = id
        .lessThan(uint(width + 1))
        .or(id.greaterThan(uint(count - width - 2)))
        .select(uint(width + 1), id)
      const neighbor = (d: number) =>
        src.element(d < 0 ? center.sub(uint(-d)) : center.add(uint(d))).x
      const cross = neighbor(-1).add(neighbor(1)).add(neighbor(-width)).add(neighbor(width))
      const lap = (
        nine
          ? cross
              .mul(0.5)
              .add(
                neighbor(-width - 1)
                  .add(neighbor(-width + 1))
                  .add(neighbor(width - 1))
                  .add(neighbor(width + 1))
                  .mul(0.25),
              )
              .sub(s.x.mul(3))
          : cross.sub(s.x.mul(4))
      ).toVar()
      // Trapezoidal PML fluxes live on outgoing faces. Reconstruct the
      // incoming faces from the western and northern neighbors' histories.
      If(exterior.and(inside), () => {
        const sigma = m.yz
        const east = mask.element(id.add(uint(1))).y
        const south = mask.element(id.add(uint(width))).z
        const west = mask.element(id.sub(uint(1))).y
        const north = mask.element(id.sub(uint(width))).z
        const plus = sigma.add(vec2(east, south)).mul(0.5).toVar()
        const minus = sigma.add(vec2(west, north)).mul(0.5).toVar()
        const old = history.element(id).toVar()
        const prev = vec2(
          history.element(id.sub(uint(1))).x,
          history.element(id.sub(uint(width))).y,
        )
        const forward = vec2(neighbor(1), neighbor(width)).sub(s.x)
        const back = vec2(s.x).sub(vec2(neighbor(-1), neighbor(-width)))
        const q = old.add(m.zy.sub(plus).div(plus.add(2)).mul(forward)).toVar()
        const q0 = prev.add(m.zy.sub(minus).div(minus.add(2)).mul(back)).toVar()
        // Terminate all four outermost faces identically.
        q.mulAssign(vec2(float(x.lessThan(width - 2)), float(y.lessThan(height - 2))))
        q0.mulAssign(vec2(float(x.greaterThan(1)), float(y.greaterThan(1))))
        out.element(id).assign(q.mul(4).div(plus.add(2)).sub(old))
        lap.addAssign(q.x.sub(q0.x).add(q.y).sub(q0.y))
      })
      const g = m.y.add(m.z).mul(0.5)
      const next = m.y
        .mul(m.z)
        .negate()
        .add(2)
        .mul(s.x)
        .sub(g.oneMinus().mul(s.y))
        .add(lap.mul(courant * courant))
        .add(force.mul(m.w))
        .mul(m.x)
        .div(g.add(1))
        .toVar()
      dst.element(id).assign(vec4(next, s.x, s.z.add(next.mul(next).sub(s.z).mul(0.016)), 0))
    })().compute(count)
  const pair = (nine: boolean) => [pass(a, b, first, nine), pass(b, a, second, nine)]
  const five = pair(false),
    ninePoint = pair(true)
  const kick = Fn(() => {
    const d = vec2(float(id.mod(uint(width))), float(id.div(uint(width)))).sub(point)
    const bump = d.dot(d).div(-54).exp().mul(mask.element(id).x)
    a.element(id).addAssign(vec4(bump, bump, 0, 0))
  })().compute(count)
  return {
    field: storage(a.value, 'vec4', count).toReadOnly(),
    walls: storage(mask.value, 'vec4', count).toReadOnly(),
    configure(data: Float32Array) {
      mask.value.array.set(data)
      mask.value.needsUpdate = true
    },
    clearExterior() {
      renderer.compute(clear)
    },
    upload(data: Float32Array, flux: Float32Array) {
      a.value.array.set(data)
      a.value.needsUpdate = true
      memory.value.array.set(flux)
      memory.value.needsUpdate = true
    },
    async readFlux() {
      return new Float32Array(await renderer.getArrayBufferAsync(memory.value))
    },
    async read() {
      return new Float32Array(await renderer.getArrayBufferAsync(a.value))
    },
    pulse(x: number, y: number) {
      point.value.set(x, y)
      renderer.compute(kick)
    },
    advance(tick: number, wavelength: number, nine: boolean) {
      first.value = drive(tick, wavelength)
      second.value = drive(tick + 1, wavelength)
      renderer.compute(nine ? ninePoint : five)
    },
    dispose() {
      for (const p of [...five, ...ninePoint, kick, clear]) p.dispose()
    },
  }
}
