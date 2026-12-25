import * as T from 'three-study/webgpu'
import { mapPath, samplePath } from 'kit/paths'
import { gridInk, sheet } from 'kit/three'
import { pathTubes } from 'kit/three/path'
import { color, mix, uv, vec2 } from 'three-study/tsl'
import { torusOver } from '../core/hopf.ts'
import { onSphere, paint } from './marks.ts'
import { page } from './page.ts'
import { view3d } from './view.ts'
type P = readonly [number, number, number]
const p = page({ title: 'Bend a <i>Hopf torus</i>', about: 'Drag the beads. Every curve on the sphere lifts to a torus, and its area and holonomy decide the lattice.' })
const n = 7, c: P = [-5.6, 0, 0], r = 1.35, lats = p.input<readonly number[]>('latitudes', [.35, -.2, .3, -.15, .4, -.25, .1])
const torus = p.step('torus', [lats], torusOver), onBall = ([x, y, z]: P): P => [c[0] + r*x, c[1] + r*y, c[2] + r*z]
const space = await view3d(p, { up: 'z', radius: 3.6, center: [-1.6, 0, 0], from: [1, -5, 2.4], caption: 'Drag a bead on the sphere' })
const glaze = new T.MeshPhysicalNodeMaterial({ side: T.DoubleSide, roughness: .25, clearcoat: .8 }); glaze.colorNode = mix(color('#f2efe6'), color('#c8452c'), gridInk(uv().mul(vec2(12, 24)), 1.6).mul(.8))
const cord = paint('#d9481c')
space.draw([torus], t => [Object.assign(sheet(t.X, { samples: [97, 193], material: glaze }), { castShadow: true, receiveShadow: true })])
space.draw([], () => { const m = new T.Mesh(new T.SphereGeometry(r*.985, 64, 48), paint('#dfe6e6', { roughness: .6 })); m.position.set(...c); return [Object.assign(m, { dispose: () => m.geometry.dispose() })] })
space.draw([torus], t => [pathTubes(mapPath(samplePath([0, 1], s => t.loop(s).point, { segments: 160, closed: true }), onBall as any) as any, { radius: .025, material: cord })])
for (let i = 0; i < n; i++) { const a = 2*Math.PI*i/n
  space.point([lats], l => onBall([Math.cos(l[i]!)*Math.cos(a), Math.cos(l[i]!)*Math.sin(a), Math.sin(l[i]!)]), { color: '#1d3440', size: .09, through: true, drag: { on: onSphere(c, r), move: ([, , z]) => lats.set(lats.value.map((x, j) => j === i ? Math.max(-1.2, Math.min(1.2, Math.asin((z - c[2])/r))) : x)) } }) }
p.readout('Lattice τ', [torus], t => `${t.modulus[0].toFixed(3)} + ${t.modulus[1].toFixed(3)} i`)
Object.assign(window, { p, lats, torus, space })
