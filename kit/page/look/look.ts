/** The style of the page: the paper and ink of Steve's gallery. Add ?look=dark to the address for
 * the dark version. */
import type { LookChanges } from 'kit/figure'

export type LookName = 'paper' | 'dark'

export const look: LookName =
  new URLSearchParams(location.search).get('look') === 'dark' ? 'dark' : 'paper'

const palettes = {
  paper: {
    paper: '#f7f5f0',
    ink: '#2c2c2c',
    /** For what should stay in the background. */
    quiet: '#6b6b6b',
    accent: '#3d5a80',
    /** Hairlines and borders. */
    line: '#ddd9d2',
  },
  dark: {
    paper: '#1e1d1b',
    ink: '#d5d3cf',
    quiet: '#9a9894',
    accent: '#7a9abb',
    line: '#383735',
  },
} as const

/** The colors of the page, to draw with. */
export const palette = palettes[look]

/** The roles of kit/figure in these colors. */
export const inks: LookChanges = {
  curve: { color: look === 'dark' ? '#8fb3d9' : '#1f4e8c' },
  region: { color: look === 'dark' ? '#8fb3d9' : '#1f4e8c' },
  accent: { color: look === 'dark' ? '#f08a4b' : '#c2410c' },
  second: { color: look === 'dark' ? '#4cc3d4' : '#0f9bb0' },
  point: { color: palette.ink },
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
