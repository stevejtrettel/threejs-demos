import * as T from 'three-study/webgpu'
import { cos, fract, hash, sin, uniform, vec2, vec3, vec4 } from 'three-study/tsl'
import { tracedFlow } from '../_shared/studies/tracedFlow.ts'

export const dt = 1 / 200,
  capacity = 4096,
  history = 201
export const rod = (a: T.Node<'float'>) => vec2(sin(a), cos(a).negate())

// Solve the 2 x 2 mass matrix for angular accelerations. Coordinates are
// absolute angles measured from vertical down, followed by angular velocities.
function field(p: T.Node<'vec4'>) {
  const a = p.x,
    b = p.y,
    u = p.z,
    v = p.w
  const c = cos(a.sub(b)),
    s = sin(a.sub(b))
  const f = sin(a)
    .mul(-2)
    .sub(s.mul(v.mul(v)))
  const g = s.mul(u.mul(u)).sub(sin(b))
  const det = c.mul(c).negate().add(2)
  return vec4(u, v, f.sub(c.mul(g)).div(det), g.mul(2).sub(c.mul(f)).div(det))
}
export function pendulums(renderer: T.WebGPURenderer) {
  const initial = uniform(new T.Vector2()),
    spread = uniform(0.1)
  const solver = tracedFlow(renderer, {
    capacity,
    history,
    recordState: true,
    release(id) {
      const phase = hash(id).mul(Math.PI * 2)
      const offset = vec2(cos(phase), sin(phase))
        .mul(hash(id.add(8192)).sqrt())
        .mul(spread)
      return vec4(
        fract(
          initial
            .add(offset)
            .div(2 * Math.PI)
            .add(0.5),
        )
          .sub(0.5)
          .mul(2 * Math.PI),
        0,
        0,
      )
    },
    step(p) {
      const a = field(p).toVar()
      const b = field(p.add(a.mul(dt / 2))).toVar()
      const c = field(p.add(b.mul(dt / 2))).toVar()
      const d = field(p.add(c.mul(dt))).toVar()
      const q = p.add(
        a
          .add(b.add(c).mul(2))
          .add(d)
          .mul(dt / 6),
      )
      // Periodic angles keep precision after many complete rotations.
      return {
        next: vec4(
          fract(q.xy.div(2 * Math.PI).add(0.5))
            .sub(0.5)
            .mul(2 * Math.PI),
          q.zw,
        ),
      }
    },
    lift: p => vec3(rod(p.x).add(rod(p.y)), 0),
  })
  return { ...solver, initial, spread }
}

export function energy([a, b, u, v]: number[]) {
  return u! * u! + 0.5 * v! * v! + Math.cos(a! - b!) * u! * v! + 3 - 2 * Math.cos(a!) - Math.cos(b!)
}
