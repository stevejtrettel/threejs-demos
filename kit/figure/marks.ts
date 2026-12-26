import type { PathSamples } from 'kit/paths'
import { valueOr, type Pair, type Window } from './window.ts'

/** What every mark can say about its looks. The role supplies whatever is left out. */
export interface Style {
  /** What the mark is for, such as 'accent'. See look.ts for the roles and their colors. */
  readonly role?: string
  readonly color?: string
  readonly opacity?: number
}

/** All lengths are in pixels, so they stay the same under zooming. */
export interface CurveStyle extends Style {
  readonly width?: number
  /** Lengths drawn and skipped in turn. */
  readonly dash?: readonly number[]
}

export interface RegionStyle extends CurveStyle {
  /** Opacity of the inside. */
  readonly fill?: number
  /** Draw the boundary as well. */
  readonly outline?: boolean
}

export interface PointStyle extends Style {
  /** Diameter. */
  readonly size?: number
}

export interface Curve extends CurveStyle {
  readonly mark: 'curve'
  readonly strokes: readonly (readonly Pair[])[]
  /** Something the reader should be told, such as where a function has no value. */
  readonly note?: string
}

export interface Region extends RegionStyle {
  readonly mark: 'region'
  readonly loops: readonly (readonly Pair[])[]
  readonly note?: string
}

export interface Points extends PointStyle {
  readonly mark: 'points'
  readonly points: readonly Pair[]
}

/** Red, green, blue and optional opacity, each from 0 to 1. */
export type RGBA = readonly [number, number, number, number?]

export interface Field {
  readonly mark: 'field'
  readonly color: (x: number, y: number) => RGBA | null
  readonly every: number
}

export type Side = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw' | 'over'

export interface Label extends Style {
  readonly mark: 'label'
  readonly text: string
  readonly at: Pair
  readonly side?: Side
}

export type Mark = Curve | Region | Points | Field | Label

/** Marks in drawing order. A part that depends on what is visible is a function of the window. */
export type Drawing = Mark | readonly Drawing[] | ((window: Window) => Drawing)

export function resolve(drawing: Drawing, window: Window): Mark[] {
  if (typeof drawing === 'function') return resolve(drawing(window), window)
  if ('mark' in drawing) return [drawing]
  return drawing.flatMap(part => resolve(part, window))
}

/** A curve in the plane, such as one from `curve` in kit/math. */
export interface PlaneCurve {
  readonly domain: { readonly a: number; readonly b: number }
  evaluate(t: number): ArrayLike<number>
}

/** Points joined in order, where null lifts the pen, as does a break in a sampled
 * path. Or a curve, drawn through equally spaced values of its parameter. */
export type Path = readonly (Pair | null)[] | PathSamples<Pair> | PlaneCurve

export interface CurveOptions extends CurveStyle {
  /** The number of straight pieces for a curve given as a function. Default 600. */
  readonly segments?: number
}

/** One path, or several drawn as one mark. A curve that has no value somewhere has
 * a gap there, and the figure says so. */
export function curve(
  path: Path | readonly Path[],
  { segments = 600, ...style }: CurveOptions = {},
): Curve {
  const paths = isPath(path) ? [path] : path
  let missing = 0
  const strokes = paths.flatMap(path => {
    if (!('evaluate' in path)) return strokesOf(path)
    const samples = samplesOf(path, segments)
    missing += samples.filter(point => !point).length
    return strokesOf(samples)
  })
  const note = missing ? `A curve has no value at ${missing} of its points` : undefined
  return { ...style, mark: 'curve', strokes, ...(note && { note }) }
}

function samplesOf({ domain: { a, b }, evaluate }: PlaneCurve, segments: number) {
  if (!Number.isSafeInteger(segments) || segments < 1) throw new RangeError('Invalid segment count')
  return Array.from({ length: segments + 1 }, (_, i): Pair | null => {
    const point = valueOr(null, () => evaluate(i === segments ? b : a + ((b - a) * i) / segments))
    if (!point) return null
    if (point.length !== 2)
      throw new TypeError(`Expected a curve in the plane, received (${point})`)
    return [point[0]!, point[1]!]
  })
}

function isPath(input: Path | readonly Path[]): input is Path {
  if ('breaks' in input || 'evaluate' in input) return true
  const first = input.find(item => item !== null)
  return first === undefined || (Array.isArray(first) && typeof first[0] === 'number')
}

function strokesOf(path: Exclude<Path, PlaneCurve>): Pair[][] {
  const points = 'breaks' in path ? path.points : path
  const breaks = new Set('breaks' in path ? path.breaks : [])
  const strokes: Pair[][] = [[]]
  points.forEach((point, i) => {
    if (!point || breaks.has(i)) strokes.push([])
    if (point) strokes.at(-1)!.push(point)
  })
  return strokes.filter(stroke => stroke.length > 1)
}

/** The inside of a closed loop. Among several loops, a place inside an even number of them is outside. */
export function region(
  loops: readonly Pair[] | readonly (readonly Pair[])[],
  style: RegionStyle = {},
): Region {
  const single = typeof loops[0]?.[0] === 'number'
  return {
    ...style,
    mark: 'region',
    loops: (single ? [loops] : loops) as readonly (readonly Pair[])[],
  }
}

export function points(at: readonly Pair[], style: PointStyle = {}): Points {
  return { ...style, mark: 'points', points: at }
}

/** Color each place in the window. null is transparent. `every` is the sample spacing in pixels. */
export function field(color: Field['color'], { every = 2 }: { every?: number } = {}): Field {
  return { mark: 'field', color, every }
}

/** Text such as x_1, x_{12}, e^{-t} or γ. Without a side it looks for a clear place near the point. */
export function label(text: string, at: Pair, options: Style & { side?: Side } = {}): Label {
  return { ...options, mark: 'label', text, at }
}
