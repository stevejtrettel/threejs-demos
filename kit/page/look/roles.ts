/** What a thing in a picture is for. A demo says this, and the look decides how it is drawn. The
 * names are those of a flat figure, so that a thing has one color in a chart and in space. */
import * as T from 'three-study/webgpu'
import { color, frontFacing, fwidth, materialColor, max, mix, select } from 'three-study/tsl'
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
  /** The role of the other side, for a surface whose sides differ. */
  back?: Role
  /** A number from −1 to 1 at each place, in the colors for below and above zero. */
  value?: Number
  /** How far each place is inside something that matters, from 0 to 1. */
  marked?: Number
  /** Coordinates with a line at every whole number, such as `uv().mul(vec2(12, 6))`. */
  grid?: T.Node<'vec2'>
  /** The same, and every other cell is a little darker, as on a chessboard. */
  checks?: T.Node<'vec2'>
}

/** A new material for a role, which may be colored by numbers. For anything else set its
 * `colorNode`, where `materialColor` stands for the color of the role. Yours to dispose of. */
export function material(
  role: Role,
  { veil = false, back, value, marked, grid, checks }: Coloring = {},
) {
  const made = plain(role, veil)
  let painted: T.Node<'color'> | T.Node<'vec3'> = materialColor
  if (back) painted = select(frontFacing, materialColor, color(colorOf(back))) as T.Node<'color'>
  if (value) {
    const hue = value.greaterThan(0).select(color(palette.plus), color(palette.minus))
    painted = mix(painted, hue, value.abs())
  }
  if (marked) painted = mix(painted, color(palette.accent), marked.mul(0.55))
  if (checks) painted = mix(painted, color(palette.ink), chessboard(checks).mul(0.25))
  const lines = grid ?? checks
  if (lines) painted = mix(painted, color(palette.ink), gridInk(lines).mul(0.35))
  if (back || value || marked || lines) made.colorNode = painted
  return made
}

/** 1 in every other cell and 0 in the rest, with edges one pixel wide. */
function chessboard(cells: T.Node<'vec2'>) {
  const wave = cells.mul(Math.PI)
  const side = wave
    .sin()
    .div(max(fwidth(wave), 1e-5))
    .clamp(-1, 1)
  return side.x.mul(side.y).mul(0.5).add(0.5)
}

function plain(role: Role, veil: boolean) {
  if (veil) {
    const tint = role === 'surface' ? palette.glass : colorOf(role)
    const glass = paint(tint, { opacity: 0.4, roughness: 0.2, bothSides: true })
    glass.clearcoat = 0
    return glass
  }
  const made = paint(colorOf(role), { bothSides: true })
  // Partly metal. A flat face of pure metal is black when it has nothing bright to reflect.
  if (role === 'body') Object.assign(made, { metalness: 0.45, roughness: 0.3, side: T.FrontSide })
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
