/** What a thing in a picture is for. A demo says this, and the look decides how it is drawn. The
 * names are those of a flat figure, so that a thing has one color in a chart and in space. */
import * as T from 'three-study/webgpu'
import { paint } from 'kit/three'
import { inks, palette } from './look.ts'

/**
 * surface   the shape that is studied
 * body      a solid object that moves
 * curve     a curve on its own
 * outline   an edge, or a line on something colored
 * accent    what matters most: what is held, moves or was chosen
 * second    what to compare it with
 * muted     what stays in the background
 * point     a point
 */
export type Role =
  'surface' | 'body' | 'curve' | 'outline' | 'accent' | 'second' | 'muted' | 'point'

export interface RoleOptions {
  role?: Role
  /** Something to see through, whatever else it is. */
  veil?: boolean
}

export const colorOf = (role: Role) => inks[role].color

/** A new material for a role. Set its `colorNode` to color it by numbers, where `materialColor`
 * stands for the color it had. Yours to dispose of. */
export function material(role: Role, { veil = false }: { veil?: boolean } = {}) {
  if (veil) {
    const color = role === 'surface' ? palette.glass : colorOf(role)
    const glass = paint(color, { opacity: 0.4, roughness: 0.2, bothSides: true })
    glass.clearcoat = 0
    return glass
  }
  const made = paint(colorOf(role), { bothSides: true })
  if (role === 'body') Object.assign(made, { metalness: 1, roughness: 0.3, side: T.FrontSide })
  return made
}

const shared = new Map<string, T.Material>()

/** The options of a drawing in kit/three that give it a role. */
export function inRole(role: Role, veil = false) {
  if (!veil && role !== 'body') return { color: colorOf(role) }
  const name = `${role} ${veil}`
  if (!shared.has(name)) shared.set(name, material(role, { veil }))
  return { material: shared.get(name)! }
}
