import * as T from 'three-study/webgpu'
import { cos, mix, step, uniform, uv, vec2 } from 'three-study/tsl'
import type { Pair } from 'kit/math'
import { curve, figure, label, points, region } from 'kit/figure'
import { gridInk, sheet, tube } from 'kit/three'
import { lab, slider, tabs } from '../_shared/studies/lab.ts'
import { movingStage } from '../_shared/studies/moving-stage.ts'
import { disk, enter, place, rim, strip } from './model.ts'
import './style.css'

const page = lab({
  title: 'A disk and a <em>Möbius strip</em>',
  description: 'Join opposite points of the edge of a disk and you get the projective plane. Boy’s surface puts it in space. Slide one cut and it is always a disk and a Möbius strip.',
  sidebar: '<div id="plane"></div>' + tabs('solid', 'Solid', ['Both', 'Disk', 'Möbius strip']),
  controls: slider('cut', 'Cut', 0.04, 0.96, 0.6, 0.01) + slider('apart', 'Pull apart', 0, 1, 0, 0.01),
  hint: 'Drag the surface to turn it. Drag the white point across the disk',
  math: `<h2>Boy’s surface</h2>
  <p>The projective plane is the disk |z| ≤ 1 with z and −z joined when |z| = 1. Drag the point out through the edge and it comes back in on the opposite side.</p>
  <p>Cut along |z| = c. The inside is a disk. The outside looks like a ring, but its outer edge is joined to itself half a turn away. That makes it a Möbius strip, with the old edge, in white, as its middle circle.</p>
  <p>The projective plane cannot lie in space without crossing itself. In 1901 Werner Boy found a way that crosses itself but has no creases or pinches. This is a formula of Robert Bryant and Robert Kusner:</p>
  <div class="formula">X = g/|g|², &nbsp; D = z⁶ + √5 z³ − 1</div>
  <div class="formula">g₁ = −3/2 Im z(1 − z⁴)/D<br>g₂ = −3/2 Re z(1 + z⁴)/D<br>g₃ = Im (1 + z⁶)/D − 1/2</div>
  <p>Three points of the disk go to the triple point, where three sheets cross. Among surfaces with a triple point this one bends as little as possible: the integral of H² is 12π.</p>`,
})
const stage = await movingStage(page.canvas, { eye: [3, 2.9, 7.4], floor: -1.75 })

const diskColor = '#f2a65a'
const stripColor = '#2a9d96'

/** One of the two pieces, solid or as glass. */
function piece(shape: typeof disk, tint: string) {
  const inner = uniform(0)
  const outer = uniform(1)
  // Rings and spokes are fixed to the disk |z| ≤ 1, so they do not move with the cut.
  const radius = mix(inner, outer, uv().x)
  const lines = gridInk(vec2(radius.mul(10), uv().y.mul(24)), 1)
  const solid = new T.MeshPhysicalNodeMaterial({ roughness: 0.35, clearcoat: 0.7, side: T.DoubleSide })
  // The shade repeats after half a turn, so it matches where the edge is joined.
  const shade = cos(uv().y.mul(4*Math.PI)).mul(0.5).add(0.5)
  const base = new T.Color(tint)
  const paint = mix(base, base.clone().lerp(new T.Color('white'), 0.18), shade)
  const oldEdge = step(0.988, radius)
  solid.colorNode = mix(mix(paint, new T.Color(0x0b2230), lines.mul(0.4)), new T.Color('white'), oldEdge)
  const glass = new T.MeshPhysicalNodeMaterial({
    color: tint, roughness: 0.2, transparent: true, opacity: 0.13, depthWrite: false, side: T.DoubleSide,
  })
  const mesh = sheet(shape(0.5), { samples: [65, 193], material: solid })
  mesh.receiveShadow = true
  return {
    mesh,
    move(cut: number) {
      mesh.update(shape(cut))
      inner.value = mesh.plan.domain.u.a
      outer.value = mesh.plan.domain.u.b
    },
    show(asSolid: boolean) {
      mesh.material = asSolid ? solid : glass
      mesh.castShadow = asSolid
    },
  }
}

