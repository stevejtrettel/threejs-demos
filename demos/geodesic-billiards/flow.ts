import * as T from 'three-study/webgpu'
import {
  If,
  Loop,
  cos,
  exp,
  float,
  hash,
  sin,
  uint,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three-study/tsl'
import { tracedFlow } from '../_shared/studies/tracedFlow.ts'
import { extent, hills, type Terrain } from '../geodesic-boards/model.ts'

type V = T.Node<'vec2'>
export const ds = 0.025,
  capacity = 8192,
  history = 81
const bounds = vec2(extent.u.b, extent.v.b)

export function billiards(renderer: T.WebGPURenderer) {
  const peaks = hills.ridge.map(() => ({ shape: uniform(new T.Vector4()), height: uniform(0) }))
  function terrain(kind: Terrain) {
    peaks.forEach(({ shape, height }, i) => {
      const [x, y, h, a, b] = hills[kind][i] ?? [0, 0, 0, 0, 0]
      shape.value.set(x, y, a, b)
      height.value = h
    })
  }
  terrain('ridge')
  // For a Gaussian term z, D²z[v,v] = z ((D log|z| · v)² - 2 vᵀAv).
  function graph(q: V, v?: V) {
    const z = float(0).toVar(),
      g = vec2(0).toVar(),
      h = float(0).toVar()
    for (const { shape, height } of peaks) {
      const d = q.sub(shape.xy),
        a = shape.zw
      const f = height.mul(exp(d.dot(d.mul(a)).negate()))
      const u = d.mul(a).mul(-2)
      z.addAssign(f)
      g.addAssign(u.mul(f))
      if (v) {
        const r = u.dot(v)
        h.addAssign(f.mul(r.mul(r).sub(v.dot(v.mul(a)).mul(2))))
      }
    }
    return { z, g, h }
  }
  function lift(q: V) {
    const { z, g } = graph(q)
    return vec3(q, z).add(vec3(g.negate(), 1).normalize().mul(0.028))
  }
  function unit(g: V, v: V) {
    const slope = g.dot(v)
    return v.div(v.dot(v).add(slope.mul(slope)).sqrt())
  }
  function halfKick(q: V, v: V) {
    const { g, h } = graph(q, v)
    const coeff = g.mul(float(ds / 4).div(g.dot(g).add(1)))
    const mid = v.sub(coeff.mul(h))
    return v.sub(coeff.mul(2).mul(graph(q, mid).h))
  }
  const source = uniform(new T.Vector2()),
    angle = uniform(0),
    spread = uniform(0.01),
    fan = uniform(0)
  const ensemble = tracedFlow(renderer, {
    capacity,
    history,
    release(id, generation) {
      const key = id.mul(uint(3)).add(generation.mul(uint(2654435769)))
      const phase = hash(key).mul(2 * Math.PI)
      const q = source
        .add(vec2(cos(phase), sin(phase)).mul(hash(key.add(1)).sqrt().mul(spread)))
        .toVar()
      const a = angle.add(hash(key.add(2)).sub(0.5).mul(fan))
      const g = graph(q).g
      // Gram-Schmidt on X_u, X_v. Angle is measured in an orthonormal frame.
      const A = g.x.mul(g.x).add(1).sqrt(),
        B = g.x.mul(g.y).div(A)
      const C = g.dot(g).add(1).sqrt().div(A)
      const y = sin(a).div(C)
      return vec4(q, vec2(cos(a).sub(B.mul(y)).div(A), y))
    },
    lift: p => lift(p.xy),
    step: p => {
      // Symmetric half kicks around a straight drift in the chart. The
      // velocity-dependent kicks use an explicit midpoint predictor.
      const q = p.xy.toVar(),
        v = p.zw.toVar()
      v.assign(halfKick(q, v))
      const remaining = float(ds).toVar()
      const bend = q.toVar()
      // Intersect the drift with the first wall and spend the unused
      // fraction in the reflected direction. Handle a second wall near corners.
      Loop(2, () => {
        const end = q.add(v.mul(remaining))
        If(end.x.abs().greaterThan(bounds.x).or(end.y.abs().greaterThan(bounds.y)), () => {
          const time = bounds.sub(q.mul(v.sign())).div(v.abs().max(1e-12))
          const vertical = time.x.lessThanEqual(time.y)
          const t = time.x.min(time.y).clamp(0, remaining).toVar()
          q.addAssign(v.mul(t))
          q.assign(q.clamp(bounds.negate(), bounds))
          bend.assign(q)
          remaining.subAssign(t)
          // Reflection fixes the tangent component under G = I + g gᵀ.
          const tangent = vertical.select(vec2(0, 1), vec2(1, 0))
          const g = graph(q).g
          const Gt = tangent.add(g.mul(g.dot(tangent)))
          v.assign(tangent.mul(v.dot(Gt).mul(2).div(tangent.dot(Gt))).sub(v))
        })
      })
      q.assign(q.add(v.mul(remaining)).clamp(bounds.negate(), bounds))
      const out = halfKick(q, v)
      return { next: vec4(q, unit(graph(q).g, out)), via: lift(bend) }
    },
  })
  return { ...ensemble, terrain, source, angle, spread, fan }
}
