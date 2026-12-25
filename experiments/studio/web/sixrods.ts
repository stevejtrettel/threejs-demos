import * as T from 'three-study/webgpu'
import { chain, type Free, type P2 } from '../core/linkage.ts'
import { balls, paint, rods } from './marks.ts'
import { closest } from '../core/near.ts'
import { page } from './page.ts'
import { view3d } from './view.ts'
const p = page({ title: 'More rods, <i>no picture</i> of the poses', about: 'With more than four rods the space of poses has too many dimensions to draw. Take hold of the mechanism itself.' })
const n = p.choice('Rods', [5, 6, 8, 12], 6), L = p.slider('L', { min: .5, max: 4, value: 2.5 })
const M = p.step('poses', [n, L], (n, L) => ({ ...chain(n, L), n, L }))
const arch = (n: number, L: number) => Float64Array.from(Array.from({ length: n - 1 }, (_, i) => { const t = (i + 1)/n; return [L*t, .8*Math.sin(Math.PI*t)*Math.sqrt(Math.max(.1, n*n/4 - L*L/4))] }).flat())
const motion = p.state('motion', [M], {
  start: (M): Free => { const q = M.nearest(arch(M.n, M.L)); return M.launch(q, q.map((_, i) => Math.cos(3*i + 1))) },
  carry: (old, M) => { if (old.q.length !== 2*(M.n - 1)) throw new RangeError('Another number of rods'); return M.launch(M.nearest(old.q), old.v) },
  step: (s, dt, M) => { for (let i = 0; i < 6; i++) s = M.free(s, dt/4); return s },
  fling: (track, M) => { const a = track[0]!, b = track.at(-1)!; return M.launch(b.state.q, b.state.q.map((x, i) => (x - a.state.q[i]!)/(b.time - a.time || 1))) },
})
const table = await view3d(p, { up: 'y', radius: 2.9, center: [0, 0, 0], from: [0, 0, 5], caption: 'Drag any hinge and throw it' }), steel = paint('#46525c', { metalness: .6 }), red = paint('#c8452c')
const place = (M: { L: number }, [x, y]: P2) => [x - M.L/2, y, 0] as const
table.draw([M, motion], (M, s) => { const j = M.joints(s.q).map(x => place(M, x)); return [rods(M.bars.map(([a, b]) => [j[a]!, j[b]!] as const), .05, steel), balls(j, .11, red)] })
table.trail(motion, s => [place(M.value, M.value.joints(s.q)[Math.floor(M.value.n/2)]!)], { radius: .018, color: '#2f8c8a', points: 1500 })
const plane = new T.Plane(new T.Vector3(0, 0, 1)), under = (ray: T.Ray, L: number): P2 => { const h = ray.intersectPlane(plane, new T.Vector3())!; return [h.x + L/2, h.y] }
table.grab(motion, [M], { press: (ray, s, M) => { const i = closest(M.joints(s.q), under(ray, M.L), .35); return i === 0 || i === M.n ? null : i }, move: (ray, s, hinge, _, M) => ({ q: M.reach(s.q, hinge, under(ray, M.L)), v: s.v }) })
Object.assign(window, { p, n, L, M, motion, table })
