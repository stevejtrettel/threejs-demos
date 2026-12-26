import * as T from 'three-study/webgpu'
import { attribute, mix, step, vec3 } from 'three-study/tsl'
import type { MeshField } from 'kit/mesh-fields'
import { drawMesh } from './mesh-drawing.ts'

export interface FieldColors {
  range: readonly [number, number]
  /** Equally spaced sRGB stops, in bytes. */
  palette: readonly (readonly [number, number, number])[]
}

/** Color the named value of a mesh drawing, for use in any node material. */
export function fieldColor(name: string, { range: [lo, hi], palette }: FieldColors) {
  if (
    !(lo < hi) ||
    !Number.isFinite(hi - lo) ||
    palette.length < 2 ||
    !palette.every(rgb => rgb.every(v => v >= 0 && v <= 255))
  )
    throw new RangeError('Invalid field colors')
  // Interpolate the scalar on the triangle before applying the color ramp.
  const t = attribute<'float'>(name, 'float')
    .sub(lo)
    .div(hi - lo)
    .clamp()
    .mul(palette.length - 1)
  const stop = (i: number) => vec3(...palette[i]!).div(255)
  let rgb = stop(0)
  for (let i = 1; i < palette.length; i++) rgb = mix(rgb, stop(i), t.sub(i - 1).clamp())
  return mix(rgb.div(12.92), rgb.add(0.055).div(1.055).pow(2.4), step(vec3(0.04045), rgb))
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
