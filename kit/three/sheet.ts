import * as T from 'three-study/webgpu'
import { fract, fwidth, max, mix, smoothstep, uv, vec2 } from 'three-study/tsl'
import { grid, sampleInto, type Pair, type Surface } from 'kit/math'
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

export function sheet(X: Surface, options: SheetOptions = {}) {
  if (options.material && options.grid) throw new TypeError('Use gridInk in a custom material')
  if (options.grid?.some(n => !Number.isFinite(n) || n <= 0)) throw new RangeError('Invalid grid spacing')
  const plan = grid(X.domain, { samples: options.samples ?? [129, 129] })
  const [nu, nv] = plan.samples
  const n = nu * nv
  const { values, valid, issues } = sampleInto(X, plan, new Float32Array(3*n), new Uint8Array(n))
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
