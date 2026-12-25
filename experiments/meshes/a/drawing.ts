import * as T from 'three-study/webgpu'
import { cameraProjectionMatrix, modelViewMatrix, positionLocal, vec4 } from 'three-study/tsl'
import type { MeshField, TriangleMesh } from 'kit/mesh-fields'
import { centered, checkNames, facePoint, float32, vertexNormals } from '../common/buffers.ts'

type Fields = Readonly<Record<string, MeshField>>

export interface MeshDrawingOptions {
  /** Belongs to the author. Read a field in TSL with attribute(name, 'float'). */
  material: T.Material
  fields?: Fields
  /** Draw every edge in this color. */
  edges?: T.ColorRepresentation
}

/** A surface with smooth normals and named fields. Triangles share their
 * vertices, as they do in the mesh. */
export function meshDrawing(mesh: TriangleMesh, { material, fields = {}, edges }: MeshDrawingOptions) {
  const drawing = new T.Mesh(new T.BufferGeometry(), material)
  const lines = edges === undefined ? undefined : new T.LineSegments(new T.BufferGeometry(), edgeMaterial(edges))
  if (lines) drawing.add(lines)
  let current: TriangleMesh | undefined

  /** Draw another mesh, or new values on the same one. */
  function show(next: TriangleMesh, fields: Fields = {}) {
    checkNames(Object.keys(fields))
    for (const u of Object.values(fields)) {
      if (u.mesh !== next) throw new TypeError('Field on another mesh')
    }
    if (next !== current) replace(next)
    for (const [name, u] of Object.entries(fields)) {
      const values = float32(u.coefficients())
      const attribute = drawing.geometry.getAttribute(name) as T.BufferAttribute | undefined
      if (attribute) {
        attribute.array.set(values)
        attribute.needsUpdate = true
      } else {
        drawing.geometry.setAttribute(name, new T.BufferAttribute(values, 1))
      }
    }
  }

  function replace(next: TriangleMesh) {
    const { x, faces } = next.geometry()
    const { center, positions } = centered(x)
    release()
    const position = new T.BufferAttribute(positions, 3)
    const geometry = drawing.geometry = new T.BufferGeometry()
    geometry.setAttribute('position', position)
    geometry.setAttribute('normal', new T.BufferAttribute(vertexNormals(positions, faces), 3))
    geometry.setIndex(new T.BufferAttribute(faces, 1))
    geometry.computeBoundingSphere()
    drawing.position.copy(center)
    if (lines) {
      lines.geometry = new T.BufferGeometry()
      lines.geometry.setAttribute('position', position)
      lines.geometry.setIndex(new T.BufferAttribute(edgeList(faces), 1))
    }
    current = next
  }

  /** The point of the mesh under a raycaster hit. */
  function readHit(hit: T.Intersection) {
    const { face, weights } = facePoint(drawing, hit)
    return current!.point(face, weights)
  }

  function release() {
    drawing.geometry.dispose()
    lines?.geometry.dispose()
  }
  function dispose() {
    release()
    lines?.material.dispose()
  }

  show(mesh, fields)
  return Object.assign(drawing, { show, readHit, lines, dispose })
}

/** Each edge once, as a pair of vertices. */
function edgeList(faces: Uint32Array) {
  const n = faces.reduce((max, i) => Math.max(max, i), 0) + 1
  const seen = new Set<number>()
  for (let k = 0; k < faces.length; k++) {
    const a = faces[k]!
    const b = faces[k % 3 === 2 ? k - 2 : k + 1]!
    seen.add(Math.min(a, b) * n + Math.max(a, b))
  }
  const pairs = new Uint32Array(2 * seen.size)
  let i = 0
  for (const key of seen) {
    pairs[i++] = Math.floor(key / n)
    pairs[i++] = key % n
  }
  return pairs
}

/** Bring the lines slightly forward so the surface does not hide them. */
function edgeMaterial(color: T.ColorRepresentation) {
  const material = new T.LineBasicNodeMaterial({ color })
  const p = cameraProjectionMatrix.mul(modelViewMatrix).mul(vec4(positionLocal, 1))
  material.vertexNode = vec4(p.xy, p.z.sub(p.w.mul(0.0002)), p.w)
  return material
}
