import type * as T from 'three-study/webgpu'
import { cos, fract, hash, sin, uniform, vec3, vec4 } from 'three-study/tsl'
import { rk4 } from '../_shared/studies/rk4.ts'
import { particleFlow } from '../_shared/studies/particleFlow.ts'
import { trailBuffer } from '../_shared/studies/trails.ts'

export const dt = 0.015625
const tau = 2 * Math.PI
export function abc(renderer: T.WebGPURenderer) {
  const a = uniform(1),
    b = uniform(1),
    c = uniform(1)
  const width = uniform(1)
  const field = (p: T.Node<'vec3'>) =>
    vec3(
      sin(p.z).mul(a).add(cos(p.y).mul(c)),
      sin(p.x).mul(b).add(cos(p.z).mul(a)),
      sin(p.y).mul(c).add(cos(p.x).mul(b)),
    )
  const trails = trailBuffer(4096, 129)
  const project = (p: T.Node<'vec3'>) => p.div(5)
  const solver = particleFlow(renderer, {
    capacity: 4096,
    release(id) {
      const k = id.mul(3)
      const seed = vec3(hash(k), hash(k.add(1)), hash(k.add(2)))
      return vec4(seed.sub(0.5).mul(tau).mul(width), seed.z)
    },
    step: p =>
      fract(rk4(field, p, dt).div(tau).add(0.5))
        .sub(0.5)
        .mul(tau),
    trails: {
      buffer: trails,
      cut: (p, q) => q.sub(p).length().greaterThan(Math.PI),
    },
  })
  const s = solver.state.toAttribute()
  return { ...solver, a, b, c, width, project, trails, particle: vec4(project(s.xyz), s.w) }
}
