/** What to draw in space, described by plain data. Each function here takes the same arguments as
 * the drawing of the same name in kit/three. A drawing is a Three.js object that you update and
 * dispose of. A mark only says what is wanted, and the page keeps the object: when the values
 * change, it updates the one it has, or makes another if that is not possible. */
import * as T from 'three-study/webgpu'
import type { Triple } from 'kit/math'
import { matrix4, SO3 } from 'kit/math/lie'
import * as drawings from 'kit/three'
import { inRole, type Role, type RoleOptions } from '../look/roles.ts'

/** A drawing from kit/three, or one of your own with the same two methods. */
export interface Drawing<Data, Changes> extends T.Object3D {
  update(data: Data, changes?: Changes): void
  dispose(): void
  /** Places where what is drawn has no value. */
  readonly issues?: ReadonlyMap<number, unknown>
}

type Options = Readonly<Record<string, unknown>>

export interface Mark {
  readonly make: (data: any, options: any) => Drawing<any, any>
  readonly data: unknown
  readonly options: Options
  /** Options that `update` can change on a drawing that exists. */
  readonly live: readonly string[]
  /** Where it goes: turned first, then shifted. */
  readonly turn: SO3
  readonly shift: Triple
}

export function isMark(item: object): item is Mark {
  return 'make' in item && 'live' in item
}

/** Make marks for a kind of drawing. For a drawing of your own, name the options that its `update`
 * takes as a second argument. When another option changes, the page makes a new drawing. */
export function mark<Data, O extends object, Changes>(
  make: (data: Data, options?: O) => Drawing<Data, Changes>,
  live: readonly (keyof O & string)[] = ['color' as keyof O & string],
) {
  return (data: Data, options?: O): Mark => ({
    make,
    data,
    options: { ...options },
    live,
    turn: SO3.identity,
    shift: [0, 0, 0],
  })
}

/** Let a mark be given a role instead of a color or a material. */
function withRole<Data, O extends { color?: unknown; material?: T.Material }>(
  draw: (data: Data, options?: O) => Mark,
  usual: Role,
) {
  return (data: Data, given: O & RoleOptions = {} as O): Mark => {
    const { role, veil, ...rest } = given
    const options = rest as unknown as O
    const own = options.color !== undefined || options.material !== undefined
    if (own && (role || veil))
      throw new TypeError('Give a role or a color of your own, but not both')
    return draw(data, own ? options : { ...options, ...inRole(role ?? usual, veil) })
  }
}

/** A smooth tube around a curve, with gaps where it has no value. */
export const tube = withRole(mark(drawings.tube), 'curve')
/** A surface, with holes where it has no value. */
export const sheet = withRole(mark(drawings.sheet), 'surface')
/** Straight rods through the points of each path, with balls at the points. */
export const rods = withRole(mark(drawings.rods), 'curve')
/** Arrows, each a point and the vector to draw there. */
export const arrows = withRole(mark(drawings.arrows), 'accent')
/** Many small balls. */
export const balls = withRole(mark(drawings.balls), 'point')
/** One large, smooth ball, which may turn. */
export const ball = withRole(mark(drawings.ball, ['color', 'radius', 'turn']), 'point')
/** Boxes, each two opposite corners. */
export const boxes = withRole(mark(drawings.boxes), 'surface')
/** Solid disks, each the centers of its faces and its radius. */
export const disks = withRole(mark(drawings.disks), 'surface')
/** A triangle mesh from kit/mesh-fields, with values on it for a material to read. */
export const mesh = withRole(
  mark(drawings.meshDrawing, ['color', 'vertex', 'corner', 'triangle']),
  'surface',
)

/** The same mark, shifted. */
export function moved(mark: Mark, [x, y, z]: Triple): Mark {
  const [a, b, c] = mark.shift
  return { ...mark, shift: [a + x, b + y, c + z] }
}

/** The same mark, turned about the origin. */
export function turned(mark: Mark, R: SO3): Mark {
  return { ...mark, turn: SO3.mul(R, mark.turn), shift: SO3.act(R, mark.shift) }
}

/** A mark that is drawn. */
export interface Shown {
  /** What the drawing shows now. */
  mark: Mark
  /** Holds the drawing, so that moving it leaves the drawing's own position alone. */
  readonly holder: T.Group
  readonly drawing: Drawing<any, any>
}

/** Draw a mark, using the drawing of an earlier one if it fits. */
export function realize(mark: Mark, old: Shown | undefined): Shown {
  if (old && fits(old.mark, mark)) {
    const changes = changesBetween(old.mark, mark)
    if (old.mark.data !== mark.data || changes) old.drawing.update(mark.data, changes ?? {})
    // Remember this even if a later mark of the picture fails, and the page goes back.
    old.mark = mark
    place(old.holder, mark)
    return old
  }
  const drawing = mark.make(mark.data, mark.options)
  drawing.traverse(castShadow)
  const holder = new T.Group().add(drawing)
  holder.matrixAutoUpdate = false
  place(holder, mark)
  return { mark, holder, drawing }
}

function place(holder: T.Group, { turn, shift }: Mark) {
  if (!shift.every(Number.isFinite)) throw new RangeError(`cannot shift by (${shift.join(', ')})`)
  if (!turn.flat().every(Number.isFinite)) throw new RangeError('cannot turn by NaN')
  holder.matrix.fromArray(matrix4(turn, shift))
  holder.matrixWorldNeedsUpdate = true
}

/** Whether `update` can turn a drawing of one mark into the other. */
function fits(old: Mark, next: Mark) {
  if (old.make !== next.make) return false
  const names = new Set([...Object.keys(old.options), ...Object.keys(next.options)])
  return [...names].every(name =>
    // An option given for the first time, or no longer, changes back to a default.
    next.live.includes(name)
      ? name in old.options === name in next.options
      : equal(old.options[name], next.options[name]),
  )
}

/** The live options that differ, or undefined if none does. A function may give different answers
 * each time, so it counts as different. */
function changesBetween(old: Mark, next: Mark): Options | undefined {
  const changed = next.live.filter(name => {
    const value = next.options[name]
    return typeof value === 'function' || !equal(value, old.options[name])
  })
  if (!changed.length) return undefined
  return Object.fromEntries(changed.map(name => [name, next.options[name]]))
}

/** The same, or lists of the same numbers. */
function equal(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
  return a.every((x, i) => Object.is(x, b[i]))
}

/** Everything casts a shadow but glass, whose shadow would be as dark as any other. */
function castShadow(object: T.Object3D) {
  if (!(object instanceof T.Mesh)) return
  object.castShadow = !(object.material as T.Material).transparent
  object.receiveShadow = true
}
