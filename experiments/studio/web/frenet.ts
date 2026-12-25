import { samplePath } from 'kit/paths'
import { pathTubes } from 'kit/three/path'
import { reconstruct } from '../core/frenet.ts'
import { arrows, paint } from './marks.ts'
import { page } from './page.ts'
import { view3d } from './view.ts'
const p = page({ title: 'Curvature and <i>torsion</i>', about: 'Type how the curve should bend and twist. The Frenet equations build it.' }), L = 9
const k = p.formula('κ(s) =', '1 + 0.6cos(a s)', ['s', 'a']), t = p.formula('τ(s) =', '0.5sin(s)', ['s', 'a']), a = p.slider('a', { min: 0, max: 3, value: 1 }), s = p.slider('s', { min: -L, max: L, value: 1 })
const laws = p.step('laws', [k, t, a], (k, t, a) => ({ k: (s: number) => k(s, a), t: (s: number) => t(s, a) }))
const curve = p.step('curve', [laws], l => reconstruct(l.k, l.t, L)), path = p.step('path', [curve], c => samplePath([-L, L], s => c(s).x, { segments: 500 })), frame = p.step('frame', [curve, s], (c, s) => c(s))
const space = await view3d(p, { up: 'z', radius: 3.2, from: [2, -4, 2.6] }), cord = paint('#e9e4d6'), ink = [paint('#d9481c'), paint('#2f8c8a'), paint('#4a5fb5')]
space.draw([path], c => [pathTubes(c, { radius: .045, material: cord })])
space.draw([frame], f => [f.T, f.N, f.B].flatMap((v, i) => arrows([[f.x, f.x.map((x, j) => x + .9*v[j]!) as any]], .03, ink[i]!)))
const plot = p.plane([-L, L], [-2.2, 2.2], 'κ (orange) and τ (teal) along the curve', { aspect: 1.5 }), clip = (y: number) => Math.max(-2.2, Math.min(2.2, y))
plot.curve([laws], l => samplePath([-L, L], s => [s, clip(l.k(s))], { segments: 300 }), { color: '#d9481c' }); plot.curve([laws], l => samplePath([-L, L], s => [s, clip(l.t(s))], { segments: 300 }), { color: '#2f8c8a' })
plot.point([s, laws], (s, l) => [s, clip(l.k(s))], { size: 7, drag: ([x]) => s.set(x) })
Object.assign(window, { p, k, t, a, s, curve, space })
