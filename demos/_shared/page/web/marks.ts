/** Things to draw in space, described by plain data. A view keeps the real Three.js objects and
 * refills them when the description changes, so a mark costs little to redraw.
 *
 * Every mark refuses a coordinate that is NaN or infinite and names the item that has it.
 * In a list, `null` is an item that is deliberately absent. */
import * as T from 'three-study/webgpu'
import type { Surface } from 'kit/math'
import { sheet as kitSheet, tube as kitTube, type SpaceCurve } from 'kit/three'

export type Point3 = readonly [number, number, number]

/** A color, or a material made once and used again. */
export type Paint = string | T.Material

export interface Mark {
  /** Marks of one kind and material can reuse each other's object. */
  readonly kind: string
  readonly material: T.Material
  /** Items to make room for. */
  readonly size: number
  /** Make an object with room for `room` items. */
  make(room: number): T.Object3D
  /** Show this description on an object made by the same kind of mark. */
  fill(object: T.Object3D): void
  release(object: T.Object3D): void
}

export function isMark(item: object): item is Mark {
  return 'kind' in item && 'fill' in item
}

export interface PaintOptions {
  opacity?: number
  roughness?: number
  /** Light both sides, for something that is not closed. */
  bothSides?: boolean
}

/** A soft, slightly polished material. Make it once, outside the drawing. */
export function paint(
  color: string,
  { opacity = 1, roughness = 0.4, bothSides = false }: PaintOptions = {},
) {
  return new T.MeshPhysicalNodeMaterial({
    color,
    roughness,
    clearcoat: 0.3,
    side: bothSides ? T.DoubleSide : T.FrontSide,
    transparent: opacity < 1,
    opacity,
    depthWrite: opacity === 1,
  })
}

const paints = new Map<string, T.Material>()

function materialOf(color: Paint, bothSides = false): T.Material {
  if (typeof color !== 'string') return color
  const name = bothSides ? `${color}, both sides` : color
  let material = paints.get(name)
  if (!material) paints.set(name, (material = paint(color, { bothSides })))
  return material
}

// Checks

function checkPoint(point: Point3, name: () => string): Point3 {
  if (point.length === 3 && point.every(Number.isFinite)) return point
  throw new RangeError(`${name()} is at (${Array.from(point).join(', ')})`)
}

function checkSize(size: number, name: string) {
  if (!(size > 0 && Number.isFinite(size)))
    throw new RangeError(`${name} need a positive radius, not ${size}`)
}

/** An item and its place in the author's list, which a hit reports. */
interface Numbered<Item> {
  readonly item: Item
  readonly number: number
}

/** Drop the absent items and check the others. */
function present<Item>(
  items: readonly (Item | null)[],
  check: (item: Item, i: number) => void,
): Numbered<Item>[] {
  return items.flatMap((item, number) => {
    if (item === null) return []
    check(item, number)
    return [{ item, number }]
  })
}

// Many small things of one shape

const place = new T.Object3D()
const start = new T.Vector3()
const end = new T.Vector3()
const up = new T.Vector3(0, 1, 0)

function crowd<Item>(
  kind: string,
  shape: () => T.BufferGeometry,
  color: Paint,
  items: readonly Numbered<Item>[],
  put: (item: Item) => void,
): Mark {
  return {
    kind,
    material: materialOf(color),
    size: items.length,
    make(room) {
      const mesh = new T.InstancedMesh(shape(), this.material, room)
      shadow(mesh)
      mesh.frustumCulled = false
      return mesh
    },
    fill(object) {
      const mesh = object as T.InstancedMesh
      items.forEach(({ item }, i) => {
        place.quaternion.identity()
        put(item)
        place.updateMatrix()
        mesh.setMatrixAt(i, place.matrix)
      })
      mesh.count = items.length
      mesh.userData.numbers = items.map(({ number }) => number)
      mesh.instanceMatrix.needsUpdate = true
      mesh.boundingSphere = null // picking works it out again
    },
    release(object) {
      const mesh = object as T.InstancedMesh
      mesh.geometry.dispose()
      mesh.dispose()
    },
  }
}

/** Stretch the unit cylinder or cone along y to reach from a to b. */
function putBetween(a: Point3, b: Point3, width: number) {
  start.set(...a)
  end.set(...b)
  place.position.lerpVectors(start, end, 0.5)
  end.sub(start)
  place.scale.set(width, end.length(), width)
  place.quaternion.setFromUnitVectors(up, end.normalize())
}

