import * as T from 'three-study/webgpu'
import { triangleMesh } from 'kit/mesh-fields'
import { commands, load, rebuild, type Lab } from '../core/mesh-edits.ts'
import { arrows, paint, rods } from './marks.ts'
import { meshSheet } from './mesh.ts'
import { page } from './page.ts'
import { view3d } from './view.ts'
const p = page({ title: 'Edit a <i>mesh</i>', about: 'Click near an edge to select a half-edge. Gold is the half-edge, pink its twin.' })
const shape = p.choice('Surface', ['Cut torus', 'Torus', 'Icosphere', 'Cylinder'])
const index = p.step('index', [shape], s => ['Cut torus', 'Torus', 'Icosphere', 'Cylinder'].indexOf(s))
const lab = p.state('mesh', [index], { start: i => load(i), commands, undo: 200, remember: (a, b) => a.faces !== b.faces, save: s => ({ x: [...s.x], faces: [...s.faces], h: [s.m.tail[s.h]!, s.m.head(s.h)] as const }), load: d => rebuild(d) })
const space = await view3d(p, { up: 'z', radius: 1.35, floor: -.75, caption: 'Drag to orbit, click to select' })
const at = (s: Lab, i: number) => [s.x[3*i]!, s.x[3*i + 1]!, s.x[3*i + 2]!] as const
const clay = new T.MeshPhysicalNodeMaterial({ color: '#4c72b0', roughness: .6, flatShading: true, side: T.DoubleSide }), line = paint('#1b2d44'), gold = paint('#ffb52e'), rose = paint('#f0567e')
const mesh = p.step('triangles', [lab], s => triangleMesh({ x: s.x, faces: s.faces }))
space.draw([mesh], m => [meshSheet(m, { material: clay })])
space.draw([lab], s => [rods(Array.from({ length: s.m.E }, (_, e) => [at(s, s.m.tail[2*e]!), at(s, s.m.tail[2*e + 1]!)] as const), .004, line)])
space.draw([lab], s => ([[s.h, gold], [s.h ^ 1, rose]] as const).flatMap(([h, m]) => { // lift each arrow off the surface, toward its own face
  const a = at(s, s.m.tail[h]!), b = at(s, s.m.head(h)), f = s.m.exterior(h) ? h ^ 1 : h, c = at(s, s.m.tail[s.m.prev[f]!]!), side = s.m.exterior(h) ? -.14 : .14
  const to = (t: number) => a.map((x, k) => x + t*(b[k]! - x) + side*(c[k]! - (x + b[k]!)/2)) as unknown as readonly [number, number, number]
  return arrows([[to(.1), to(.9)]], .011, m) }))
space.pick(hit => { const read = (hit.object as any).readHit; if (!read) return
  const { face, weights } = read(hit), k = weights.indexOf(Math.min(...weights)), f = lab.value.faces; lab.do.select(f[3*face + (k + 1)%3]!, f[3*face + (k + 2)%3]!) })
for (const op of ['flip', 'split', 'collapse'] as const) p.button(op[0]!.toUpperCase() + op.slice(1), () => lab.do[op]())
p.button('Undo', () => lab.undo()); p.button('Redo', () => lab.redo())
p.readout('V − E + F', [lab], s => `${s.m.V} − ${s.m.E} + ${s.m.F} = ${s.m.chi}`)
Object.assign(window, { p, lab, shape, space })
