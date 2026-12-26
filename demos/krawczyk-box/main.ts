import type { Box as Corners } from 'kit/three'
import { axes, field, points, vertical, type RGBA } from 'kit/figure'
import { sections, triangulate } from 'kit/geometry'
import { surface, type Triple } from 'kit/math'
import { certifiedRadiusWindow, krawczyk, type KrawczykVerdict } from '@/math/certify'
import { newton } from '@/math/rootfind'
import { F, SOLUTIONS, height, intervalSystem, squareSystem } from '../_shared/fermatSystem'
import { balls, boxes, page, paint, rods, sheet } from 'kit/page'

type Box = readonly (readonly [number, number])[]

const p = page({
  title: 'From fifteen digits to a theorem',
  about:
    'The frame is a box X around an approximate root. The solid is its image K(X). If K(X) lies inside X, there is exactly one root in X. Drag the center, or take the radius, and see the two ways it can fail.',
})
const VERDICTS: Record<KrawczykVerdict, { words: string; color: string; rgb: RGBA }> = {
  certified: { words: 'One root, proved', color: '#3f8f5e', rgb: [0.25, 0.56, 0.37] },
  'no-contraction': {
    words: 'Box too big, K does not contract',
    color: '#8e3d6b',
    rgb: [0.8, 0.67, 0.75],
  },
  'center-off': { words: 'K(X) slips out', color: '#c25a35', rgb: [0.91, 0.74, 0.67] },
  singular: { words: 'Singular', color: '#777777', rgb: [0.78, 0.78, 0.78] },
}
const root = toPoint(newton(squareSystem, SOLUTIONS[0]!).point)

function toPoint(q: ArrayLike<number>): Triple {
  return [q[0]!, q[1]!, q[2]!]
}

// The center can be dragged. The radius goes up and down by itself until it is taken.

const LEAST = -16
const MOST = -0.8
const center = p.state('center', [], (): Triple => [
  root[0] + 0.012,
  root[1] - 0.009,
  root[2] + 0.006,
])
const sweep = p.state('sweep', [], () => ({ log: -1.5, direction: 1 }))
p.motion('Sweep the radius', sweep, [], ({ log, direction }, dt) => {
  const next = log + 0.22 * direction * dt
  if (next > MOST) return { log: MOST, direction: -1 }
  // From a tiny radius set by hand it climbs back. By itself it does not go below 10^{-2}.
  if (next < -2) return { log: next, direction: 1 }
  return { log: next, direction }
})
const moved = (log: number) => ({ log, direction: 1 })
p.slider('Radius', {
  of: sweep,
  read: ({ log }) => log,
  write: (_sweep, log) => moved(log),
  min: LEAST,
  max: MOST,
  step: 0.01,
  format: log => (10 ** log).toExponential(1),
})
p.button('Newton step', () =>
  center.change(c => toPoint(newton(squareSystem, [...c], { maxIterations: 1 }).point)),
)

const test = p.step('test', [center, sweep], (center, { log }) =>
  krawczyk(intervalSystem, [...center], 10 ** log),
)
const provedFor = p.step('proved for', [center], center =>
  certifiedRadiusWindow(intervalSystem, [...center]),
)

p.readout('Verdict', [test], ({ verdict }) => VERDICTS[verdict].words)
p.readout('‖G(center)‖', [test], ({ residual }) => residual.toExponential(1))
p.readout('‖I − Y·DG(X)‖', [test], ({ contraction }) => contraction.toFixed(3))
p.readout('Proved for r in', [provedFor], ({ min, max }) =>
  min && max ? `[${min.toExponential(1)}, ${max.toExponential(1)}]` : null,
)

const strip = p.chart({
  x: [LEAST, 0],
  y: [0, 1],
  zoom: false,
  height: 180,
  caption: 'Every radius for this center. A green one proves the root. Drag the line',
})
const space = await p.space({
  radius: 1.2,
  from: [3, -1.2, 1.6],
  caption: 'Magnified 8 times. Drag the dark center',
})

// Space, magnified about the root

