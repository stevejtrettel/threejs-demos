import { inkFor, type Ink, type Look } from './look.ts'
import type { Field, Label, Mark } from './marks.ts'
import { pngURL } from './png.ts'
import type { Pair, Window } from './window.ts'

/** One SVG element, for the page or for a file. */
export interface Shape {
  readonly tag: 'path' | 'image' | 'text' | 'rect'
  readonly attributes: Readonly<Record<string, string>>
  /** Markup inside the element. */
  readonly content?: string
}

/** Drawn this far outside the window, so that no cut edge or line cap shows. */
const SPILL = 60

/** The element for a mark. Labels are placed together, in labels.ts. */
export function shapeOf(mark: Exclude<Mark, Label>, window: Window, look: Look): Shape {
  if (mark.mark === 'field') return image(mark, window)
  const ink = inkFor(mark, look)
  const outline = {
    stroke: ink.color,
    'stroke-width': ink.width,
    'stroke-linejoin': 'round',
    opacity: ink.opacity,
    ...(ink.dash.length && { 'stroke-dasharray': ink.dash.join(' ') }),
  }
  switch (mark.mark) {
    case 'curve':
      return path(mark.strokes.map(stroke => strokeData(stroke, window)).join(''), {
        ...outline,
        fill: 'none',
        'stroke-linecap': ink.dash.length ? 'butt' : 'round',
      })
    case 'region':
      return path(mark.loops.map(loop => loopData(loop, window)).join(''), {
        ...(mark.outline ? outline : { stroke: 'none', opacity: ink.opacity }),
        fill: ink.color,
        'fill-opacity': ink.fill,
        'fill-rule': 'evenodd',
      })
    case 'points':
      return dots(mark.points, window, ink)
  }
}

/** Written as a style, because a page's own rules override SVG attributes. */
export function css(properties: Record<string, string | number>): string {
  return Object.entries(properties)
    .map(([name, value]) => `${name}:${value}`)
    .join(';')
}

export function path(d: string, properties: Record<string, string | number>): Shape {
  return { tag: 'path', attributes: { d, style: css(properties) } }
}

/** Hundredths of a pixel are fine enough. */
export function decimal(t: number): string {
  return String(Math.round(100 * t) / 100)
}

export function isFinitePair([a, b]: Pair): boolean {
  return Number.isFinite(a) && Number.isFinite(b)
}

function strokeData(stroke: readonly Pair[], window: Window): string {
  return visibleSegments(stroke, window)
    .map(
      ({ start, end, joined }) => (joined ? '' : 'M' + coordinates(start)) + 'L' + coordinates(end),
    )
    .join('')
}

function coordinates([u, v]: Pair) {
  return decimal(u) + ' ' + decimal(v)
}

export interface Segment {
  /** Pixels. */
  readonly start: Pair
  readonly end: Pair
  /** Whether the previous segment ends where this one starts. */
  readonly joined: boolean
}

/** The parts of a stroke in or near the window. Browsers draw very distant coordinates wrongly,
 * and deep zooms and poles produce them. A point that is not finite interrupts the stroke. */
export function visibleSegments(stroke: readonly Pair[], window: Window): Segment[] {
  const segments: Segment[] = []
  const pixels = stroke.map(window.toPixel)
  let joined = false
  for (let i = 1; i < pixels.length; i++) {
    const a = pixels[i - 1]!
    const b = pixels[i]!
    const visible = isFinitePair(a) && isFinitePair(b) && clip(a, b, window)
    if (!visible) {
      joined = false
      continue
    }
    const [s, t] = visible
    segments.push({
      start: s > 0 ? mix(a, b, s) : a,
      end: t < 1 ? mix(a, b, t) : b,
      joined: joined && s === 0,
    })
    joined = t === 1
  }
  return segments
}

function mix(a: Pair, b: Pair, t: number): Pair {
  return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]
}

/** The interval of t for which a + t(b − a) is in the window with its spill. */
function clip(a: Pair, b: Pair, { width, height }: Window): Pair | undefined {
  let from = 0
  let to = 1
  for (const [p, d, high] of [
    [a[0], b[0] - a[0], width + SPILL],
    [a[1], b[1] - a[1], height + SPILL],
  ] as const) {
    if (d === 0 && (p < -SPILL || p > high)) return
    if (d === 0) continue
    from = Math.max(from, Math.min((-SPILL - p) / d, (high - p) / d))
    to = Math.min(to, Math.max((-SPILL - p) / d, (high - p) / d))
  }
  return from <= to ? [from, to] : undefined
}

/** A loop cut by each side of the window in turn (Sutherland and Hodgman, 1974). With a missing
 * corner its shape is unknown, so it is not drawn. */
function loopData(loop: readonly Pair[], window: Window): string {
  let corners = loop.map(window.toPixel)
  if (!corners.every(isFinitePair)) return ''
  const sides = [
    ([u]: Pair) => u + SPILL,
    ([u]: Pair) => window.width + SPILL - u,
    ([, v]: Pair) => v + SPILL,
    ([, v]: Pair) => window.height + SPILL - v,
  ]
  for (const inside of sides) {
    corners = corners.flatMap((a, i) => {
      const b = corners[(i + 1) % corners.length]!
      const [da, db] = [inside(a), inside(b)]
      const kept = da >= 0 ? [a] : []
      return da * db < 0 ? [...kept, mix(a, b, da / (da - db))] : kept
    })
  }
  return corners.length > 2 ? 'M' + corners.map(coordinates).join('L') + 'Z' : ''
}

/** A dot is a line of no length with round ends, so one element holds any number of them. Positions
 * are whole sixteenths of a pixel. For 100,000 dots that takes half the time of writing decimals. */
function dots(
  points: readonly Pair[],
  { toPixel, width, height }: Window,
  { color, size, opacity }: Ink,
): Shape {
  const unit = 1 / 16
  let data = ''
  for (const point of points) {
    const [u, v] = toPixel(point)
    // A coordinate that is NaN fails these comparisons.
    if (u > -size && u < width + size && v > -size && v < height + size) {
      data += 'M' + Math.round(u / unit) + ' ' + Math.round(v / unit) + 'h0'
    }
  }
  const { tag, attributes } = path(data, {
    fill: 'none',
    stroke: color,
    'stroke-width': size / unit,
    'stroke-linecap': 'round',
    opacity,
  })
  return { tag, attributes: { ...attributes, transform: `scale(${unit})` } }
}

function image({ color, every }: Field, window: Window): Shape {
  const columns = Math.max(1, Math.round(window.width / every))
  const rows = Math.max(1, Math.round(window.height / every))
  const pixels = new Uint8ClampedArray(4 * columns * rows)
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      const [x, y] = window.fromPixel([
        ((i + 0.5) / columns) * window.width,
        ((j + 0.5) / rows) * window.height,
      ])
      const place = color(x, y)
      if (!place) continue
      if (!place.every(Number.isFinite))
        throw new RangeError(
          `A field has no color at (${x}, ${y}). Return null to leave a place clear.`,
        )
      if (!place.every((c = 1) => c >= 0 && c <= 1))
        throw new RangeError(`Colors run from 0 to 1, and at (${x}, ${y}) a field gave (${place})`)
      const [r, g, b, a = 1] = place
      pixels.set([255 * r, 255 * g, 255 * b, 255 * a], 4 * (j * columns + i))
    }
  }
  return {
    tag: 'image',
    attributes: {
      href: pngURL(pixels, columns, rows),
      width: decimal(window.width),
      height: decimal(window.height),
      preserveAspectRatio: 'none',
    },
  }
}
