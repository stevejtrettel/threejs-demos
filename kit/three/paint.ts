import * as T from 'three-study/webgpu'

export interface PaintOptions {
  /** 1 is solid. Anything less is glass. */
  opacity?: number
  /** 0 is a mirror and 1 is chalk. */
  roughness?: number
  /** Light both sides, for something that is not closed. */
  bothSides?: boolean
}

/** The finish when none is asked for. The look of a page may set another. */
export const finish = { roughness: 0.4, clearcoat: 0.3 }

/** The material of the library: soft, slightly polished, lit by the studio. Every
 * drawing uses it unless given another. Set `colorNode` to color by position. */
export function paint(
  color: T.ColorRepresentation = 'white',
  { opacity = 1, roughness = finish.roughness, bothSides = false }: PaintOptions = {},
) {
  return new T.MeshPhysicalNodeMaterial({
    color,
    roughness,
    clearcoat: finish.clearcoat,
    side: bothSides ? T.DoubleSide : T.FrontSide,
    transparent: opacity < 1,
    opacity,
    depthWrite: opacity === 1,
  })
}

/** The color of a line, a surface or a solid when none is given. */
export const defaults = { line: 0xff5017, surface: 0x35a5a9 } as const

/** Change the color of a drawing's material, if it has one to change. */
export function recolor(mesh: T.Mesh, color: T.ColorRepresentation | undefined) {
  if (color === undefined) return
  const { material } = mesh
  if (!('color' in material)) throw new TypeError('This material has no color to change')
  ;(material as T.MeshPhysicalNodeMaterial).color.set(color)
}
