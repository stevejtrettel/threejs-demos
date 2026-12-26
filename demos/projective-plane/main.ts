import * as T from 'three-study/webgpu'
import { cos, mix, step, uniform, uv, vec2 } from 'three-study/tsl'
import type { Pair, Triple } from 'kit/math'
import { curve, label, points, region } from 'kit/figure'
import { gridInk } from 'kit/three'
import { ball, moved, page, paint, sheet, tube } from 'kit/page'
import { disk, enter, place, rim, strip } from './model.ts'

const p = page({
  title: 'A disk and a Möbius strip',
  about:
    'Join opposite points of the edge of a disk and you get the projective plane. Boy’s surface puts it in space. Slide one cut and it is always a disk and a Möbius strip.',
  notes: `<h2>Boy’s surface</h2>
  <p>The projective plane is the disk |z| ≤ 1 with z and −z joined when |z| = 1. Drag the point out through the edge and it comes back in on the opposite side.</p>
  <p>Cut along |z| = c. The inside is a disk. The outside looks like a ring, but its outer edge is joined to itself half a turn away. That makes it a Möbius strip, with the old edge, in white, as its middle circle.</p>
  <p>The projective plane cannot lie in space without crossing itself. In 1901 Werner Boy found a way that crosses itself but has no creases or pinches. This is a formula of Robert Bryant and Robert Kusner:</p>
  <div class="formula">X = g/|g|², &nbsp; D = z⁶ + √5 z³ − 1</div>
  <div class="formula">g₁ = −3/2 Im z(1 − z⁴)/D<br>g₂ = −3/2 Re z(1 + z⁴)/D<br>g₃ = Im (1 + z⁶)/D − 1/2</div>
  <p>Three points of the disk go to the triple point, where three sheets cross. Among surfaces with a triple point this one bends as little as possible: the integral of H² is 12π.</p>`,
})
const LEAST = 0.04
const MOST = 0.96
const cut = p.slider('Cut', { min: LEAST, max: MOST, step: 0.01, value: 0.6 })
const apart = p.slider('Pull apart', { min: 0, max: 1, step: 0.01, value: 0 })
const solid = p.choice('Solid', ['Both', 'Disk', 'Möbius strip'])
const point = p.state('point', [], (): Pair => [0.35, 0.2])

// The cut slides from one end of its range to the other and back.
let direction = 1
p.motion(
  'Slide the cut',
  cut,
  [],
  (cut, dt) => {
    if (cut >= MOST) direction = -1
    if (cut <= LEAST) direction = 1
    return cut + 0.15 * direction * dt
  },
  { running: false },
)

const diskColor = '#f2a65a'
const stripColor = '#2a9d96'

/** The material of one piece, whose radii run from `inner` to `outer`. */
function pieceMaterial(tint: string) {
  const inner = uniform(0)
  const outer = uniform(1)
  // Rings and spokes are fixed to the disk |z| ≤ 1, so they do not move with the cut.
  const radius = mix(inner, outer, uv().x)
  const lines = gridInk(vec2(radius.mul(10), uv().y.mul(24)), 1)
  // The shade repeats after half a turn, so it matches where the edge is joined.
  const shade = cos(uv().y.mul(4 * Math.PI))
    .mul(0.5)
    .add(0.5)
  const base = new T.Color(tint)
  const color = mix(base, base.clone().lerp(new T.Color('white'), 0.18), shade)
  const oldEdge = step(0.988, radius)
  const material = paint(tint, { roughness: 0.35, bothSides: true })
  material.colorNode = mix(
    mix(color, new T.Color(0x0b2230), lines.mul(0.4)),
    new T.Color('white'),
    oldEdge,
  )
  return {
    inner,
    outer,
    material,
    glass: paint(tint, { roughness: 0.2, opacity: 0.13, bothSides: true }),
  }
}
const inside = pieceMaterial(diskColor)
const outside = pieceMaterial(stripColor)
p.show('rings and spokes', [cut], cut => {
  inside.outer.value = cut
  outside.inner.value = cut
})

const plane = p.chart({
  x: [-1.18, 1.18],
  y: [-1.18, 1.18],
  equal: true,
  zoom: false,
  height: 340,
  caption: 'Drag the white point, or the cut',
})
const space = await p.space({
  up: 'y',
  radius: 1.9,
  from: [3, 2.9, 7.4],
  floor: -1.75,
  caption: 'Drag to turn',
})

// The disk and the strip each carry a copy of the edge when they part.
const shift = p.step('shift', [apart], (apart): Triple => [1.15 * apart, 0, 0])
const back = ([x]: Triple): Triple => [-x, 0, 0]
const edge = p.step('edge', [cut], cut =>
  tube(rim(cut), { radius: 0.022, color: '#101820', closed: true }),
)
space.draw('disk', [cut, solid, shift, edge], (cut, solid, shift, edge) => [
  moved(
    sheet(disk(cut), {
      material: solid === 'Möbius strip' ? inside.glass : inside.material,
      samples: [65, 193],
    }),
    back(shift),
  ),
  moved(edge, back(shift)),
])
space.draw('strip', [cut, solid, shift, edge], (cut, solid, shift, edge) => [
  moved(
    sheet(strip(cut), {
      material: solid === 'Disk' ? outside.glass : outside.material,
      samples: [65, 193],
    }),
    shift,
  ),
  moved(edge, shift),
])
space.draw('point', [point, cut, shift], (point, cut, shift) => {
  return moved(
    ball(place(point), { radius: 0.07, color: 'white' }),
    Math.hypot(...point) <= cut ? back(shift) : shift,
  )
})

const circle = (r: number): Pair[] =>
  Array.from({ length: 121 }, (_, i) => [
    r * Math.cos((Math.PI * i) / 60),
    r * Math.sin((Math.PI * i) / 60),
  ])
const unit = circle(1)
plane.draw('plane', [cut, point], (cut, point) => {
  const [x, y] = point
  const r = Math.hypot(x, y) || 1
  const opposite: Pair[] = [
    [x / r, y / r],
    [-x / r, -y / r],
  ]
  return [
    region([unit, circle(cut)], { color: stripColor, fill: 0.85 }),
    region(circle(cut), { color: diskColor, fill: 0.9 }),
    curve(unit, { color: 'white', width: 2 }),
    curve(circle(cut), { color: '#101820', width: 2 }),
    curve(opposite, { role: 'point', width: 1, dash: [3, 4], opacity: 0.6 }),
    points(opposite, { size: 7 }),
    opposite.map((p, i) => label('A', p, { side: (i === 0) === x >= 0 ? 'e' : 'w' })),
    points([point], { color: '#101820', size: 15 }),
    points([point], { color: 'white', size: 11 }),
  ]
})
plane.grab(point, {
  press: (pointer, point) => pointer.near([point]),
  move: pointer => enter(pointer.at),
})
plane.grab(cut, {
  press(pointer, cut) {
    const [x, y] = pointer.at
    const r = Math.hypot(x, y) || 1
    return pointer.near([[(cut * x) / r, (cut * y) / r]], 8)
  },
  move: pointer => Math.hypot(...pointer.at),
})
