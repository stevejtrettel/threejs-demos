import * as T from 'three-study/webgpu'

/** One color, or a color for each item. */
export type ItemColor = T.ColorRepresentation | ((k: number) => T.ColorRepresentation)

/** Put the copy of each shape that belongs to one item where it goes, by
 * setting its matrix. The index k is for error messages. */
export type Place<Item> = (item: Item, matrices: readonly T.Matrix4[], k: number) => void

interface Copies<Item> {
  /** What one item is called in an error message. */
  noun: string
  /** Each item is drawn as one copy of every shape. */
  shapes: readonly T.BufferGeometry[]
  place: Place<Item>
  color: ItemColor
  material: T.Material
  ownsMaterial: boolean
}

interface Buffers {
  /** One array for each shape, with 16 numbers for each item. */
  matrices: Float32Array[]
  colors: Float32Array
}

/**
 * The common part of boxes, disks and arrows: a drawing with one copy of a few
 * shapes for each item of a list. However long the list is, this takes one draw
 * call for each shape. Copy k belongs to item k in all of them, so the
 * `instanceId` of a Raycaster's hit is the index of the item.
 */
export function copies<Item>(items: readonly Item[], options: Copies<Item>) {
  const { noun, shapes, place, color, material, ownsMaterial } = options
  const group = new T.Group()
  let meshes: T.InstancedMesh[] = []
  let next = blank(shapes.length, items.length)
  let disposed = false

  const matrices = shapes.map(() => new T.Matrix4())
  const tint = new T.Color()

  function write(item: Item, k: number) {
    place(item, matrices, k)
    matrices.forEach((matrix, i) => {
      const target = next.matrices[i]!
      matrix.toArray(target, 16 * k)
      // The GPU stores 32-bit floats, so look at the numbers it will receive.
      for (let j = 16 * k; j < 16 * k + 16; j++) {
        if (!Number.isFinite(target[j]))
          throw new RangeError(`${noun} ${k} cannot be drawn: ${item}`)
      }
    })
    const paint = typeof color === 'function' ? color(k) : color
    // Three.js turns the number NaN into black, and leaves the tint alone if it
    // cannot read the color.
    tint.setRGB(NaN, NaN, NaN)
    if (!Number.isNaN(paint)) tint.set(paint)
    if (!tint.toArray().every(Number.isFinite))
      throw new RangeError(`${noun} ${k} has no color: received ${paint}`)
    tint.toArray(next.colors, 3 * k)
  }

  /** Draw another list, of any length. If an item cannot be drawn, this throws
   * and the drawing stays as it was. */
  function update(items: readonly Item[]) {
    if (disposed) throw new Error('Cannot update a disposed drawing')
    if (3 * items.length > next.colors.length) next = blank(shapes.length, 2 * items.length)
    items.forEach(write)

    const capacity = next.colors.length / 3
    meshes = shapes.map((shape, i) => {
      const old = meshes[i]
      if (old && old.instanceMatrix.count >= items.length) return old
      const mesh = instances(shape, material, capacity)
      if (old) replace(old, mesh)
      group.add(mesh)
      return mesh
    })
    meshes.forEach((mesh, i) => show(mesh, next.matrices[i]!, next.colors, items.length))
  }

  function replace(old: T.InstancedMesh, mesh: T.InstancedMesh) {
    mesh.castShadow = old.castShadow
    mesh.receiveShadow = old.receiveShadow
    group.remove(old)
    old.dispose()
  }

  function dispose() {
    if (disposed) return
    disposed = true
    group.removeFromParent()
    for (const mesh of meshes) mesh.dispose()
    for (const shape of shapes) shape.dispose()
    if (ownsMaterial) material.dispose()
  }

  update(items)
  return Object.assign(group, { update, dispose })
}

/** Arrays to fill before touching the drawing. */
function blank(shapes: number, items: number): Buffers {
  const capacity = Math.max(1, items)
  return {
    matrices: Array.from({ length: shapes }, () => new Float32Array(16 * capacity)),
    colors: new Float32Array(3 * capacity),
  }
}

function instances(shape: T.BufferGeometry, material: T.Material, capacity: number) {
  const mesh = new T.InstancedMesh(shape, material, capacity)
  mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(3 * capacity), 3)
  return mesh
}

function show(mesh: T.InstancedMesh, matrices: Float32Array, colors: Float32Array, count: number) {
  mesh.count = count
  mesh.instanceMatrix.array.set(matrices.subarray(0, 16 * count))
  mesh.instanceMatrix.needsUpdate = true
  mesh.instanceColor!.array.set(colors.subarray(0, 3 * count))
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
