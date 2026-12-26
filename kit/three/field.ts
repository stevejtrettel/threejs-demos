import * as T from 'three-study/webgpu'
import { attribute, mix, step, vec3 } from 'three-study/tsl'
import type { Triple } from 'kit/math'
import type { MeshField } from 'kit/mesh-fields'
import { drawMesh } from './mesh-drawing.ts'

export interface FieldColors {
  range: readonly [number, number]
  /** Equally spaced colors: CSS colors, or red, green and blue from 0 to 1. The
   * colors in between are mixed in sRGB. */
  palette: readonly (string | Triple)[]
}

/** Color the named value of a mesh drawing, for use in any node material. */
export function fieldColor(name: string, { range: [lo, hi], palette }: FieldColors) {
  const stops = palette.map(color => (typeof color === 'string' ? parse(color) : color))
  if (
    !(lo < hi) ||
    !Number.isFinite(hi - lo) ||
    palette.length < 2 ||
    !stops.every(rgb => rgb.every(v => v >= 0 && v <= 1))
  )
    throw new RangeError('Invalid field colors')
  // Interpolate the scalar on the triangle before applying the color ramp.
  const t = attribute<'float'>(name, 'float')
    .sub(lo)
    .div(hi - lo)
    .clamp()
    .mul(palette.length - 1)
  const stop = (i: number) => vec3(...stops[i]!)
  let rgb: T.Node<'vec3'> = stop(0)
  for (let i = 1; i < palette.length; i++) rgb = mix(rgb, stop(i), t.sub(i - 1).clamp())
  return mix(rgb.div(12.92), rgb.add(0.055).div(1.055).pow(2.4), step(vec3(0.04045), rgb))
}

function parse(css: string): Triple {
  const { r, g, b } = new T.Color(NaN, NaN, NaN).set(css).getRGB(new T.Color(), T.SRGBColorSpace)
  return [r, g, b]
}

/** A mesh drawing ready for reading values off its colors. It is unlit and
 * skips tone mapping, so a color on screen means one value everywhere.
 * To light a field, give `meshDrawing` your own material with `fieldColor`. */
export function fieldSheet(field: MeshField, colors: FieldColors) {
  const material = new T.MeshBasicNodeMaterial({ side: T.DoubleSide, toneMapped: false })
  material.colorNode = fieldColor('fieldValue', colors)
  const values = (u: MeshField) => ({ vertex: { fieldValue: u } })
  const { object, update, readHit } = drawMesh(field.mesh, values(field), {
    material,
    ownsMaterial: true,
    normals: false,
  })
  function recolor(next: FieldColors) {
    material.colorNode = fieldColor('fieldValue', next)
    material.needsUpdate = true
  }
  return Object.assign(object, {
    recolor,
    readHit,
    /** Draw another field, on the same mesh or on another. */
    update: (next: MeshField) => update(next.mesh, values(next)),
  })
}
