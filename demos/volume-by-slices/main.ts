import { triangleMesh } from 'kit/mesh-fields'
import {
  area,
  axes,
  graph,
  horizontal,
  label,
  points,
  region as inside,
  vertical,
} from 'kit/figure'
import { surface } from 'kit/math'
import { balls, mesh, page, paint, sheet, rods } from 'kit/page'
import {
  defined,
  other,
  pointAt,
  simpson,
  sliceArea,
  volume,
  wall,
  type Interval,
  type Name,
  type Region,
} from './model.ts'

const p = page({
  title: 'Volume by slices',
  about:
    'Drag the slice. Its area is a height in the last chart, and the shaded area there is the volume swept so far. Integrate in the other order and the total agrees.',
})
const typed = p.formula('f(x, y) =', 'sin(2x) sin(2y) + 1.5', ['x', 'y'])
const held = p.choice('Slice at constant', ['x', 'y'] as const)
const part = p.slider('Slice', { min: 0, max: 1, step: 0.01, value: 0.4 })
const region = p.state('region', [], (): Region => ({ x: [1, 2.5], y: [0, 4] }))

const f = p.step('f', [typed], defined)
const position = p.step('position', [region, held, part], (region, held, part) => {
  const [a, b] = region[held]
  return a + part * (b - a)
})
const areaAt = p.step(
  'area at',
  [f, region, held],
  (f, region, held) => (s: number) => sliceArea(f, region, held, s),
)
const sliced = p.step('slice', [areaAt, position], (areaAt, s) => areaAt(s))
const swept = p.step('swept', [areaAt, region, held, position], (areaAt, region, held, s) =>
  simpson(areaAt, [region[held][0], s], 60),
)
const total = p.step('volume', [f, region], (f, region) => ({
  x: volume(f, region, 'x'),
  y: volume(f, region, 'y'),
}))

p.readout('Slice area', [sliced], area => area.toFixed(4))
p.readout('Swept', [swept], volume => volume.toFixed(4))
p.readout('∫∫ dy dx', [total], total => total.x.toFixed(6))
p.readout('∫∫ dx dy', [total], total => total.y.toFixed(6))

/** The slider's value for a slice through a point of the interval. */
const partOf = (s: number, [a, b]: Interval) => (s - a) / (b - a)

const map = p.chart({
  x: [-1, 5],
  y: [-1, 5],
  equal: true,
  zoom: false,
  caption: 'The region. Drag a corner',
})
const plot = p.chart({ x: [-1, 5], y: [-1, 10], zoom: false, caption: 'Area of the slice' })
const space = await p.space({
  radius: 2.6,
  center: [1.5, 2, 0.8],
  from: [4, -4, 3],
  caption: 'Drag the bead to move the slice',
})

// In space
const glass = paint('#8fc6d8', { opacity: 0.45, roughness: 0.2, bothSides: true })
const slab = paint('#d9481c', { roughness: 0.5, bothSides: true })
const bead = (region: Region, held: Name, s: number) =>
  [...pointAt(held, s, region[other(held)][0]), 0] as const

space.draw('graph', [f, region], (f, { x, y }) =>
  sheet(
    surface(x, y, (x, y) => [x, y, f(x, y)]),
    { material: glass, samples: [81, 81] },
  ),
)
space.draw('wall', [f, region, held, position], (f, region, held, s) => {
  const { corners, faces } = wall(f, region, held, s)
  return mesh(triangleMesh({ x: Float64Array.from(corners), faces: Uint32Array.from(faces) }), {
    material: slab,
  })
})
space.draw('outline', [region], ({ x: [a, b], y: [c, d] }) =>
  rods(
    [
      [
        [a, c, 0],
        [b, c, 0],
        [b, d, 0],
        [a, d, 0],
        [a, c, 0],
      ],
    ],
    { radius: 0.012, color: '#1d3440' },
  ),
)
space.draw('bead', [region, held, position], (region, held, s) =>
  balls([bead(region, held, s)], { radius: 0.09, color: '#d9481c' }),
)
space.grab(part, {
  press: pointer => pointer.near([bead(region.value, held.value, position.value)], 20),
  move(pointer, part) {
    const at = pointer.onPlane([0, 0, 1])
    return at ? partOf(at[held.value === 'x' ? 0 : 1], region.value[held.value]) : part
  },
})

// The region
const NARROWEST = 0.2
const cornersOf = ({ x, y }: Region) =>
  [
    [x[0], y[0]],
    [x[1], y[0]],
    [x[1], y[1]],
    [x[0], y[1]],
  ] as const
map.draw('map', [region, held, position], (region, held, s) => [
  inside(cornersOf(region), { role: 'second', outline: true }),
  axes({ x: 'x', y: 'y' }),
  (held === 'x' ? vertical : horizontal)(s, { role: 'accent' }),
  points([cornersOf(region)[0], cornersOf(region)[2]], { size: 12 }),
])
map.grab(region, {
  press: (pointer, region) => pointer.near([cornersOf(region)[0], cornersOf(region)[2]]),
  move({ at: [x, y] }, region, corner) {
    const moved = ([a, b]: Interval, t: number): Interval =>
      corner === 0 ? [Math.min(t, b - NARROWEST), b] : [a, Math.max(t, a + NARROWEST)]
    return { x: moved(region.x, x), y: moved(region.y, y) }
  },
})

// The areas
plot.window('plot window', [region, held, areaAt], (region, held, areaAt) => {
  const [a, b] = region[held]
  const heights = Array.from({ length: 41 }, (_, i) => areaAt(a + ((b - a) * i) / 40))
  const low = Math.min(0, ...heights)
  const high = Math.max(0.1, ...heights)
  const room = 0.12 * (high - low)
  return { x: [a - 0.3, b + 0.3], y: [low - room, high + 2 * room] }
})
plot.draw('plot', [areaAt, region, held, position], (areaAt, region, held, s) => {
  const [from, to] = region[held]
  return [
    area(areaAt, { from, to: s, role: 'accent' }),
    axes({ x: held, y: 'area' }),
    graph(areaAt, { from, to }),
    points([[s, areaAt(s)]], { role: 'accent', size: 12 }),
    label(`${held} = ${s.toFixed(2)}`, [s, areaAt(s)]),
  ]
})
plot.grab(part, {
  press: pointer => pointer.near([[position.value, sliced.value]], 20),
  move: pointer => partOf(pointer.at[0], region.value[held.value]),
})
