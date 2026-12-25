import * as T from 'three-study/webgpu'
import { abs, color, mix, float } from 'three-study/tsl'
import { surface } from 'kit/math'
import { triangulate } from 'kit/geometry'
import { gridInk } from 'kit/three'
import { sphere4, type Free, type P2, type Sphere4 } from '../core/linkage.ts'
import { balls, paint, rods } from './marks.ts'
import { chartUV, fieldValue, meshSheet } from './mesh.ts'
import { closest } from '../core/near.ts'
import { page } from './page.ts'
import { view3d } from './view.ts'

const p = page({ title: 'Free motion of a <i>linkage</i>', about: 'Four unit rods between two pins. Every point of the sphere is a pose. Fling the point, or a hinge, and the linkage coasts along a geodesic.' })
const L = p.slider('L', { min: 2.05, max: 3.95, value: 3, step: .01, format: x => x.toFixed(2) }), rod = p.slider('Rod mass', { min: 0, max: 3, value: 0, step: .1, format: x => x.toFixed(1) })
const tint = p.choice('Color', ['Plain', 'Curvature', 'Bending'] as const), count = p.choice('Paths', [1, 10])
const M = p.step('poses', [L, rod], (L, rod) => sphere4(L, { rod }))

const motion = p.state('motion', [M, count], {
  start: (M, n) => M.fan(M.launch(M.pose(0, .3), Float64Array.of(.2, -.9, .5, .3, -.1, .6)), n, .05),
  carry: (old, M, n) => old.length === n ? old.map(s => M.launch(M.nearest(s.q), s.v)) : M.fan(old[0]!, n, .05),
  step: (all, dt, M) => all.map(s => { for (let i = 0; i < 4; i++) s = M.free(s, dt/3); return s }),
  fling: (track, M, n) => { const a = track[0]!, b = track.at(-1)!, q = b.state[0]!.q, d = q.map((x, i) => (x - a.state[0]!.q[i]!)/(b.time - a.time || 1)); return M.fan(M.launch(q, d), n, .05) },
})

// Left: the sphere of poses
const ball = (phi: number, t: number) => [Math.cos(phi)*Math.cos(t), Math.cos(phi)*Math.sin(t), Math.sin(phi)] as const, onBall = (M: Sphere4, q: Free['q']) => ball(...M.angles(q))
const top = Math.PI/2, patch = triangulate(surface([-top, top], [0, 2*Math.PI], ball), { samples: [97, 192], periodic: 'v' })
const blank = patch.sampleField(() => 0)
const field = p.step('color', [M, tint], (M, tint) => { const f = (a: number, t: number) => { const s = M.shape(Math.max(-top + .02, Math.min(top - .02, a)), t); return tint === 'Curvature' ? s.K : s.bending }
  if (tint === 'Plain') return blank
  const raw = patch.sampleField(f).coefficients(), size = [...raw].map(Math.abs).sort((a, b) => a - b)[Math.floor(raw.length*.98)]!; return patch.mesh.field(raw.map(x => Math.sign(x)*Math.min(1, Math.abs(x)/size)**.45)) })
const shell = new T.MeshPhysicalNodeMaterial({ roughness: .35, clearcoat: .7, clearcoatRoughness: .2, side: T.DoubleSide })
shell.colorNode = mix(mix(color('#e9dfc8'), fieldValue.greaterThan(0).select(color('#c22f2a'), color('#2b50b8')), abs(fieldValue).min(float(1))), color('#8a7f66'), gridInk(chartUV.mul(8/Math.PI), 1.3).mul(.55))
const space = await view3d(p, { up: 'z', radius: 1.15, from: [4, 1, 1.2], caption: 'Poses: drag the point and let go' })
space.draw([field], f => [meshSheet(patch.mesh, { material: shell, field: f, chart: patch.coordinates })])
const bead = paint('#7a1f2c')
space.draw([M, motion], (M, all) => [balls(all.map(s => onBall(M, s.q)), all.length > 1 ? .035 : .07, bead)])
space.trail(motion, all => all.map(s => onBall(M.value, s.q)), { radius: .012, points: 8000 })
const globe = new T.Sphere(new T.Vector3(), 1)
space.grab(motion, [M], { press: ray => ray.intersectSphere(globe, new T.Vector3()) && true,
  move: (ray, all, _, __, M) => { const h = ray.intersectSphere(globe, new T.Vector3()) ?? ray.closestPointToPoint(globe.center, new T.Vector3()).normalize(); const q = M.pose(Math.asin(Math.max(-1, Math.min(1, h.z))), Math.atan2(h.y, h.x)); return all.map(s => ({ q, v: s.v })) } })

// Right: the mechanism
const steel = paint('#a9a294', { metalness: .8, roughness: .32 }), plane = new T.Plane(new T.Vector3(0, 0, 1))
const table = await view3d(p, { up: 'y', radius: 1.55, center: [1.5, 0, 0], from: [0, 0, 5], caption: 'The linkage: drag a hinge' })
const flat = ([x, y]: P2, L: number) => [x - L/2 + 1.5, y, 0] as const
table.draw([M, motion], (M, all) => all.flatMap(s => { const j = M.joints(s.q).map(x => flat(x, M.L)), thin = all.length > 1 ? .4 : 1; return [rods(M.bars.map(([a, b]) => [j[a]!, j[b]!] as const), .04*thin, steel), balls(j, .085*thin, bead)] }))
const under = (ray: T.Ray, L: number): P2 => { const h = ray.intersectPlane(plane, new T.Vector3())!; return [h.x + L/2 - 1.5, h.y] }
table.grab(motion, [M], { press: (ray, all, M) => { const i = closest(M.joints(all[0]!.q), under(ray, M.L), .25); return i === 0 || i === 4 ? null : i },
  move: (ray, all, hinge, _, M) => { const q = M.reach(all[0]!.q, hinge, under(ray, M.L)); return all.map(s => ({ q, v: s.v })) } })
Object.assign(window, { p, L, rod, tint, count, M, motion, space, table })
