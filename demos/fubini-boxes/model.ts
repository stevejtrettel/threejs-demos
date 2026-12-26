// Fubini's theorem for sums, after World/worlds/vcalc/riemannSum2DFubini.
import { partition, samplePoint, type Pair } from 'kit/math'
import type { Box } from 'kit/three'

export type Height = (x: number, y: number) => number

/** The square is [-REACH, REACH]². */
export const REACH = 10

export interface Example {
  height: (t: number) => Height
  /** The volume over the square, with the part below the plane counted as negative. */
  volume: (t: number) => number
}

/** ∫₀²⁰ sin(x)/x dx. */
const SINE_INTEGRAL_20 = 1.5482417010434397

export const examples = {
  /** World's surface. By symmetry only sin(t) cos(xy/5) adds to the volume. */
  Ripples: {
    height: t => (x, y) => x / 5 + Math.sin((x * y) / 5) + Math.sin((x * y) / 5 + t),
    volume: t => 20 * SINE_INTEGRAL_20 * Math.sin(t),
  },
  Wave: {
    height: t => x => 2 * Math.sin(x / 2 + t),
    volume: t => 160 * Math.sin(5) * Math.sin(t),
  },
  Dome: {
    height: () => (x, y) => 3 * Math.cos((Math.PI * x) / 20) * Math.cos((Math.PI * y) / 20),
    volume: () => 3 * (40 / Math.PI) ** 2,
  },
} satisfies Record<string, Example>

/** Midpoint heights over n × n cells, and their sums along each row and column. */
export function doubleSum(f: Height, n: number) {
  const parts = partition([-REACH, REACH], n)
  const width = (2 * REACH) / n
  // heights[j][i] belongs to column i, which is a part in x, and row j, a part in y.
  const heights = parts.map(row => parts.map(column => f(samplePoint(column), samplePoint(row))))
  const total = (numbers: readonly number[]) => numbers.reduce((sum, z) => sum + z, 0)
  /** The area of each slice y = constant, and of each slice x = constant. */
  const rows = heights.map(row => width * total(row))
  const columns = parts.map((_, i) => width * total(heights.map(row => row[i]!)))
  return {
    parts,
    heights,
    rows,
    columns,
    byRows: width * total(rows),
    byColumns: width * total(columns),
    byBoxes: width * width * total(heights.flat()),
  }
}

export type DoubleSum = ReturnType<typeof doubleSum>

/** Thickness of the slabs, side of the block, and the gap between them and the boxes. */
export const LAYOUT = { slab: 5, block: 8, gap: 4 }

/** The four solids, with z upward. Row j becomes slab j on the right, and
 * column i becomes slab i behind. A slab has the volume of the boxes it
 * replaces, and the block has the volume of them all. */
export function solids({ parts, heights, rows, columns, byRows }: DoubleSum) {
  const { slab, block, gap } = LAYOUT
  const near = REACH + gap
  const over = ([x0, x1]: Pair, [y0, y1]: Pair, z: number): Box => [
    [x0, y0, 0],
    [x1, y1, z],
  ]
  return {
    cells: heights.flatMap((row, j) => row.map((z, i) => over(parts[i]!, parts[j]!, z))),
    rows: rows.map((area, j) => over([near, near + slab], parts[j]!, area / slab)),
    columns: columns.map((area, i) => over(parts[i]!, [near, near + slab], area / slab)),
    block: [over([near, near + block], [near, near + block], byRows / block ** 2)],
  }
}

/** The volume of a box, negative if it hangs below the plane. */
export function signedVolume([[x0, y0, z0], [x1, y1, z1]]: Box) {
  return Math.abs((x1 - x0) * (y1 - y0)) * (z1 - z0)
}
