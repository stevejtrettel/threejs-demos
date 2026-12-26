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
} from 'three-study/tsl'
import { n } from './model.ts'
export function reactor(renderer: T.WebGPURenderer) {
  const a = instancedArray(n * n, 'vec2'),
    b = instancedArray(n * n, 'vec2')
  const feed = uniform(0.029),
    kill = uniform(0.057),
    brush = uniform(vec4(0, 0, 0, 0))
  const x = id.mod(uint(n)),
    y = id.div(uint(n))
  const pass = (src: typeof a, dst: typeof a) =>
    Fn(() => {
      const at = (dx: number, dy: number) =>
        src.element(
          y
            .add(uint(n + dy))
            .mod(uint(n))
            .mul(uint(n))
            .add(x.add(uint(n + dx)).mod(uint(n))),
        )
      const s = src.element(id).toVar()
      const cross = at(1, 0).add(at(-1, 0)).add(at(0, 1)).add(at(0, -1))
      const diag = at(1, 1).add(at(-1, 1)).add(at(1, -1)).add(at(-1, -1))
      const lap = cross.mul(4).add(diag).sub(s.mul(20)).div(6)
      const reaction = s.x.mul(s.y).mul(s.y)
      dst
        .element(id)
        .assign(
          s
            .add(lap.mul(vec2(0.16, 0.08)))
            .add(
              vec2(feed.mul(s.x.oneMinus()).sub(reaction), reaction.sub(feed.add(kill).mul(s.y))),
            ),
        )
    })().compute(n * n)
  const pair = [pass(a, b), pass(b, a)]
  const dab = Fn(() => {
    const d = vec2(float(x), float(y)).sub(brush.xy).abs()
    const w = d.min(d.negate().add(n)).length().sub(brush.z).negate().clamp()
    const s = a.element(id)
    s.assign(mix(s, vec2(brush.w.mul(-0.5).add(1), brush.w.mul(0.3)), w))
  })().compute(n * n)
  return {
    feed,
    kill,
    field: storage(a.value, 'vec2', n * n).toReadOnly(),
    upload(data: Float32Array) {
      a.value.array.set(data)
      a.value.needsUpdate = true
    },
    paint(x: number, y: number, r: number, add: boolean) {
      brush.value.set(x, y, r, Number(add))
      renderer.compute(dab)
    },
    advance(pairs: number) {
      for (let i = 0; i < pairs; i++) renderer.compute(pair)
    },
    async read() {
      return new Float32Array(await renderer.getArrayBufferAsync(a.value))
    },
    dispose() {
      for (const p of [...pair, dab]) p.dispose()
    },
  }
}
