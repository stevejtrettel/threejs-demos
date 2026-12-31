// Bodies made of simple solids, and how they turn when nothing touches them.
import { add, cross, dot, norm, normalize, scale, type Triple } from 'kit/math'
import { rigidBody, SO3, type RigidBodyState } from 'kit/math/lie'

type Shape =
  | { readonly rod: readonly [Triple, Triple]; readonly radius: number }
  | { readonly ball: Triple; readonly radius: number }
  | { readonly box: readonly [Triple, Triple] }
/** `trim` is what is drawn apart from the rest. */
export type Part = Shape & { readonly density?: number; readonly trim?: boolean }

const handle: Part[] = [
  {
    rod: [
      [-0.85, 0, 0.35],
      [0.85, 0, 0.35],
    ],
    radius: 0.085,
  },
  { ball: [0, 0, 0.35], radius: 0.135 },
  {
    rod: [
      [0, 0, -0.75],
      [0, 0, 0.35],
    ],
    radius: 0.07,
    trim: true,
  },
  { ball: [-0.85, 0, 0.35], radius: 0.12, trim: true },
  { ball: [0.85, 0, 0.35], radius: 0.12, trim: true },
  { ball: [0, 0, -0.75], radius: 0.1, trim: true },
]

const book: Part[] = [
  {
    box: [
      [-0.525, -0.13, -0.75],
      [0.525, -0.102, 0.75],
    ],
    density: 1.2,
  },
  {
    box: [
      [-0.525, 0.102, -0.75],
      [0.525, 0.13, 0.75],
    ],
    density: 1.2,
  },
  {
    box: [
      [-0.553, -0.13, -0.75],
      [-0.525, 0.13, 0.75],
    ],
    density: 1.2,
  },
  {
    box: [
      [-0.525, -0.102, -0.725],
      [0.485, 0.102, 0.725],
    ],
    density: 0.75,
    trim: true,
  },
]

const HEAD = { across: 0.36, along: 0.47, middle: 0.42 }
const rim = (t: number): Triple => [
  HEAD.across * Math.sin(t),
  0,
  HEAD.middle + HEAD.along * Math.cos(t),
]
const racket: Part[] = [
  ...Array.from({ length: 72 }, (_, i): Part => ({
    rod: [rim((2 * Math.PI * i) / 72), rim((2 * Math.PI * (i + 1)) / 72)],
    radius: 0.026,
  })),
  ...[-1, 1].map((side): Part => ({
    rod: [rim(side * 2.55), [side * 0.035, 0, -0.32]],
    radius: 0.025,
  })),
  {
    rod: [
      [0, 0, -0.95],
      [0, 0, -0.31],
    ],
    radius: 0.045,
    density: 0.8,
  },
  ...strings(),
]

function strings(): Part[] {
  const string = (from: Triple, to: Triple): Part => ({
    rod: [from, to],
    radius: 0.0035,
    density: 0.3,
    trim: true,
  })
  const half = (part: number) => Math.sqrt(1 - part ** 2)
  const parts = Array.from({ length: 17 }, (_, i) => (i - 8) / 9)
  return parts.flatMap(part => {
    const [x, z] = [part * HEAD.across, half(part) * HEAD.along]
    const [y, w] = [part * HEAD.along, half(part) * HEAD.across]
    return [
      string([x, 0, HEAD.middle - z], [x, 0, HEAD.middle + z]),
      string([-w, 0, HEAD.middle + y], [w, 0, HEAD.middle + y]),
    ]
  })
}

/** The mass of a part, its center, and the integral of xᵢ² about the center, for each i. */
function massOf(part: Part): { mass: number; center: Triple; spread: Triple } {
  const { density = 1 } = part
  if ('ball' in part) {
    const mass = (density * 4 * Math.PI * part.radius ** 3) / 3
    const each = (mass * part.radius ** 2) / 5
    return { mass, center: part.ball, spread: [each, each, each] }
  }
  const [p, q] = 'rod' in part ? part.rod : part.box
  const side = add(q, scale(-1, p))
  const center = scale(0.5, add(p, q))
  if ('box' in part) {
    const mass = density * Math.abs(side[0] * side[1] * side[2])
    return { mass, center, spread: side.map(s => (mass * s * s) / 12) as unknown as Triple }
  }
  const length = norm(side)
  const mass = density * Math.PI * part.radius ** 2 * length
  const spread = side.map(s => {
    const along = (s / length) ** 2
    return mass * ((along * length ** 2) / 12 + ((1 - along) * part.radius ** 2) / 4)
  }) as unknown as Triple
  return { mass, center, spread }
}

/** A body about its center of mass. Each of ours is its own mirror image in two of the three
 * directions, so the axes of the drawing are its principal axes. */
function bodyOf(design: readonly Part[]) {
  const masses = design.map(massOf)
  const mass = masses.reduce((sum, { mass }) => sum + mass, 0)
  const center = scale(
    1 / mass,
    masses.reduce((sum, { mass, center }) => add(sum, scale(mass, center)), [0, 0, 0] as Triple),
  )
  const spread = [0, 1, 2].map(
    i =>
      masses.reduce(
        (sum, part) => sum + part.spread[i]! + part.mass * (part.center[i]! - center[i]!) ** 2,
        0,
      ) / mass,
  )
  const total = spread[0]! + spread[1]! + spread[2]!
  const inertia = spread.map(s => total - s) as unknown as Triple
  const parts = design.map(part => placed(part, center))
  return { parts, inertia, motion: rigidBody(inertia), order: orderOf(inertia) }
}
export type Body = ReturnType<typeof bodyOf>