/** Small balls. For one large ball, or one that turns, use `ball`. */
export function balls(centers: readonly (Point3 | null)[], radius: number, color: Paint): Mark {
  checkSize(radius, 'balls')
  const items = present(centers, (center, i) => checkPoint(center, () => `ball ${i}`))
  return crowd(
    'balls',
    () => new T.SphereGeometry(1, 32, 20),
    color,
    items,
    center => {
      place.position.set(...center)
      place.scale.setScalar(radius)
    },
  )
}

const shaft = () => new T.CylinderGeometry(1, 1, 1, 12)

export type Segment = readonly [Point3, Point3]

/** Straight rods between pairs of points. A rod of no length is not drawn. */
export function rods(segments: readonly (Segment | null)[], radius: number, color: Paint): Mark {
  checkSize(radius, 'rods')
  const items = present(segments, checkEnds('rod'))
  return crowd('rods', shaft, color, items.filter(hasLength), ([a, b]) => putBetween(a, b, radius))
}

/** Arrows from the first point of each pair to the second. */
export function arrows(
  segments: readonly (Segment | null)[],
  radius: number,
  color: Paint,
): Mark[] {
  checkSize(radius, 'arrows')
  const items = present(segments, checkEnds('arrow')).filter(hasLength)
  // The head is ten radii long, or most of a short arrow.
  function neck([a, b]: Segment): Point3 {
    const t = Math.max(0.35, 1 - (10 * radius) / lengthOf([a, b]))
    return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])]
  }
  return [
    crowd('rods', shaft, color, items, segment => putBetween(segment[0], neck(segment), radius)),
    crowd(
      'cones',
      () => new T.ConeGeometry(1, 1, 20),
      color,
      items,
      segment => putBetween(neck(segment), segment[1], 2.6 * radius),
    ),
  ]
}

/** One rod after another through a list of points. null lifts the pen. */
export function cord(points: readonly (Point3 | null)[], radius: number, color: Paint): Mark {
  present(points, (point, i) => checkPoint(point, () => `point ${i} of the cord`))
  return rods(
    points.slice(1).map((b, i) => {
      const a = points[i]!
      return a && b && [a, b]
    }),
    radius,
    color,
  )
}

/** Boxes with their sides along the axes, each given by two opposite corners. */
export function boxes(corners: readonly (Segment | null)[], color: Paint): Mark {
  const items = present(corners, checkEnds('box'))
  return crowd(
    'boxes',
    () => new T.BoxGeometry(1, 1, 1),
    color,
    items,
    ([a, b]) => {
      place.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
      // Three.js cannot invert a matrix with a zero scale.
      place.scale.set(
        Math.abs(b[0] - a[0]) || 1e-9,
        Math.abs(b[1] - a[1]) || 1e-9,
        Math.abs(b[2] - a[2]) || 1e-9,
      )
    },
  )
}

function checkEnds(name: string) {
  return ([a, b]: Segment, i: number) => {
    checkPoint(a, () => `the first end of ${name} ${i}`)
    checkPoint(b, () => `the second end of ${name} ${i}`)
  }
}

const lengthOf = ([a, b]: Segment) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
const hasLength = ({ item }: Numbered<Segment>) => lengthOf(item) > 1e-12

// One larger thing

/** One smooth ball. `turn` is a unit quaternion [w, x, y, z], as in SU2 from kit/math/lie, and
 * turns the pattern of its material. */
export function ball(
  center: Point3,
  radius: number,
  color: Paint,
  { turn = [1, 0, 0, 0] }: { turn?: readonly [number, number, number, number] } = {},
): Mark {
  checkSize(radius, 'ball')
  checkPoint(center, () => 'the ball')
  if (!(Math.abs(Math.hypot(...turn) - 1) < 1e-6))
    throw new RangeError(`the ball's turn (${turn.join(', ')}) is not a unit quaternion`)
  const [w, x, y, z] = turn
  return {
    kind: 'ball',
    material: materialOf(color),
    size: 1,
    make() {
      return solid(new T.SphereGeometry(1, 96, 64), this.material)
    },
    fill(object) {
      object.position.set(...center)
      object.scale.setScalar(radius)
      object.quaternion.set(x, y, z, w)
    },
    release: object => (object as T.Mesh).geometry.dispose(),
  }
}

