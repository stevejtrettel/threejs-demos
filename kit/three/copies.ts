import * as T from 'three-study/webgpu'
import { paint } from './paint.ts'

/** One color, or a color for each index in the list. */
export type ItemColor = T.ColorRepresentation | ((k: number) => T.ColorRepresentation)

/** Options that every drawing of a list has. */
export interface ListOptions {
  color?: ItemColor
  /** Multiplies the color, if both are given. Yours to dispose of if you supply it. */
  material?: T.Material
}

/** Put the copy of each shape that belongs to one item where it goes, by
 * setting its matrix. The index k is for error messages. */
export type Place<Item> = (item: Item, matrices: readonly T.Matrix4[], k: number) => void

interface Copies<Item> extends ListOptions {
  /** The color if neither a color nor a material is given. */
  standard: T.ColorRepresentation
  /** Makes the material, if none is given. By default `paint()`. */
  finish?: () => T.Material
  /** What one item is called in an error message. */
  noun: string
  shapes: readonly T.BufferGeometry[]
  place: Place<Item>
  /** Whether an item has a copy of the shape with this number. By default it has
   * one of each. */
  has?: (item: Item, shape: number) => boolean
  /** The number that a hit on an item reports. By default its index. */
  number?: (item: Item, k: number) => number
}

/** What is to be drawn of one shape. */
interface Layer {
  /** The number of items it has room for. */
  room: number
  /** 16 numbers for each copy. */
  matrices: Float32Array
  colors: Float32Array
  /** The index in the list of the item that each copy belongs to, increasing. */
  items: number[]
}

/**
 * The common part of every drawing of a list: copies of a few shapes for each
 * item. However long the list is, this takes one draw call for each shape. An
 * item that is null is left out, and the others keep their numbers.
 */
export function copies<Item>(list: readonly (Item | null)[], options: Copies<Item>) {
  const { noun, shapes, place, has = () => true, number = (_, k) => k } = options
  const material = options.material ?? (options.finish ?? paint)()
  const group = new T.Group()
  let color = options.color ?? (options.material ? 'white' : options.standard)
  let drawn: readonly (Item | null)[] = []
  let meshes: T.InstancedMesh[] = []
  let layers = shapes.map(() => blank(list.length))
  let disposed = false

  const matrices = shapes.map(() => new T.Matrix4())
  const tint = new T.Color()

  function placeItem(item: Item, k: number) {
    place(item, matrices, k)
    // The GPU stores 32-bit floats, so look at the numbers it will receive.
    if (!matrices.every(({ elements }) => elements.every(x => Number.isFinite(Math.fround(x)))))
      throw new RangeError(`${noun} ${k} cannot be drawn: ${item}`)
  }

  function tintOf(k: number) {
    const wanted = typeof color === 'function' ? color(k) : color
    // Three.js turns the number NaN into black, and leaves the tint alone if it
    // cannot read the color.
    tint.setRGB(NaN, NaN, NaN)
    if (!Number.isNaN(wanted)) tint.set(wanted)
    if (!tint.toArray().every(Number.isFinite))
      throw new RangeError(`${noun} ${k} has no color: received ${wanted}`)
    return tint
  }

  /** Work everything out before touching the drawing. */
  function prepare(items: readonly (Item | null)[]) {
    if (items.length > layers[0]!.room) layers = shapes.map(() => blank(2 * items.length))
    for (const layer of layers) layer.items.length = 0
    items.forEach((item, k) => {
      if (item === null) return
      placeItem(item, k)
      tintOf(k)
      layers.forEach((layer, shape) => {
        if (!has(item, shape)) return
        const copy = layer.items.push(k) - 1
        matrices[shape]!.toArray(layer.matrices, 16 * copy)
        tint.toArray(layer.colors, 3 * copy)
      })
    })
  }

  /** Draw another list, of any length. If an item cannot be drawn, this throws
   * and the drawing stays as it was. */
  function update(items: readonly (Item | null)[], changes: { color?: ItemColor } = {}) {
    if (disposed) throw new Error('Cannot update a disposed drawing')
    const before = color
    color = changes.color ?? color
    try {
      prepare(items)
    } catch (error) {
      color = before
      throw error
    }
    drawn = items
    meshes = layers.map((layer, i) => {
      const old = meshes[i]
      if (old && old.instanceMatrix.count >= layer.items.length) return old
      const mesh = instances(shapes[i]!, material, layer.room)
      if (old) succeed(old, mesh)
      group.add(mesh)
      return mesh
    })
    meshes.forEach((mesh, i) => {
      fill(mesh, layers[i]!)
      mesh.userData.numbers = layers[i]!.items.map(k => number(items[k]!, k))
    })
  }

  function succeed(old: T.InstancedMesh, mesh: T.InstancedMesh) {
    mesh.castShadow = old.castShadow
    mesh.receiveShadow = old.receiveShadow
    group.remove(old)
    old.dispose()
  }

  /** Place the items from `first` up to `last` again, if where they go depends on
   * something besides the list. */
  function replace(first: number, last: number) {
    for (const mesh of meshes) {
      const items = mesh.userData.items as number[]
      const shape = meshes.indexOf(mesh)
      for (let copy = below(items, first); copy < below(items, last); copy++) {
        place(drawn[items[copy]!]!, matrices, items[copy]!)
        mesh.setMatrixAt(copy, matrices[shape]!)
      }
      mesh.instanceMatrix.needsUpdate = true
    }
  }

  /** Draw only the first items of the list. */
  function limit(count: number) {
    for (const mesh of meshes) mesh.count = below(mesh.userData.items, count)
  }

  function dispose() {
    if (disposed) return
    disposed = true
    group.removeFromParent()
    for (const mesh of meshes) mesh.dispose()
    for (const shape of shapes) shape.dispose()
    if (!options.material) material.dispose()
  }

  update(list)
  return Object.assign(group, { update, replace, limit, dispose })
}

