/** The colors of a page, for bright and for dark. Everything that differs between the two is here:
 * the page, the charts and what is in space all read it. To change a color, change it here. For
 * another scheme, add another entry. */

export interface Scheme {
  readonly dark: boolean

  // The page
  readonly paper: string
  readonly ink: string
  /** What should stay in the background: small words, axes, muted things. */
  readonly quiet: string
  /** Hairlines and borders. */
  readonly line: string
  /** Buttons that are on, sliders, and the words on them. */
  readonly control: string
  readonly onControl: string
  /** Behind the controls, where they lie over a picture. */
  readonly card: string

  // What is drawn, by its role. Points and outlines are ink, and what is muted is quiet.
  readonly curve: string
  readonly accent: string
  readonly second: string
  readonly surface: string
  /** A surface to see through. */
  readonly glass: string
  readonly body: string
  /** Numbers above and below zero. */
  readonly plus: string
  readonly minus: string

  // The light in space
  readonly exposure: number
  /** How bright the surroundings are, next to those of the bright scheme. */
  readonly room: number
  readonly shadow: { readonly color: string; readonly opacity: number }
}

const bright: Scheme = {
  dark: false,

  paper: '#f7f5f0',
  ink: '#2c2c2c',
  quiet: '#6b6b6b',
  line: '#ddd9d2',
  control: '#3d5a80',
  onControl: '#ffffff',
  card: '#f7f5f0d9',

  curve: '#1f4e8c',
  accent: '#c2410c',
  second: '#0f9bb0',
  surface: '#fffaf0',
  glass: '#8fc6d8', // white would vanish on paper
  body: '#4a78b5',
  plus: '#e0304c',
  minus: '#1f6fd6',

  exposure: 0.82,
  room: 1,
  shadow: { color: '#2a2420', opacity: 0.13 },
}

const dark: Scheme = {
  dark: true,

  paper: '#1e1d1b',
  ink: '#d5d3cf',
  quiet: '#9a9894',
  line: '#383735',
  control: '#7a9abb',
  onControl: '#1e1d1b',
  card: '#1e1d1bcc',

  curve: '#8fb3d9',
  accent: '#f08a4b',
  second: '#4cc3d4',
  surface: '#a39d93',
  glass: '#8fb5c4',
  body: '#7a9fd0',
  plus: '#e0566a',
  minus: '#4d93dd',

  exposure: 0.9,
  room: 0.32 / 0.42,
  shadow: { color: '#000000', opacity: 0.55 },
}

/** The word after ?look= in the address. The first is the usual one. */
export const schemes = { bright, dark } as const
export type SchemeName = keyof typeof schemes
