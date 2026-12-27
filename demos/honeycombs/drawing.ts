// Draws copies of a surface in hyperbolic space. Points stay lists of four numbers on
// their way to the graphics card. There one motion places each copy, another is the view,
// and the last step is the picture: a ball or the upper half-space.
import * as T from 'three-study/webgpu'
import {
  acosh,
  attribute,
  color,
  dot,
  max,
  mix,
  normalize,
  select,
  smoothstep,
  transformNormalToView,
  uniform,
  varying,
  vec3,
  vec4,
} from 'three-study/tsl'
import { paint } from 'kit/page'
import type { Motion } from 'kit/math/spaces'
import type { Copies } from './model'

export const pictures = ['Poincaré ball', 'Klein ball', 'Upper half-space'] as const
export type PictureName = (typeof pictures)[number]

type Node4 = ReturnType<typeof attribute<'vec4'>>

const view = [0, 1, 2, 3].map(() => uniform(new T.Vector4()))
const which = uniform(0)
const reach = uniform(1)

/** The half-space is drawn smaller, and only the copies with their middle inside a
 * hemisphere of this radius. */
export const HALF_SPACE = { radius: 2.7, size: 0.44, floor: -0.55 }

/** Set the view, the picture, and how far away the middle of a copy may be. */
export function look(motion: Motion<3>, picture: PictureName, distance: number) {
  motion.forEach((row, i) => view[i]!.value.set(...row))
  which.value = pictures.indexOf(picture)
  reach.value = distance
}

const list = (name: string) => attribute<'vec4'>(name, 'vec4')

type Row = Node4 | (typeof view)[number]

/** The product of a matrix, given by its rows, with a list of four numbers. */
const times = ([a, b, c, d]: readonly Row[], p: Node4) =>
  vec4(dot(a!, p), dot(b!, p), dot(c!, p), dot(d!, p)) as unknown as Node4

const seen = (p: Node4) => times(view, p)

/** The image of a list under the motion of its copy, and then under the view. */
const placed = (p: Node4) =>
  seen(
    times(
      [0, 1, 2, 3].map(i => list(`row${i}`)),
      p,
    ),
  )

/** Where a point is drawn in each picture. */
function placeOf(p: Node4) {
  const ball = p.yzw.div(p.x.add(1))
  const klein = p.yzw.div(p.x)
  const half = vec3(p.yz, 1).div(max(p.x.sub(p.w), 1e-6))
  return { ball, klein, half }
}
const choose = <N>(ball: N, klein: N, half: N) =>
  select(which.equal(0), ball as never, select(which.equal(1), klein as never, half as never)) as N

/** A material for copies, whose color fades with the true distance from the viewer. */
export function material(close: string, far: string, options = {}) {
  const p = placed(list('point'))
  const v = placed(list('across'))
  const { ball, klein, half } = placeOf(p)
  const place = varying(choose(ball, klein, half))
  // How the picture moves a vector at p. In Klein's ball planes stay flat, and the
  // perpendicular to a plane is the vector as it is.
  const across = choose(
    v.yzw.sub(ball.mul(v.x)),
    v.yzw,
    vec3(v.yz, 0).sub(half.mul(v.x.sub(v.w))) as unknown as typeof ball,
  )
  const distance = varying(acosh(max(p.x, 1)))

  const made = paint(close, { roughness: 0.6, ...options })
  made.clearcoat = 0 // the reflection of a lamp in a thin tube is only a white speck
  const small = half.mul(HALF_SPACE.size).add(vec3(0, 0, HALF_SPACE.floor))
  made.positionNode = choose(ball, klein, small as unknown as typeof ball)
  made.normalNode = varying(transformNormalToView(normalize(across)))
  made.colorNode = mix(
    mix(color(close), color(far), smoothstep(0.5, 3.2, distance)),
    color('#f1eee6'),
    smoothstep(2.4, 5.2, distance).mul(0.75),
  )

  // Whole copies are left out, and the longest ones are cut a little farther out.
  const middle = seen(list('middle'))
  const inside = (place: typeof half, radius: number) => dot(place, place).lessThan(radius ** 2)
  const near = acosh(max(middle.x, 1)).lessThan(reach)
  const shown = near.and(which.lessThan(2).or(inside(placeOf(middle).half, HALF_SPACE.radius)))
  made.maskNode = varying(shown.select(1, 0))
    .greaterThan(0.5)
    .and(which.lessThan(2).or(inside(place as unknown as typeof half, 1.4 * HALF_SPACE.radius)))
  return made
}

/** The copies as one mesh. The page calls its `dispose` when it is no longer drawn. */
export function copiesMesh({ skin, motions, middle }: Copies, material: T.Material) {
  const geometry = new T.InstancedBufferGeometry()
  const numbers = (points: readonly (readonly number[])[]) => new Float32Array(points.flat())
  geometry.setAttribute(
    'position',
    new T.BufferAttribute(new Float32Array(3 * skin.points.length), 3),
  )
  geometry.setAttribute('point', new T.BufferAttribute(numbers(skin.points), 4))
  geometry.setAttribute('across', new T.BufferAttribute(numbers(skin.normals), 4))
  for (const i of [0, 1, 2, 3]) {
    const rows = numbers(motions.map(motion => motion[i]!))
    geometry.setAttribute(`row${i}`, new T.InstancedBufferAttribute(rows, 4))
  }
  const middles = numbers(
    motions.map(motion => motion.map(row => row.reduce((sum, x, i) => sum + x * middle[i]!, 0))),
  )
  geometry.setAttribute('middle', new T.InstancedBufferAttribute(middles, 4))
  geometry.setIndex(skin.triangles)
  geometry.instanceCount = motions.length
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false // Three.js does not know where the shader puts it
  mesh.castShadow = mesh.receiveShadow = true
  return Object.assign(mesh, { dispose: () => geometry.dispose() })
}
