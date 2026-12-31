/** What a thing in a picture is for. A demo says this, and the look decides how it is drawn. The
 * names are those of a flat figure, so that a thing has one color in a chart and in space. */
import * as T from 'three-study/webgpu'
import { color, materialColor, mix } from 'three-study/tsl'
import { gridInk, paint } from 'kit/three'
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

type Number = T.Node<'float'>

export interface Coloring {
  /** Something to see through. */
  veil?: boolean
  /** A number from −1 to 1 at each place, in the colors for below and above zero. */
  value?: Number
  /** How far each place is inside something that matters, from 0 to 1. */
  marked?: Number
  /** Coordinates with a line at every whole number, such as `uv().mul(vec2(12, 6))`. */
  grid?: T.Node<'vec2'>
}

/** A new material for a role, which may be colored by numbers. For anything else set its
 * `colorNode`, where `materialColor` stands for the color of the role. Yours to dispose of. */
export function material(role: Role, { veil = false, value, marked, grid }: Coloring = {}) {
  const made = plain(role, veil)
  let painted: T.Node<'color'> | T.Node<'vec3'> = materialColor
  if (value) {
    const hue = value.greaterThan(0).select(color(palette.plus), color(palette.minus))
    painted = mix(painted, hue, value.abs())
  }
  if (marked) painted = mix(painted, color(palette.accent), marked.mul(0.55))
  if (grid) painted = mix(painted, color(palette.ink), gridInk(grid).mul(0.35))
  if (value || marked || grid) made.colorNode = painted
  return made
}

function plain(role: Role, veil: boolean) {
  if (veil) {
    const tint = role === 'surface' ? palette.glass : colorOf(role)
    const glass = paint(tint, { opacity: 0.4, roughness: 0.2, bothSides: true })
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
