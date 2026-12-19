import * as T from 'three-study/webgpu'
import { fract, fwidth, max, mix, smoothstep, uv, vec2 } from 'three-study/tsl'
import { grid, sampleInto, openSurfaceSnapshot, type GridPlan, type Pair, type Problem,
  type Surface, type SurfaceSnapshot } from 'kit/math'
import { drawing } from './mesh.ts'

export interface SheetOptions {
  samples?: Pair
  material?: T.Material
  grid?: Pair
}

// Coordinates are measured in grid cells. Keep line width in screen pixels
// and fade under-resolved cells before they collapse into a moiré pattern.
export function gridInk(cells: T.Node<'vec2'>, width = 1) {
  const footprint = max(fwidth(cells), 0.00001)
  const pixels = fract(cells.add(0.5)).sub(0.5).abs().div(footprint)
  const ink = smoothstep(width / 2 - 0.5, width / 2 + 0.5, pixels).oneMinus()
    .mul(smoothstep(0.25, 0.55, footprint).oneMinus())
  return max(ink.x, ink.y)
}

function finish(counts?: Pair) {
  const material = new T.MeshPhysicalNodeMaterial({
    color: 0x35a5a9, roughness: 0.36, clearcoat: 0.2, side: T.DoubleSide,
  })
  if (counts) {
    const lines = gridInk(uv().mul(vec2(...counts)))
    material.colorNode = mix(new T.Color(0x35a5a9), new T.Color(0x072e42), lines.mul(0.65))
  }
  return material
}

type Appearance = Omit<SheetOptions, 'samples'>

function checkAppearance(options: Appearance) {
  if (options.material && options.grid) throw new TypeError('Use gridInk in a custom material')
  if (options.grid?.some(n => !Number.isFinite(n) || n <= 0)) throw new RangeError('Invalid grid spacing')
}

export function sheet(X: Surface, options: SheetOptions = {}) {
  checkAppearance(options)
  const plan = grid(X.domain, { samples: options.samples ?? [129, 129] })
  const n = plan.samples[0]*plan.samples[1]
  const { values, valid, issues } = sampleInto(X, plan, new Float32Array(3*n), new Uint8Array(n))
  return draw(plan, values, valid, issues, options)
}

/** Draw an immutable observation. A hit belongs to this mesh and revision.
 * The drawn point is in world space. Reconstruction uses source coordinates. */
export function sheetFromSnapshot(data: SurfaceSnapshot, options: Appearance = {}) {
  checkAppearance(options)
  const { source, revision, plan, values, valid, issues, bilinear } = openSurfaceSnapshot(data)
  const positions = new Float32Array(values)
  if (!positions.every(Number.isFinite)) throw new RangeError('Surface exceeds Float32 display range')
  const mesh = draw(plan, positions, valid, issues, options)
  const [nu] = plan.samples
  function readHit(hit: T.Intersection) {
    const { face, faceIndex, barycoord } = hit
    if (hit.object !== mesh || !face || faceIndex == null || !barycoord)
      throw new TypeError('Expected a hit on this sheet')
    // Recover chart coordinates from the actual vertices and barycentric
    // weights. Texture UVs have been rounded to Float32 for display.
    const i = Math.min(face.a % nu, face.b % nu, face.c % nu)
    const j = Math.floor(Math.min(face.a, face.b, face.c) / nu)
    const vertices = [face.a, face.b, face.c] as const
    const weights = barycoord.toArray()
    const s = T.MathUtils.clamp(vertices.reduce((a,k,l) => a + weights[l]!*(k%nu-i), 0), 0, 1)
    const t = T.MathUtils.clamp(vertices.reduce((a,k,l) => a + weights[l]!*(Math.floor(k/nu)-j), 0), 0, 1)
    const [u0,v0] = plan.coordinate(i,j), [u1,v1] = plan.coordinate(i+1,j+1)
    return {
      source, revision, faceIndex, vertices, weights, cell: [i,j] as const,
      coordinates: [(1-s)*u0+s*u1, (1-t)*v0+t*v1] as const,
      worldPoint: hit.point.toArray(),
      reconstructed: bilinear?.(i,j,s,t),
    }
  }
  return Object.assign(mesh, { readHit })
}

function draw(plan: GridPlan, values: Float32Array, valid: Uint8Array,
  issues: ReadonlyMap<number, Problem>, options: Appearance) {
  const [nu, nv] = plan.samples
  const n = nu * nv
  const tex = new Float32Array(2*n)
  const indices: number[] = []
  plan.forEach((_u, _v, k) => {
    const i = k % nu, j = Math.floor(k / nu)
    tex[2*k] = i / (nu - 1)
    tex[2*k + 1] = j / (nv - 1)
    if (i === nu - 1 || j === nv - 1) return
    const b = k + 1, c = k + nu, d = c + 1
    if (valid[k] && valid[b] && valid[c] && valid[d]) indices.push(k,b,c, c,b,d)
  })
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(values, 3))
  geometry.setAttribute('uv', new T.BufferAttribute(tex, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  const material = options.material ?? finish(options.grid)
  return Object.assign(drawing(geometry, material, !options.material), { plan, issues })
}
