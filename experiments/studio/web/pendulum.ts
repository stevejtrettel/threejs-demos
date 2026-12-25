import { energy, release, step, swing as swung, type Swing } from '../core/pendulum.ts'
import { balls, onPlane, paint, rods } from './marks.ts'
import { page } from './page.ts'
import { view3d } from './view.ts'
const p = page({ title: 'Grab the <i>pendulum</i>', about: 'Throw the bob, or drag the point in the phase portrait. Both views show the same state.' })
const swing = p.state('pendulum', [], { start: (): Swing => ({ q: 1.2, p: 0 }), step, fling: release })
const space = await view3d(p, { up: 'y', radius: 1.3, center: [0, -.25, 0], from: [0, .15, 4], caption: 'Drag the bob' })
const bob = p.step('bob', [swing], s => [Math.sin(s.q), -Math.cos(s.q), 0] as const), steel = paint('#46525c', { metalness: .4 })
space.draw([], () => [balls([[0, 0, 0]], .05, steel)])
space.draw([bob], b => [rods([[[0, 0, 0], b]], .018, steel)])
space.point([bob], b => b, { color: '#d9481c', size: .13 })
const wall = onPlane([0, 0, 1])
space.grab(swing, [], { press: (ray, s) => { const h = wall(ray)!; return Math.hypot(h[0] - Math.sin(s.q), h[1] + Math.cos(s.q)) < .25 ? true : null }, move: (ray, s) => { const [x, y] = wall(ray)!; return swung(s, Math.atan2(x, -y)) } })
const phase = p.plane([-Math.PI, Math.PI], [-3, 3], 'Phase portrait: angle and momentum')
phase.shade([], () => (q, m) => { const E = energy(q, m), t = Math.max(-1, Math.min(1, (E - 1)/2)), d = E/.25, line = Math.abs(d - Math.round(d))*.25/Math.hypot(Math.sin(q), m, .05) < .012 ? .45 : 1
  const c = t < 0 ? [245 + t*174, 245 + t*130, 247 + t*30] : [245 - t*23, 245 - t*163, 247 - t*176]; return [c[0]!*line, c[1]!*line, c[2]!*line] })
phase.point([swing], s => [Math.atan2(Math.sin(s.q), Math.cos(s.q)), Math.max(-3, Math.min(3, s.p))], { size: 7 })
phase.grab(swing, [], { move: ([q, m]) => ({ q, p: m }) })
p.readout('Energy', [swing], s => energy(s.q, s.p).toFixed(4))
Object.assign(window, { p, swing, space })