const inside = piece(disk, diskColor)
const outside = piece(strip, stripColor)
const edge = tube(rim(0.5), { closed: true, segments: 256, radius: 0.022, color: 0x101820 })
const farEdge = tube(rim(0.5), { closed: true, segments: 256, radius: 0.022, color: 0x101820 })
const bead = new T.Mesh(new T.SphereGeometry(0.07, 32, 24), new T.MeshPhysicalNodeMaterial({ color: 'white', roughness: 0.2, clearcoat: 1 }))
bead.castShadow = true
// The disk and the strip each carry a copy of the edge when they part.
const diskGroup = new T.Group().add(inside.mesh, edge)
const stripGroup = new T.Group().add(outside.mesh, farEdge)
stage.scene.add(diskGroup, stripGroup, bead)

const circle = (r: number): Pair[] => Array.from({ length: 121 }, (_, i) =>
  [r*Math.cos(Math.PI*i/60), r*Math.sin(Math.PI*i/60)])
const unit = circle(1)
const flat = figure(page.el('plane'), {
  x: [-1.18, 1.18], y: [-1.18, 1.18], equal: true, zoom: false, title: 'The disk whose opposite edge points are joined',
  look: { background: { color: 'transparent' }, label: { color: 'var(--text)', font: 13 }, point: { color: 'var(--text)' } },
})
let point: Pair = [0.35, 0.2]

function drawPlane(cut: number) {
  const [x, y] = point
  const r = Math.hypot(x, y) || 1
  const opposite: Pair[] = [[x/r, y/r], [-x/r, -y/r]]
  flat.draw([
    region([unit, circle(cut)], { color: stripColor, fill: 0.85 }),
    region(circle(cut), { color: diskColor, fill: 0.9 }),
    curve(unit, { color: 'white', width: 2 }),
    curve(circle(cut), { color: '#101820', width: 2 }),
    curve(opposite, { color: 'var(--text)', width: 1, dash: [3, 4], opacity: 0.6 }),
    points(opposite, { role: 'point', size: 7 }),
    opposite.map((p, i) => label('A', p, { side: (i === 0) === (x >= 0) ? 'e' : 'w' })),
    points([point], { color: '#101820', size: 15 }),
    points([point], { color: 'white', size: 11 }),
  ])
}
flat.grab({
  press: pointer => {
    if (pointer.near([point]) !== null) return 'point'
    const [x, y] = pointer.at
    const r = Math.hypot(x, y) || 1
    const cut = page.value('cut')
    return pointer.near([[cut*x/r, cut*y/r]], 8) === null ? null : 'cut'
  },
  move: (pointer, held) => {
    if (held === 'point') point = enter(pointer.at)
    else {
      page.toggle(false)
      setCut(Math.hypot(...pointer.at))
    }
    page.invalidate()
  },
})

function setCut(cut: number) {
  page.input('cut').value = String(cut)
  page.output('cut')
}

let shown = 0
page.bind('solid', choice => { shown = choice })
page.input('cut').addEventListener('input', () => page.toggle(false))
page.el('reset').onclick = () => {
  setCut(0.6)
  page.input('apart').value = '0'
  page.output('apart')
  point = [0.35, 0.2]
  stage.resetView()
  page.invalidate()
}
stage.onOrbit(page.invalidate)
addEventListener('resize', page.invalidate)

// While playing, the cut slides from one end of its range to the other and back.
let phase = 0
page.toggle(false)
page.start(seconds => {
  if (seconds) {
    if (!phase) phase = Math.acos((0.5 - page.value('cut'))/0.46)
    phase += seconds/2
    setCut(0.5 - 0.46*Math.cos(phase))
  } else phase = 0

  const cut = page.value('cut')
  const apart = page.value('apart')
  inside.move(cut)
  outside.move(cut)
  inside.show(shown !== 2)
  outside.show(shown !== 1)
  edge.update(rim(cut))
  farEdge.update(rim(cut))
  diskGroup.position.x = -1.15*apart
  stripGroup.position.x = 1.15*apart

  const { x, y, z } = place(point)
  const home = Math.hypot(...point) <= cut ? diskGroup : stripGroup
  bead.position.set(x, y, z).add(home.position)
  drawPlane(cut)
  stage.render()
})
