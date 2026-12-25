import * as T from 'three-study/webgpu'
import { color, mix } from 'three-study/tsl'
import * as H from '../core/hotmesh.ts'
import { paint, rods, skin } from './marks.ts'
import { fieldValue } from './mesh.ts'
import { page } from './page.ts'
import { view3d } from './view.ts'
const p = page({ title: 'Heat on a mesh you <i>edit</i>', about: 'Paint warmth on the surface while it spreads. Hold Shift and click near an edge to change the mesh under it.' })
const shape = p.choice('Surface', ['Icosphere', 'Torus'] as const), op = p.choice('Shift-click', ['split', 'flip', 'collapse'] as const), brush = p.choice('Brush', ['Warm', 'Cool'] as const)
const hot = p.state('mesh', [shape], { start: s => H.start(s === 'Torus' ? 1 : 2), step: s => H.flow(s), undo: 100, commands: { change: H.change } })
const space = await view3d(p, { up: 'z', radius: 1.3, floor: -1.15, caption: 'Paint, or drag outside to orbit' }), wire = paint('#33475a')
const clay = new T.MeshPhysicalNodeMaterial({ roughness: .55, side: T.DoubleSide }); clay.colorNode = mix(mix(color('#2b50b8'), color('#efe7d6'), fieldValue.add(1).clamp()), color('#d0381e'), fieldValue.clamp())
let hit: T.Object3D | undefined
space.draw([hot], s => [skin(s.x, s.faces, clay, s.u.coefficients()), rods(Array.from({ length: s.m.E }, (_, e) => [2*e, 2*e + 1].map(h => { const v = s.m.tail[h]!; return [s.x[3*v]!, s.x[3*v + 1]!, s.x[3*v + 2]!] as const }) as any), .0035, wire)])
const under = (ray: T.Ray) => { const c = new T.Raycaster(ray.origin, ray.direction); hit ??= space.scene.children.find(o => o instanceof T.Mesh && !(o instanceof T.InstancedMesh) && o.material === clay); return hit?.parent ? c.intersectObject(hit)[0] : (hit = undefined, undefined) }
space.grab(hot, [brush], { press: ray => under(ray) ? true : null, move: (ray, s, _, __, brush) => { const h = under(ray); return h ? H.warm(s, h.point.toArray(), .3, brush === 'Warm' ? .25 : -.25) : s } })
space.pick((h, shift) => { if (!shift || (h.object as T.Mesh).material !== clay || h.faceIndex == null) return; const w = h.barycoord!.toArray(), k = w.indexOf(Math.min(...w)), f = hot.value.faces; hot.do.change(op.value, f[3*h.faceIndex + (k + 1)%3]!, f[3*h.faceIndex + (k + 2)%3]!) })
p.button('Undo', () => hot.undo()); p.button('Redo', () => hot.redo()); p.readout('Heat', [hot], s => s.S.integral(s.u).toFixed(4)); p.readout('Vertices', [hot], s => s.m.V)
Object.assign(window, { p, hot, shape, op, space, H })
