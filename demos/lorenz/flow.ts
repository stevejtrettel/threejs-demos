import { rk4 } from '../_shared/studies/rk4.ts'
import * as T from 'three-study/webgpu'
import { mix, hash, uint, uniform, vec3, vec4 } from 'three-study/tsl'
import { dt, reference } from './model.ts'
import { particleFlow } from '../_shared/studies/particleFlow.ts'
import { trailBuffer } from '../_shared/studies/trails.ts'
import { capacity } from '../particles/model.ts'

type Vector = T.Node<'vec3'>

export function flow(renderer: T.WebGPURenderer) {
  const rho = uniform(28),
    spread = uniform(1)
  const boundary = uniform(0),
    threshold = uniform(0)
  const field = (p: Vector) =>
    vec3(p.y.sub(p.x).mul(10), p.x.mul(rho.sub(p.z)).sub(p.y), p.x.mul(p.y).sub(p.z.mul(8 / 3)))
  const origin = vec3(0, 0, 25)
  const trails = trailBuffer(2048, 129)
  const project = (p: T.Node<'vec3'>) => p.sub(origin).div(25)
  const solver = particleFlow(renderer, {
    capacity,
    trails: { buffer: trails },
    step: p => rk4(field, p, dt),
    release(index, generation) {
      // Generation zero retains the original seed sequence. Successive
      // releases advance by an odd 32-bit Weyl increment.
      const k = index.mul(3).add(generation.mul(uint(0x9e3779b9)))
      const a = hash(k),
        b = hash(k.add(1)),
        c = hash(k.add(2))
      const box = vec3(a, b, c)
        .sub(0.5)
        .mul(vec3(32, 36, 34))
      return vec4(box.mul(spread).add(origin), a)
    },
    respawn: {
      inside(p) {
        const offset = p.sub(origin)
        return boundary.equal(0).or(offset.dot(offset).lessThanEqual(boundary.mul(boundary)))
      },
      slow(p) {
        const velocity = field(p)
        return velocity.dot(velocity).lessThan(threshold.mul(threshold))
      },
      consecutiveSteps: Math.round(0.25 / dt),
    },
  })
  const { state } = solver
  function initialize(count: number, width: number) {
    spread.value = width
    solver.initialize(count)
  }
  function advance(n: number, r: number) {
    rho.value = r
    solver.advance(n, boundary.value > 0 || threshold.value > 0)
  }
  // Diagnostics only. Playback never reads particle data back.
  async function read(count: number) {
    return new Float32Array(await renderer.getArrayBufferAsync(state.value, null, 0, count * 16))
  }
  async function check() {
    initialize(4, 1)
    const initial = await read(4)
    advance(50, 28)
    const end = await read(4)
    let error = 0
    for (let i = 0; i < 16; i += 4) {
      const expected = reference(Array.from(initial.slice(i, i + 3)), 28, 50 * dt)
      for (let j = 0; j < 3; j++) error = Math.max(error, Math.abs(expected[j]! - end[i + j]!))
    }
    if (!(error < 0.001) || initial.every(x => x === 0))
      throw new Error('GPU integration check failed: ' + error)
    return error
  }
  const sample = state.toAttribute()
  const initialColor = uniform(0)
  const particle = vec4(project(sample.xyz), mix(sample.z.div(48).clamp(), sample.w, initialColor))
  return {
    project,
    trails,
    initialColor,
    boundary,
    threshold,
    initialize,
    advance,
    check,
    read,
    particle,
    dispose: solver.dispose,
  }
}