const MAGNIFICATION = 8
const magnified = (q: ArrayLike<number>): Triple => [
  MAGNIFICATION * (q[0]! - root[0]),
  MAGNIFICATION * (q[1]! - root[1]),
  MAGNIFICATION * (q[2]! - root[2]),
]
const cornersOf = (box: Box): Corners => [
  magnified(box.map(([low]) => low)),
  magnified(box.map(([, high]) => high)),
]

/** The twelve edges of a box with these opposite corners. */
function edges([a, b]: Corners): Corners[] {
  return [0, 1, 2].flatMap(k =>
    [0, 1, 2, 3].map((side): Corners => {
      const start = [...a] as [number, number, number]
      if (side & 1) start[(k + 1) % 3] = b[(k + 1) % 3]!
      if (side & 2) start[(k + 2) % 3] = b[(k + 2) % 3]!
      const end = [...start] as [number, number, number]
      end[k] = b[k]!
      return [start, end]
    }),
  )
}

const HALF = 0.15
const patch = surface([root[0] - HALF, root[0] + HALF], [root[1] - HALF, root[1] + HALF], (x, y) =>
  magnified([x, y, height(x, y)]),
)
const triangles = triangulate(patch, { samples: [81, 81] })
/** The curve on the surface where one component of F has a value. */
const level = (component: 0 | 1, value: number) =>
  sections(
    triangles.sampleField((x, y) => F.value([x, y, height(x, y)])[component]!),
    [value],
  )[0]!.lines.map(({ path }) => path.points as readonly (Triple | null)[])

const cloth = paint('#cfd8d8', { opacity: 0.55, roughness: 0.9, bothSides: true })
const glass = Object.fromEntries(
  Object.entries(VERDICTS).map(([verdict, { color }]) => [
    verdict,
    paint(color, { opacity: 0.45 }),
  ]),
)

space.draw('equations', [], () => [
  rods(level(0, 0), { radius: 0.012, color: '#7a1f2c' }),
  rods(level(1, 1), { radius: 0.012, color: '#c79025' }),
  balls([[0, 0, 0]], { radius: 0.035, color: '#2e8b87' }),
])
space.draw('surface', [], () => sheet(patch, { material: cloth, samples: [81, 81] }))
space.draw('box X', [test], ({ box }) =>
  rods(edges(cornersOf(box)), { radius: 0.012, color: '#2c2c2c' }),
)
space.draw('image K(X)', [test], ({ image, verdict }) =>
  image.length ? boxes([cornersOf(image)], { material: glass[verdict]! }) : null,
)
space.draw('center', [center], center =>
  balls([magnified(center)], { radius: 0.03, color: '#2c2c2c' }),
)
space.grab(center, {
  press: (pointer, center) =>
    pointer.near([magnified(center)]) === null ? null : magnified(center),
  move(pointer, _center, plane) {
    const [x, y, z] = pointer.beside(plane)
    return [root[0] + x / MAGNIFICATION, root[1] + y / MAGNIFICATION, root[2] + z / MAGNIFICATION]
  },
})

// The strip of radii

const RADII = 400
const stripes = p.step('stripes', [center], center => {
  const colors = Array.from(
    { length: RADII },
    (_, i) =>
      VERDICTS[
        krawczyk(intervalSystem, [...center], 10 ** (LEAST * (1 - (i + 0.5) / RADII))).verdict
      ].rgb,
  )
  return field(
    log => colors[Math.min(RADII - 1, Math.max(0, Math.floor(RADII * (1 - log / LEAST))))]!,
  )
})
const decades = [-16, -12, -8, -4, 0].map(n => [n, `10^{${n}}`] as const)
strip.draw('strip', [stripes, sweep], (stripes, { log }) => [
  stripes,
  axes({ place: 'edge', xTicks: decades, yTicks: [] }),
  vertical(log, { color: '#222', width: 3 }),
  points([[log, 0.5]], { color: '#222', size: 13 }),
])
strip.grab(sweep, {
  press: (pointer, { log }) => pointer.near([[log, pointer.at[1]]], 20),
  move: pointer => moved(Math.min(MOST, pointer.at[0])),
})