/** The index in its list of what a Raycaster hit: a ball, a box, a path of rods.
 * null if the hit is not on a drawing of a list. */
export function itemAt(hit: T.Intersection): number | null {
  const numbers = hit.object.userData.numbers as readonly number[] | undefined
  return hit.instanceId === undefined ? null : (numbers?.[hit.instanceId] ?? null)
}

/** How many entries of an increasing list are less than a number. */
function below(items: readonly number[], bound: number) {
  let lo = 0
  let hi = items.length
  while (lo < hi) {
    const middle = (lo + hi) >> 1
    if (items[middle]! < bound) lo = middle + 1
    else hi = middle
  }
  return lo
}

function blank(items: number): Layer {
  const room = Math.max(1, items)
  return {
    room,
    matrices: new Float32Array(16 * room),
    colors: new Float32Array(3 * room),
    items: [],
  }
}

function instances(shape: T.BufferGeometry, material: T.Material, room: number) {
  const mesh = new T.InstancedMesh(shape, material, room)
  mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(3 * room), 3)
  return mesh
}

function fill(mesh: T.InstancedMesh, { matrices, colors, items }: Layer) {
  mesh.count = items.length
  mesh.userData.items = items.slice()
  mesh.instanceMatrix.array.set(matrices.subarray(0, 16 * items.length))
  mesh.instanceMatrix.needsUpdate = true
  mesh.instanceColor!.array.set(colors.subarray(0, 3 * items.length))
  mesh.instanceColor!.needsUpdate = true
  mesh.computeBoundingSphere()
  mesh.boundingBox = null // Three.js computes it when asked
}

const up = new T.Vector3(0, 1, 0)
const down = new T.Vector3(0, -1, 0)
const halfTurn = new T.Quaternion(1, 0, 0, 0)

/** A rotation that takes the y axis to a unit vector. Three.js treats every
 * direction within 10⁻⁴ of straight down as straight down, so go there by a
 * half turn first. */
export function turnTo(direction: T.Vector3, turn: T.Quaternion) {
  if (direction.y >= 0) return turn.setFromUnitVectors(up, direction)
  return turn.setFromUnitVectors(down, direction).multiply(halfTurn)
}

/** A side of length zero has no normals, so make it merely very short. */
export function thickness(length: number) {
  return Math.max(length, 1e-9)
}
