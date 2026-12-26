import { inkFor, type Ink, type Look } from './look.ts'
import type { Label, Mark, Side } from './marks.ts'
import { css, decimal, isFinitePair, path, visibleSegments, type Shape } from './shapes.ts'
import { textMarkup, textWidth } from './text.ts'
import type { Pair, Window } from './window.ts'

/** Directions from the point to the label, in the order they are tried. */
const DIRECTIONS: Readonly<Record<Side, Pair>> = {
  ne: [1, -1],
  nw: [-1, -1],
  se: [1, 1],
  sw: [-1, 1],
  e: [1, 0],
  w: [-1, 0],
  n: [0, -1],
  s: [0, 1],
  over: [0, 0],
}
const RINGS = [0, 18, 36] // extra distance from the point, in pixels. The last two get a leader line

interface Box {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export interface PlacedLabel extends Box {
  readonly label: Label
  readonly ink: Ink
  /** Side and ring. */
  readonly choice: string
  /** The labeled point in pixels, when the label is too far away to be read as belonging to it. */
  readonly leader?: Pair
}

/** Give each label a place that overlaps no other label and covers as little of the curves as possible.
 * `previous` holds earlier places, so that a label does not hop about while its point moves. */
export function placeLabels(
  marks: readonly Mark[],
  window: Window,
  look: Look,
  previous: readonly PlacedLabel[] = [],
) {
  const labels = marks.filter(mark => mark.mark === 'label')
  const free = labels.filter(label => !label.side)
  const taken = free.length ? occupancy(marks, window) : undefined
  const placed: PlacedLabel[] = []
  const crowded: Label[] = []
  const cut: Label[] = []
  const oldChoices = previous.filter(({ label }) => !label.side).map(({ choice }) => choice)

  // A side the author chose comes first. Numbers on the axes give way to everything else.
  const isNumber = (label: Label) => label.role === 'number'
  const fixed = labels.filter(label => label.side && !isNumber(label))
  for (const label of [...fixed, ...free, ...labels.filter(isNumber)]) {
    const [u, v] = window.toPixel(label.at)
    if (!(u >= -1 && v >= -1 && u <= window.width + 1 && v <= window.height + 1)) continue
    const ink = inkFor(label, look)
    const oldChoice = label.side ? undefined : oldChoices[free.indexOf(label)]
    let best: PlacedLabel | undefined
    let lowest = Infinity
    for (const candidate of candidates(label, [u, v], ink)) {
      if (placed.some(other => overlap(candidate, other))) continue
      if (!label.side && !inside(candidate, window)) continue
      // A number that has lost its last digits can be read as another number.
      if (isNumber(label) && cutOff(candidate, window)) continue
      const covered = label.side ? 0 : taken!(candidate)
      const cost =
        3 * covered + (candidate.leader ? 14 : 0) - (candidate.choice === oldChoice ? 8 : 0)
      if (cost < lowest) {
        best = candidate
        lowest = cost
      }
    }
    if (best) placed.push(best)
    if (best && label.side && cutOff(best, window)) cut.push(label)
    if (!best && !isNumber(label)) crowded.push(label)
  }
  return { placed, crowded, cut }
}

function candidates(label: Label, point: Pair, ink: Ink): PlacedLabel[] {
  const width = textWidth(label.text, ink.font) + 2
  const height = 1.15 * ink.font
  const sides = label.side
    ? [label.side]
    : (Object.keys(DIRECTIONS) as Side[]).filter(side => side !== 'over')
  return (label.side ? [0] : RINGS).flatMap(ring =>
    sides.map(side => {
      const [du, dv] = DIRECTIONS[side]
      const gap = (du && dv ? 6 : label.role === 'number' ? 7 : 9) + ring
      return {
        label,
        ink,
        width,
        height,
        x: point[0] + du * gap + ((du - 1) / 2) * width,
        y: point[1] + dv * gap + ((dv - 1) / 2) * height,
        choice: side + ring,
        ...(ring && { leader: point }),
      }
    }),
  )
}

function overlap(a: Box, b: Box) {
  return (
    a.x < b.x + b.width + 2 &&
    b.x < a.x + a.width + 2 &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  )
}

function inside({ x, y, width, height }: Box, window: Window) {
  return x >= -2 && y >= -2 && x + width <= window.width + 2 && y + height <= window.height + 2
}

/** Whether the left or right edge of the whole picture cuts the box. */
function cutOff({ x, width }: Box, { width: full, margin }: Window) {
  return x < -margin.left || x + width > full + margin.right
}

/** Count the small squares that curves and points pass through within a box. */
function occupancy(marks: readonly Mark[], window: Window) {
  const SQUARE = 4
  const columns = Math.ceil(window.width / SQUARE)
  const rows = Math.ceil(window.height / SQUARE)
  const taken = new Uint8Array(columns * rows)
  function take([u, v]: Pair) {
    const i = Math.floor(u / SQUARE)
    const j = Math.floor(v / SQUARE)
    if (i >= 0 && i < columns && j >= 0 && j < rows) taken[j * columns + i] = 1
  }
  for (const mark of marks) {
    if (mark.mark === 'points') mark.points.forEach(point => take(window.toPixel(point)))
    const strokes =
      mark.mark === 'curve' && mark.role !== 'grid'
        ? mark.strokes
        : mark.mark === 'region' && mark.outline
          ? mark.loops
          : []
    for (const stroke of strokes) {
      for (const { start, end } of visibleSegments(stroke, window)) {
        const steps = Math.ceil(Math.hypot(end[0] - start[0], end[1] - start[1]) / SQUARE) + 1
        for (let k = 0; k <= steps; k++) {
          take([
            start[0] + (k / steps) * (end[0] - start[0]),
            start[1] + (k / steps) * (end[1] - start[1]),
          ])
        }
      }
    }
  }
  return ({ x, y, width, height }: Box) => {
    let count = 0
    for (
      let j = Math.max(0, Math.floor(y / SQUARE));
      j <= Math.min(rows - 1, (y + height) / SQUARE);
      j++
    ) {
      for (
        let i = Math.max(0, Math.floor(x / SQUARE));
        i <= Math.min(columns - 1, (x + width) / SQUARE);
        i++
      ) {
        count += taken[j * columns + i]!
      }
    }
    return count
  }
}

/** Text over a soft edge in the background color, which keeps it legible on a curve. The edge is
 * a second element because some drawing programs ignore paint-order. */
export function labelShapes(
  { label, ink, x, y, width, height, leader }: PlacedLabel,
  look: Look,
): Shape[] {
  const background = look.background!.color
  const position = { x: decimal(x + width / 2), y: decimal(y + 0.8 * height) }
  const type = {
    'font-family': "'STIX Two Text',Georgia,serif",
    'font-size': ink.font + 'px',
    'text-anchor': 'middle',
    opacity: ink.opacity,
  }
  const content = textMarkup(label.text)
  const halo = css({
    ...type,
    fill: background,
    stroke: background,
    'stroke-width': 3,
    'stroke-linejoin': 'round',
  })
  const shapes: Shape[] = [
    { tag: 'text', content, attributes: { ...position, 'aria-hidden': 'true', style: halo } },
    { tag: 'text', content, attributes: { ...position, style: css({ ...type, fill: ink.color }) } },
  ]
  if (!leader || !isFinitePair(leader)) return shapes
  const end = [clamp(leader[0], x, x + width), clamp(leader[1], y, y + height)]
    .map(decimal)
    .join(' ')
  const line = path(`M${leader.map(decimal).join(' ')}L${end}`, {
    fill: 'none',
    stroke: ink.color,
    'stroke-width': 0.7,
    opacity: 0.6,
  })
  return [line, ...shapes]
}

function clamp(t: number, a: number, b: number) {
  return Math.max(a, Math.min(b, t))
}
