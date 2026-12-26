// Version 1, little endian. Four-byte magic, version, vertex count, face
// count and field count (all uint32). Each field has a 32-byte ASCII name.
// Then xyz doubles, triangle indices (uint32) and vertex doubles per field.
const magic = 0x464d544b // KTMF
const header = 20,
  width = 32
type Triple = readonly [number, number, number]
interface Geometry {
  x: Float64Array
  faces: Uint32Array
}
interface InputField {
  readonly surface: { mesh(): Geometry }
  coefficients(): Float64Array
}

function checkName(name: string) {
  if (!/^[a-zA-Z][a-zA-Z0-9_-]{0,31}$/.test(name))
    throw new RangeError(
      'Expected a field name of 1–32 ASCII letters, digits, underscores or hyphens starting with a letter',
    )
}

function size(n: number, m: number, k: number) {
  const bytes = header + width * k + 24 * n + 12 * m + 8 * n * k
  if (!n || !m || !k || !Number.isSafeInteger(bytes))
    throw new RangeError('Invalid mesh field counts')
  return bytes
}

function checkMesh({ x, faces }: Geometry) {
  if (
    x.length % 3 ||
    faces.length % 3 ||
    !x.every(Number.isFinite) ||
    !faces.every(i => i < x.length / 3)
  )
    throw new RangeError('Invalid mesh coordinates or indices')
}

/** Save piecewise linear scalar fields on one triangle mesh. */
export function encodeMeshFields(fields: Readonly<Record<string, InputField | MeshField>>) {
  const entries = Object.entries(fields)
  const support = (field: InputField | MeshField) =>
    'surface' in field ? field.surface : field.mesh
  if (!entries.length) throw new RangeError('Expected at least one field')
  const surface = support(entries[0]![1])
  for (const [name, field] of entries) {
    checkName(name)
    if (support(field) !== surface) throw new TypeError('Fields belong to different surfaces')
  }
  const { x, faces } = 'geometry' in surface ? surface.geometry() : surface.mesh()
  checkMesh({ x, faces })
  const n = x.length / 3,
    m = faces.length / 3
  const bytes = new Uint8Array(size(n, m, entries.length))
  const view = new DataView(bytes.buffer)
  let offset = 0
  function uint(i: number) {
    view.setUint32(offset, i, true)
    offset += 4
  }
  function real(v: number) {
    view.setFloat64(offset, v, true)
    offset += 8
  }
  for (const i of [magic, 1, n, m, entries.length]) uint(i)
  for (const [name] of entries) {
    for (let i = 0; i < name.length; i++) bytes[offset + i] = name.charCodeAt(i)
    offset += width
  }
  x.forEach(real)
  faces.forEach(uint)
  for (const [name, field] of entries) {
    const values = field.coefficients()
    if (values.length !== n || !values.every(Number.isFinite))
      throw new RangeError('Invalid field ' + name)
    values.forEach(real)
  }
  return bytes
}

export interface MeshPoint {
  readonly mesh: TriangleMesh
  readonly face: number
  readonly weights: Triple
}
export interface TriangleMesh {
  readonly vertices: number
  readonly triangles: number
  geometry(): Geometry
  field(values: Float64Array): MeshField
  point(face: number, weights: Triple): MeshPoint
  position(p: MeshPoint): Triple
}
export interface MeshField {
  readonly mesh: TriangleMesh
  at(i: number): number
  coefficients(): Float64Array
  evaluate(p: MeshPoint): number
}

/** Decode into private arrays. The input bytes can subsequently be transferred. */
export function readMeshFields(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 0
  function uint() {
    const i = view.getUint32(offset, true)
    offset += 4
    return i
  }
  function real() {
    const v = view.getFloat64(offset, true)
    offset += 8
    return v
  }
  if (bytes.length < header || uint() !== magic || uint() !== 1)
    throw new RangeError('Expected a KTMF version 1 file')
  const n = uint(),
    m = uint(),
    k = uint()
  if (size(n, m, k) !== bytes.length) throw new RangeError('Incorrect mesh file length')
  const names = new Set<string>()
  for (let i = 0; i < k; i++) {
    const name = String.fromCharCode(...bytes.subarray(offset, offset + width)).replace(/\0+$/, '')
    checkName(name)
    if (names.has(name)) throw new RangeError('Duplicate field ' + name)
    names.add(name)
    offset += width
  }
  const x = Float64Array.from({ length: 3 * n }, real)
  const faces = Uint32Array.from({ length: 3 * m }, uint)
  const mesh = ownedMesh(x, faces)
  const fields = new Map<string, MeshField>()
  for (const name of names) fields.set(name, mesh.field(Float64Array.from({ length: n }, real)))
  return Object.freeze({
    mesh,
    names: Object.freeze([...names]),
    field(name: string) {
      const field = fields.get(name)
      if (!field)
        throw new RangeError(
          'Unknown field ' + name + '. Available fields: ' + [...names].join(', '),
        )
      return field
    },
  })
}

/** Retain indexed triangles independently of the input arrays and of any solver. */
export function triangleMesh({ x, faces }: Geometry): TriangleMesh {
  return ownedMesh(x.slice(), faces.slice())
}

function ownedMesh(x: Float64Array, faces: Uint32Array): TriangleMesh {
  checkMesh({ x, faces })
  const n = x.length / 3,
    m = faces.length / 3
  function check({ mesh: owner, face, weights: w }: MeshPoint) {
    if (owner !== mesh) throw new TypeError('Point on another mesh')
    if (
      !Number.isInteger(face) ||
      face < 0 ||
      face >= m ||
      w.length !== 3 ||
      !w.every(v => v >= 0 && v <= 1) ||
      Math.abs(w[0] + w[1] + w[2] - 1) > 1e-12
    )
      throw new RangeError('Invalid face point')
  }
  function interpolate(p: MeshPoint, values: Float64Array, stride = 1, component = 0) {
    return p.weights.reduce(
      (sum, w, j) => sum + w * values[stride * faces[3 * p.face + j]! + component]!,
      0,
    )
  }
  const mesh: TriangleMesh = Object.freeze({
    vertices: n,
    triangles: m,
    geometry: () => ({ x: x.slice(), faces: faces.slice() }),
    point(face: number, weights: Triple) {
      const p = { mesh, face, weights: Object.freeze([...weights] as const) }
      check(p)
      return Object.freeze(p)
    },
    position(p: MeshPoint): Triple {
      check(p)
      return [interpolate(p, x, 3, 0), interpolate(p, x, 3, 1), interpolate(p, x, 3, 2)]
    },
    field(values: Float64Array) {
      if (values.length !== n || !values.every(Number.isFinite))
        throw new RangeError('Invalid field values')
      const a = values.slice()
      return Object.freeze({
        mesh,
        coefficients: () => a.slice(),
        at(i: number) {
          if (!Number.isInteger(i) || i < 0 || i >= n) throw new RangeError('Invalid vertex')
          return a[i]!
        },
        evaluate(p: MeshPoint) {
          check(p)
          return interpolate(p, a)
        },
      })
    },
  })
  return mesh
}
