/** The style of the page: the paper and ink of Steve's gallery. Add ?look=dark to the address for
 * the dark version. */
import type { LookChanges } from 'kit/figure'
import { finish } from 'kit/three'

export type LookName = 'paper' | 'dark'

// A test in Node has no address.
const asked = new URLSearchParams(globalThis.location?.search)

export const look: LookName = asked.get('look') === 'dark' ? 'dark' : 'paper'

/** Two ways to light and finish what is in space, until one is chosen. Add ?style=plaster. */
const styles = {
  soft: {
    finish: { roughness: 0.4, clearcoat: 0.3 },
    /** Where the main lamp stands: right, away from the camera and up. */
    lamp: { from: [-2, -1.4, 4], strength: 2.6 },
    rim: 1.3,
    sky: 0.6,
    room: look === 'dark' ? 0.32 : 0.42,
  },
  // One window, low and to the left, so that every hill has a lit side and a dark one.
  plaster: {
    finish: { roughness: 0.95, clearcoat: 0 },
    lamp: { from: [-2.4, -1.6, 1.95], strength: 5 },
    rim: 0.15,
    sky: 0.35,
    room: look === 'dark' ? 0.176 : 0.23,
  },
} as const
export const style = styles[asked.get('style') === 'plaster' ? 'plaster' : 'soft']
Object.assign(finish, style.finish)

const palettes = {
  paper: {
    paper: '#f7f5f0',
    ink: '#2c2c2c',
    /** For what should stay in the background. */
    quiet: '#6b6b6b',
    accent: '#3d5a80',
    /** Hairlines and borders. */
    line: '#ddd9d2',
    /** Numbers above and below zero. */
    plus: '#e0304c',
    minus: '#1f6fd6',
  },
  dark: {
    paper: '#1e1d1b',
    ink: '#d5d3cf',
    quiet: '#9a9894',
    accent: '#7a9abb',
    line: '#383735',
    plus: '#e0566a',
    minus: '#4d93dd',
  },
} as const

/** The colors of the page, to draw with. */
export const palette = palettes[look]

/** The color of each role, for flat figures and for space. roles.ts says what they are for. */
export const inks: LookChanges = {
  curve: { color: look === 'dark' ? '#8fb3d9' : '#1f4e8c' },
  region: { color: look === 'dark' ? '#8fb3d9' : '#1f4e8c' },
  accent: { color: look === 'dark' ? '#f08a4b' : '#c2410c' },
  second: { color: look === 'dark' ? '#4cc3d4' : '#0f9bb0' },
  point: { color: palette.ink },
  outline: { color: palette.ink },
  surface: { color: look === 'dark' ? '#a39d93' : '#fffaf0' },
  /** A surface to see through. White would vanish on paper. */
  glass: { color: look === 'dark' ? '#8fb5c4' : '#8fc6d8' },
  body: { color: look === 'dark' ? '#7a9fd0' : '#4a78b5' },
  label: { color: palette.ink },
  muted: { color: palette.quiet },
  axis: { color: palette.quiet },
  grid: { color: palette.quiet },
  number: { color: palette.quiet },
  background: { color: palette.paper },
}

/** Fonts that a computer may not have. Without them the page falls back on Georgia. */
export function dress(root: HTMLElement) {
  root.dataset.look = look
  const fonts = document.createElement('link')
  fonts.rel = 'stylesheet'
  fonts.href =
    'https://fonts.googleapis.com/css2?family=EB+Garamond:ital,wght@0,400;0,500;1,400&family=IBM+Plex+Sans:wght@400;500&display=swap'
  document.head.append(fonts)
}
