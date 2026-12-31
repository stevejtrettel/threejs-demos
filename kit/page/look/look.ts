/** The look of the page that is open: its scheme of colors, and how what is in space is lit. */
import type { LookChanges } from 'kit/figure'
import { finish } from 'kit/three'
import { schemes, type Scheme, type SchemeName } from './schemes.ts'

// A test in Node has no address.
const asked = new URLSearchParams(globalThis.location?.search)
const wanted = asked.get('look') ?? ''

/** The colors of this page, to draw with. */
export const palette: Scheme =
  schemes[Object.hasOwn(schemes, wanted) ? (wanted as SchemeName) : 'bright']

/** One thing on a bright page and another on a dark one, for what the scheme does not have. */
export function inScheme<const Choice>(choices: { bright: Choice; dark: Choice }): Choice {
  return palette.dark ? choices.dark : choices.bright
}

/** The color of each role, for flat figures and for space. roles.ts says what they are for. */
export const inks = {
  curve: { color: palette.curve },
  region: { color: palette.curve },
  accent: { color: palette.accent },
  second: { color: palette.second },
  surface: { color: palette.surface },
  body: { color: palette.body },
  point: { color: palette.ink },
  outline: { color: palette.ink },
  label: { color: palette.ink },
  muted: { color: palette.quiet },
  axis: { color: palette.quiet },
  grid: { color: palette.quiet },
  number: { color: palette.quiet },
  background: { color: palette.paper },
} satisfies LookChanges

/** Two ways to light and finish what is in space, until one is chosen. Add ?style=plaster. */
const styles = {
  soft: {
    finish: { roughness: 0.4, clearcoat: 0.3 },
    /** Where the main lamp stands: right, away from the camera and up. */
    lamp: { from: [-2, -1.4, 4], strength: 2.6 },
    rim: 1.3,
    sky: 0.6,
    room: 0.42,
  },
  // One window, low and to the left, so that every hill has a lit side and a dark one.
  plaster: {
    finish: { roughness: 0.95, clearcoat: 0 },
    lamp: { from: [-2.4, -1.6, 1.95], strength: 5 },
    rim: 0.15,
    sky: 0.35,
    room: 0.23,
  },
} as const
export const style = styles[asked.get('style') === 'plaster' ? 'plaster' : 'soft']
Object.assign(finish, style.finish)

/** Give the page its colors, which page.css uses by name, and its fonts. */
export function dress(root: HTMLElement) {
  const { paper, ink, quiet, line, control, onControl, card, accent } = palette
  const names = { paper, ink, quiet, line, control, 'on-control': onControl, card, problem: accent }
  for (const [name, color] of Object.entries(names)) root.style.setProperty(`--${name}`, color)
  root.style.colorScheme = palette.dark ? 'dark' : 'light'
  // A computer may not have these fonts. Without them the page falls back on Georgia.
  const fonts = document.createElement('link')
  fonts.rel = 'stylesheet'
  fonts.href =
    'https://fonts.googleapis.com/css2?family=EB+Garamond:ital,wght@0,400;0,500;1,400&family=IBM+Plex+Sans:wght@400;500&display=swap'
  document.head.append(fonts)
}
