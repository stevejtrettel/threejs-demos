import * as T from 'three-study/webgpu'
import { color, mix, uv, vec2 } from 'three-study/tsl'
import type { Pair } from 'kit/math'
import { samplePath } from 'kit/paths'
import { gridInk, sheet } from 'kit/three'
import { pathTubes } from 'kit/three/path'
import { correct, segment, shoot, torusMetric } from '../../../experiments/math/surface-curves/closed.ts'
import { D, X } from '../../../experiments/math/surface-curves/study.ts'
import { page } from './page.ts'
import { view3d } from './view.ts'
const p = page({ title: 'Closing a <i>geodesic</i>', about: 'Launch a geodesic around the hole of a torus and see where it comes back. Move the launch in either picture, or let Newton close it.' })
const eps = p.slider('Bump', { min: 0, max: .3, value: .15, step: .01, format: x => x.toFixed(2) }), g = p.step('metric', [eps], e => torusMetric(D, e))
interface Launch { z: Pair; closed: boolean; bump: number }
/** Follow the closed geodesic as the bump changes, in small steps. A cold Newton start can fail. */
function follow(z: Pair, from: number, to: number): Pair { const n = Math.max(1, Math.ceil(Math.abs(to - from)/.01)); for (let i = 1; i <= n; i++) z = correct(torusMetric(D, from + (to - from)*i/n), z).initial; return z }
const launch = p.state('launch', [g], {
  start: (g): Launch => { const [v, a] = follow([0, 0], 0, g.epsilon); return { z: [v + .004, a], closed: false, bump: g.epsilon } },
  carry: (old, g) => ({ ...old, z: old.closed ? follow(old.z, old.bump, g.epsilon) : old.z, bump: g.epsilon }),
  commands: { close: (s: Launch): Launch => { let z; try { z = correct(torusMetric(D, s.bump), s.z).initial } catch { z = follow([0, 0], 0, s.bump) } return { ...s, z, closed: true } } }, undo: 50 })
const orbit = p.step('orbit', [g, launch], (g, s) => shoot(g, s.z, 1e-10))
const returns = p.step('returns', [g, launch], (g, s) => { const all: Pair[] = [s.z]; try { for (let i = 0; i < 60; i++) all.push(segment(g, all.at(-1)!, 0, 2*Math.PI, 1e-8).end) } catch { /* it left the branch */ } return all })
const space = await view3d(p, { up: 'z', radius: 2.5, from: [1.5, -3, 3], caption: 'Drag along the green meridian to move the launch' })
const clay = new T.MeshPhysicalNodeMaterial({ roughness: .5, side: T.DoubleSide }); clay.colorNode = mix(color('#c9d6d4'), color('#41605f'), gridInk(uv().mul(vec2(24, 12)), 1).mul(.5))
const mat = (c: string) => new T.MeshPhysicalNodeMaterial({ color: c, roughness: .35 }), red = mat('#d9481c'), green = mat('#2f8c8a'), on = (u: number, v: number) => { const q = X.evaluate(u, v - 2*Math.PI*Math.round(v/(2*Math.PI))); return [q.x, q.y, q.z] as const }
space.draw([], () => [Object.assign(sheet(X, { samples: [193, 97], material: clay }), { receiveShadow: true, castShadow: true }), pathTubes(samplePath([-1.2, 1.2], v => on(0, v)), { radius: .015, material: green })])
space.draw([orbit], o => [pathTubes(samplePath([0, 2*Math.PI], u => on(u, o.trajectory.evaluate(u)[0]!), { segments: 240 }), { radius: .025, material: red })])
space.point([launch], s => on(0, s.z[0]), { color: '#1d3440', size: .06 })
const side = new T.Plane(new T.Vector3(0, 1, 0))
const meridian = (ray: T.Ray) => { const h = ray.intersectPlane(side, new T.Vector3()); return h && { v: Math.atan2(h.z, 2 - h.x), off: Math.abs(Math.hypot(h.z, 2 - h.x) - 1), x: h.x } }
space.grab(launch, [], { press: ray => { const m = meridian(ray); return m && m.x > 0 && m.off < .15 && Math.abs(m.v) < 1.3 ? true : null },
  move: (ray, s): Launch => ({ ...s, z: [Math.max(-1, Math.min(1, meridian(ray)?.v ?? s.z[0])), s.z[1]], closed: false }) })
const plane = p.plane([-1, 1], [-.8, .8], 'Section: latitude and angle at each return')
plane.grab(launch, [], { move: (z, s) => ({ ...s, z, closed: false }) })
plane.show([returns], all => all.map((z, i) => { const [x, y] = plane.at(z); return `<circle cx="${x}" cy="${y}" r="${i ? 2.2 : 7}" fill="${i ? '#d9481c' : '#1d3440'}"/>` }).join(''))
p.button('Close it', () => { launch.do.close() })
p.readout('Gap', [orbit], o => o.error.toExponential(1)); p.readout('Length', [orbit], o => o.length.toFixed(6))
Object.assign(window, { p, eps, launch, orbit, returns, space })
