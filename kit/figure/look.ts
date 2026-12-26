import type { Mark } from './marks.ts'

/** Everything needed to draw one role. Lengths are in pixels. */
export interface Ink {
  readonly color: string
  /** Width of a curve. */
  readonly width: number
  readonly dash: readonly number[]
  /** Diameter of a point. */
  readonly size: number
  /** Opacity of the inside of a region. */
  readonly fill: number
  readonly opacity: number
  /** Height of the type in a label. */
  readonly font: number
}

export type Look = Readonly<Record<string, Ink>>

const base: Ink = { color: '#1f4e8c', width: 2, dash: [], size: 7, fill: 0.2, opacity: 1, font: 16 }

/** The three strong colors differ in lightness as well as hue, for readers who confuse some hues. */
const plain: Look = {
  curve: base,
  accent: { ...base, color: '#c2410c' },
  second: { ...base, color: '#0f9bb0' },
  region: base,
  point: { ...base, color: '#2a3238' },
  muted: { ...base, color: '#85857f', width: 1.2, size: 3 },
  axis: { ...base, color: '#7d8a94', width: 1 },
  grid: { ...base, color: '#7d8a94', width: 1, opacity: 0.25 },
  label: { ...base, color: '#2a3238' },
  number: { ...base, color: '#5b666e', font: 12 },
  background: { ...base, color: '#f7f5f0' },
}

export type LookChanges = Readonly<Record<string, Partial<Ink>>>

/** The default look with some roles changed or added. A new role starts from 'curve'. */
export function lookWith(changes: LookChanges = {}): Look {
  const look: Record<string, Ink> = { ...plain }
  for (const [role, change] of Object.entries(changes)) {
    look[role] = { ...(plain[role] ?? base), ...change }
  }
  return look
}

const usualRole = { curve: 'curve', region: 'region', points: 'point', label: 'label' }

/** The role's ink, with the mark's own choices on top. */
export function inkFor(mark: Exclude<Mark, { mark: 'field' }>, look: Look): Ink {
  const role = mark.role ?? usualRole[mark.mark]
  const ink = look[role]
  if (!ink)
    throw new RangeError(`Unknown role '${role}'. This look has ${Object.keys(look).join(', ')}.`)
  return { ...ink, ...mark }
}
