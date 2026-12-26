import * as T from 'three-study/webgpu'
import { fract, fwidth, max, mix, smoothstep, uv, vec2 } from 'three-study/tsl'
import {
  grid,
  sampleInto,
  openSurfaceSnapshot,
  type GridPlan,
  type Pair,
  type Problem,
  type Surface,
  type SurfaceSnapshot,
} from 'kit/math'
import type { FormulaSurface } from 'kit/math/functions'
import { sampleFormula } from './formula-grid.ts'
import { drawing } from './mesh.ts'
import { continueNormals, hasNormal, sampleNormals, type SmoothSurface } from './sheet-normals.ts'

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
  const ink = smoothstep(width / 2 - 0.5, width / 2 + 0.5, pixels)
    .oneMinus()
    .mul(smoothstep(0.25, 0.55, footprint).oneMinus())
  return max(ink.x, ink.y)
}

function finish(counts?: Pair) {
  const material = new T.MeshPhysicalNodeMaterial({
    color: 0x35a5a9,
    roughness: 0.36,
    clearcoat: 0.2,
    side: T.DoubleSide,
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
  if (options.grid?.some(n => !Number.isFinite(n) || n <= 0))
    throw new RangeError('Invalid grid spacing')
}

/** Draw a surface. Normals are exact if X has partials, and come from the
 * triangles if not. */
export function sheet(X: Surface | SmoothSurface, options: SheetOptions = {}) {
  checkAppearance(options)
  const plan = grid(X.domain, { samples: options.samples ?? [129, 129] })
  const { values, valid, normals } = blankSamples(plan.samples[0] * plan.samples[1])
  const issues = resample(X, plan, { values, valid, normals })
  return movable(draw(plan, values, valid, issues, options, normals), valid)
}

/** Let a sheet change shape. drawn marks the samples present in its triangles. */
function movable(mesh: ReturnType<typeof draw>, drawn: Uint8Array) {
  const { geometry } = mesh
  const position = geometry.getAttribute('position') as T.BufferAttribute
  let next: ReturnType<typeof blankSamples> | undefined
  let disposed = false
  mesh.addEventListener('dispose', () => {
    disposed = true
  })

  /** Redraw the sheet as X, keeping its buffers, material and sample counts.
   * If X throws, the drawing stays as it was. */
  function update(X: Surface | SmoothSurface) {
    if (disposed) throw new Error('Cannot update a disposed sheet')
    const plan =
      X.domain === mesh.plan.domain ? mesh.plan : grid(X.domain, { samples: mesh.plan.samples })
    // A surface that throws halfway through must not leave half a drawing, so
    // sample it here first. A sheet that never moves needs no second copy.
    next ??= blankSamples(drawn.length)
    const issues = resample(X, plan, next)

    position.copyArray(next.values).needsUpdate = true
    if (next.valid.some((present, k) => present !== drawn[k])) {
      drawn.set(next.valid)
      retriangulate(geometry, plan.samples, drawn)
    }
    shade(geometry, drawn, next.normals)
    geometry.computeBoundingSphere()
    // Raycasting consults this optional box if a host has asked for one.
    if (geometry.boundingBox) geometry.computeBoundingBox()
    mesh.plan = plan
    mesh.issues = issues
  }
  return Object.assign(mesh, { update })
}

function blankSamples(n: number) {
  return {
    values: new Float32Array(3 * n),
    normals: new Float32Array(3 * n),
    valid: new Uint8Array(n),
  }
}

/** Sample X and its exact normals. A zero normal means that X gives none. */
function resample(
  X: Surface | SmoothSurface,
  plan: GridPlan,
  { values, normals, valid }: ReturnType<typeof blankSamples>,
) {
  if ('formula' in X) {
    const issues = sampleFormula((X as FormulaSurface).formula, plan, values, valid, normals)
    continueNormals(plan.samples, valid, normals)
    return issues
  }
  const { issues } = sampleInto(X, plan, values, valid)
  normals.fill(0)
  if ('partials' in X) {
    sampleNormals(X, plan, valid, normals)
    continueNormals(plan.samples, valid, normals)
  }
  return issues
}

/** Use the exact normals, and average the triangles at a drawn point that has
 * none. Every point of a surface without partials is one of these. */
function shade(geometry: T.BufferGeometry, valid: Uint8Array, exact: Float32Array) {
  const normal = geometry.getAttribute('normal') as T.BufferAttribute
  if (valid.every((present, k) => !present || hasNormal(exact, k))) {
    normal.copyArray(exact).needsUpdate = true
    return
  }
  geometry.computeVertexNormals()
  for (let k = 0; k < valid.length; k++) {
    if (hasNormal(exact, k)) normal.setXYZ(k, exact[3 * k]!, exact[3 * k + 1]!, exact[3 * k + 2]!)
  }
}

// A sheet drawn with holes has room for the triangles it started with. The
// first time its holes change, give it room for all of them, once.
function retriangulate(geometry: T.BufferGeometry, samples: Pair, valid: Uint8Array) {
  const [nu, nv] = samples
  const room = 6 * (nu - 1) * (nv - 1)
  let index = geometry.index!
  if (index.count < room) {
    index.dispose()
    const array = valid.length > 65535 ? new Uint32Array(room) : new Uint16Array(room)
    index = new T.BufferAttribute(array, 1)
    geometry.setIndex(index)
  }
  const used = triangulate(samples, valid, index.array)
  // The rest collapse to a point, which is neither drawn nor picked.
  index.array.fill(0, used)
  index.needsUpdate = true
}

/** Two triangles for each cell whose four corners exist. Returns the number
 * of indices written. */
function triangulate([nu, nv]: Pair, valid: Uint8Array, out: { [n: number]: number }) {
  let used = 0
  for (let j = 0; j < nv - 1; j++) {
    for (let i = 0; i < nu - 1; i++) {
      const a = j * nu + i
      const b = a + 1
      const c = a + nu
      const d = c + 1
      if (!(valid[a] && valid[b] && valid[c] && valid[d])) continue
      for (const k of [a, b, c, c, b, d]) out[used++] = k
    }
  }
  return used
}

/** Draw an immutable observation. A hit belongs to this mesh and revision.
 * The drawn point is in world space. Reconstruction uses source coordinates. */
export function sheetFromSnapshot(data: SurfaceSnapshot, options: Appearance = {}) {
  checkAppearance(options)
  const { source, revision, plan, values, valid, issues, bilinear } = openSurfaceSnapshot(data)
  const positions = new Float32Array(values)
  if (!positions.every(Number.isFinite))
    throw new RangeError('Surface exceeds Float32 display range')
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
    const s = T.MathUtils.clamp(
      vertices.reduce((a, k, l) => a + weights[l]! * ((k % nu) - i), 0),
      0,
      1,
    )
    const t = T.MathUtils.clamp(
      vertices.reduce((a, k, l) => a + weights[l]! * (Math.floor(k / nu) - j), 0),
      0,
      1,
    )
    const [u0, v0] = plan.coordinate(i, j),
      [u1, v1] = plan.coordinate(i + 1, j + 1)
    return {
      source,
      revision,
      faceIndex,
      vertices,
      weights,
      cell: [i, j] as const,
      coordinates: [(1 - s) * u0 + s * u1, (1 - t) * v0 + t * v1] as const,
      worldPoint: hit.point.toArray(),
      reconstructed: bilinear?.(i, j, s, t),
    }
  }
  return Object.assign(mesh, { readHit })
}

function draw(
  plan: GridPlan,
  values: Float32Array,
  valid: Uint8Array,
  issues: ReadonlyMap<number, Problem>,
  options: Appearance,
  normals = new Float32Array(values.length),
) {
  const [nu, nv] = plan.samples
  const n = nu * nv
  const tex = new Float32Array(2 * n)
  plan.forEach((_u, _v, k) => {
    tex[2 * k] = (k % nu) / (nu - 1)
    tex[2 * k + 1] = Math.floor(k / nu) / (nv - 1)
  })
  const indices: number[] = []
  triangulate(plan.samples, valid, indices)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(values, 3))
  geometry.setAttribute('normal', new T.BufferAttribute(new Float32Array(values.length), 3))
  geometry.setAttribute('uv', new T.BufferAttribute(tex, 2))
  geometry.setIndex(indices)
  shade(geometry, valid, normals)
  geometry.computeBoundingSphere()
  const material = options.material ?? finish(options.grid)
  return Object.assign(drawing(geometry, material, !options.material), { plan, issues })
}