const placed = (part: Part, center: Triple): Part => {
  const at = (p: Triple) => add(p, scale(-1, center))
  if ('ball' in part) return { ...part, ball: at(part.ball) }
  if ('rod' in part) return { ...part, rod: [at(part.rod[0]), at(part.rod[1])] }
  return { ...part, box: [at(part.box[0]), at(part.box[1])] }
}

type Order = readonly [least: number, middle: number, most: number]
const orderOf = (inertia: Triple) =>
  [0, 1, 2].sort((i, j) => inertia[i]! - inertia[j]!) as unknown as Order

export const bodies = {
  'T-handle': bodyOf(handle),
  Book: bodyOf(book),
  Racket: bodyOf(racket),
} as const
export type BodyName = keyof typeof bodies

/** The picture of the angular momentum has the least moment to the right, the most upward and the
 * middle one into the screen. One axis is reversed if that is what keeps it a rotation. */
export function toPicture({ order: [least, middle, most] }: Body, L: Triple): Triple {
  return [L[least]!, handedness([least, middle, most]) * L[middle]!, L[most]!]
}
export function fromPicture({ order }: Body, [x, y, z]: Triple): Triple {
  const L: [number, number, number] = [0, 0, 0]
  ;[x, handedness(order) * y, z].forEach((value, i) => (L[order[i]!] = value))
  return L
}
const handedness = ([i, j]: Order) => ((j - i + 3) % 3 === 1 ? 1 : -1)

export const spins = ['Least', 'Middle', 'Most'] as const
export type Spin = (typeof spins)[number]
const NUDGE = 0.035

/** Almost along one of the axes, in the picture. */
export function near(spin: Spin): Triple {
  const direction = spins.map(name => (name === spin ? 1 : NUDGE)) as unknown as Triple
  return normalize(direction)
}

const SPEED = 4.2 // radians in a second, at the start

/** Set a body turning, with its angular momentum in this direction, seen from the body. In space
 * it points up, and stays there. */
export function thrown({ motion }: Body, direction: Triple): RigidBodyState {
  const L = scale(SPEED / norm(motion.angularVelocity(direction)), direction)
  const up: Triple = [0, 0, 1]
  const axis = cross(direction, up)
  const sine = norm(axis)
  const R =
    sine > 1e-9
      ? SO3.exp(normalize(axis), Math.atan2(sine, dot(direction, up)))
      : SO3.exp([direction[2] > 0 ? 0 : Math.PI, 0, 0])
  return { R: SO3.mul(SO3.exp([0, 0, 0.6]), R), L }
}

const STEP = 1 / 300
export function turnFor({ motion }: Body, state: RigidBodyState, time: number): RigidBodyState {
  const steps = Math.ceil(time / STEP)
  for (let i = 0; i < steps; i++) state = motion.step(state, time / steps)
  return state
}

/** Twice the energy for |L| = 1, at a place in the picture. */
const energyAt = ({ inertia, order }: Body, L: Triple) =>
  L.reduce((sum, x, i) => sum + x ** 2 / inertia[order[i]!]!, 0)

/** The closed curve of equal energy through a place on the unit sphere of the picture. */
export function orbit(body: Body, through: Triple): (t: number) => Triple {
  const [a, b, c] = body.order.map(i => 1 / body.inertia[i]!) as [number, number, number]
  const h = energyAt(body, through)
  // It goes around the axis of the least moment or of the most. Along the other two axes it is an
  // ellipse, which gives it exactly.
  const aroundLeast = h > b
  const [own, far] = aroundLeast ? [a, c] : [c, a]
  const middle = Math.sqrt(Math.max(0, (own - h) / (own - b)))
  const other = Math.sqrt(Math.max(0, (own - h) / (own - far)))
  const side = Math.sign(aroundLeast ? through[0] : through[2]) || 1
  return t => {
    const y = middle * Math.cos(2 * Math.PI * t)
    const w = other * Math.sin(2 * Math.PI * t)
    const x = side * Math.sqrt(Math.max(0, 1 - y * y - w * w))
    return aroundLeast ? [x, y, w] : [w, y, x]
  }
}

/** Curves of equal energy all over the sphere, evenly spaced in energy, and the two circles that
 * separate the four families. */
export function portrait(body: Body) {
  const [a, b, c] = body.order.map(i => 1 / body.inertia[i]!) as [number, number, number]
  const COUNT = 4
  const levels = Array.from({ length: COUNT }, (_, k) => (k + 1) / (COUNT + 1))
  const seed = (h: number): Triple => [
    Math.sqrt((h - c) / (a - c)),
    0,
    Math.sqrt((a - h) / (a - c)),
  ]
  const curves = levels.flatMap(part => {
    const [x, , z] = seed(b + (a - b) * part)
    const [u, , w] = seed(b + (c - b) * part)
    return [
      orbit(body, [x, 0, z]),
      orbit(body, [-x, 0, z]),
      orbit(body, [u, 0, w]),
      orbit(body, [u, 0, -w]),
    ]
  })
  const [x, , z] = seed(b)
  const separating = [z, -z].map(z => (t: number): Triple => {
    const [cos, sin] = [Math.cos(2 * Math.PI * t), Math.sin(2 * Math.PI * t)]
    return [x * sin, cos, z * sin]
  })
  return { curves, separating }
}