/** Triangles. `corners` lists x, y, z of each corner, and `faces` three corner numbers for each triangle. */
export function mesh(corners: ArrayLike<number>, faces: ArrayLike<number>, color: Paint): Mark {
  const count = corners.length / 3
  for (let i = 0; i < count; i++) {
    checkPoint(
      [corners[3 * i]!, corners[3 * i + 1]!, corners[3 * i + 2]!],
      () => `corner ${i} of the mesh`,
    )
  }
  for (let i = 0; i < faces.length; i++) {
    if (!(faces[i]! >= 0 && faces[i]! < count))
      throw new RangeError(
        `triangle ${Math.floor(i / 3)} of the mesh uses corner ${faces[i]}, and there are ${count}`,
      )
  }
  return {
    kind: 'mesh',
    material: materialOf(color, true),
    size: Math.max(count, faces.length / 3),
    make(room) {
      const geometry = new T.BufferGeometry()
      geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(3 * room), 3))
      geometry.setAttribute('normal', new T.BufferAttribute(new Float32Array(3 * room), 3))
      geometry.setIndex(new T.BufferAttribute(new Uint32Array(3 * room), 1))
      const object = solid(geometry, this.material)
      object.frustumCulled = false
      return object
    },
    fill(object) {
      const { geometry } = object as T.Mesh
      const position = geometry.getAttribute('position') as T.BufferAttribute
      position.array.set(corners)
      position.needsUpdate = true
      const index = geometry.index!
      index.array.fill(0) // a triangle on one corner is neither drawn nor picked
      index.array.set(faces)
      index.needsUpdate = true
      geometry.setDrawRange(0, faces.length)
      geometry.computeVertexNormals()
      geometry.computeBoundingSphere()
    },
    release: object => (object as T.Mesh).geometry.dispose(),
  }
}

export interface TubeMarkOptions {
  segments?: number
  sides?: number
  closed?: boolean
}

/** A smooth tube around a curve from kit/math, drawn by kit/three and bent in place when it changes. */
export function tube(
  curve: SpaceCurve,
  radius: number,
  color: Paint,
  { segments = 256, sides = 16, closed = false }: TubeMarkOptions = {},
): Mark {
  checkSize(radius, 'tubes')
  type Tube = ReturnType<typeof kitTube>
  return {
    kind: `tube ${radius} ${segments} ${sides} ${closed}`,
    material: materialOf(color),
    size: 1,
    make() {
      const object = kitTube(curve, { radius, segments, sides, closed, material: this.material })
      shadow(object)
      object.userData.curve = curve
      return object
    },
    fill(object) {
      if (object.userData.curve === curve) return
      ;(object as Tube).update(curve)
      object.userData.curve = curve
    },
    release: object => (object as Tube).dispose(),
  }
}

export interface SheetMarkOptions {
  /** Points along u and v, ends included. */
  samples?: readonly [number, number]
  /** Allow places where the surface has no value. Otherwise one of them is an error. */
  holes?: boolean
}

/** A surface from kit/math, drawn by kit/three and moved in place when it changes. */
export function sheet(
  surface: Surface,
  color: Paint,
  { samples = [97, 97], holes = false }: SheetMarkOptions = {},
): Mark {
  type Sheet = ReturnType<typeof kitSheet>
  return {
    kind: `sheet ${samples}`,
    material: materialOf(color, true),
    size: 1,
    make() {
      const object = kitSheet(surface, { samples, material: this.material })
      shadow(object)
      object.userData.surface = surface
      return object
    },
    fill(object) {
      const drawn = object as Sheet
      if (drawn.userData.surface !== surface) {
        drawn.update(surface)
        drawn.userData.surface = surface
      }
      const [missing] = drawn.issues.keys()
      if (missing === undefined || holes) return
      const { plan } = drawn
      const [u, v] = plan.coordinate(
        missing % plan.samples[0],
        Math.floor(missing / plan.samples[0]),
      )
      throw new RangeError(`the surface has no value at (${short(u)}, ${short(v)})`)
    },
    release: object => (object as Sheet).dispose(),
  }
}

function solid(geometry: T.BufferGeometry, material: T.Material) {
  const object = new T.Mesh(geometry, material)
  shadow(object)
  return object
}

/** Everything casts a shadow but glass, whose shadow would be as dark as any other. */
function shadow(object: T.Mesh) {
  object.castShadow = !(object.material as T.Material).transparent
  object.receiveShadow = true
}

const short = (x: number) => String(+x.toPrecision(4))

/** The same mark, shifted. */
export function moved(mark: Mark, by: Point3): Mark {
  checkPoint(by, () => 'the shift')
  return {
    ...mark,
    kind: `moved ${mark.kind}`,
    make: room => mark.make(room),
    fill(object) {
      object.position.set(0, 0, 0) // some marks set this themselves, and others leave it alone
      mark.fill(object)
      object.position.add(new T.Vector3(...by))
    },
  }
}
