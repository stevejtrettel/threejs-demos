import { lookWith, type Look, type LookChanges } from './look.ts'
import { labelShapes, placeLabels, type PlacedLabel } from './labels.ts'
import { resolve, type Drawing, type Mark } from './marks.ts'
import { decimal, isFinitePair, shapeOf, type Shape } from './shapes.ts'
import { escapeXML } from './text.ts'
import {
  makeWindow,
  NARROW,
  WIDE,
  type Margin,
  type Pair,
  type View,
  type Window,
  type WindowOptions,
} from './window.ts'

/** A drawing worked out for one window. The page and the saved file are both written from it. */
export interface Picture {
  readonly window: Window
  readonly marks: readonly Mark[]
  /** One for each mark, cut off at the window. A label has none here. */
  readonly shapes: readonly (Shape | undefined)[]
  readonly labels: readonly PlacedLabel[]
  readonly words: readonly Shape[]
  /** What could not be drawn, in words for the reader. */
  readonly problems: readonly string[]
}

/** The picture of a drawing, with a margin for numbers on the axes only if it has any. */
export function composeIn(
  drawing: Drawing,
  windowWith: (margin: Margin) => Window,
  look: Look,
  previous?: Picture,
): Picture {
  // Whether there are numbers is known only once the drawing is worked out, so
  // start from what the last picture needed.
  const margin = previous?.window.margin ?? WIDE
  const picture = compose(drawing, windowWith(margin), look, previous)
  const numbered = picture.marks.some(mark => mark.mark === 'label' && mark.role === 'number')
  if (numbered === (margin === WIDE)) return picture
  return compose(drawing, windowWith(numbered ? WIDE : NARROW), look)
}

/** `previous` saves work: a mark that is the same object, in the same window, keeps its shape. */
export function compose(drawing: Drawing, window: Window, look: Look, previous?: Picture): Picture {
  const marks = resolve(drawing, window)
  const shapes = marks.map((mark, i) => {
    if (mark.mark === 'label') return
    if (previous?.window === window && previous.marks[i] === mark) return previous.shapes[i]
    return shapeOf(mark, window, look)
  })
  const { placed, crowded, cut } = placeLabels(marks, window, look, previous?.labels)
  const problems = [
    ...marks.flatMap(mark => ('note' in mark && mark.note ? [mark.note] : [])),
    ...marks.flatMap(mark => undrawable(mark, window)),
    ...crowded.map(({ text }) => `No room for the label ${text}`),
    ...cut.map(({ text }) => `The label ${text} runs off the picture`),
  ]
  return {
    window,
    marks,
    shapes,
    labels: placed,
    problems: [...new Set(problems)],
    words: placed.flatMap(label => labelShapes(label, look)),
  }
}

/** Coordinates that are NaN or infinite, or not positive on a logarithmic axis. */
function undrawable(mark: Mark, window: Window): string[] {
  const bad = coordinatesOf(mark).filter(point => !isFinitePair(window.toPixel(point)))
  if (!bad.length) return []
  const [x, y] = bad[0]!
  const kind = {
    curve: 'curve',
    region: 'region',
    points: 'set of points',
    label: 'label',
    field: 'field',
  }[mark.mark]
  const others = bad.length > 1 ? ` and ${bad.length - 1} more` : ''
  return [`A ${kind} has a point that cannot be drawn: (${x}, ${y})${others}`]
}

function coordinatesOf(mark: Mark): readonly Pair[] {
  switch (mark.mark) {
    case 'curve':
      return mark.strokes.flat()
    case 'region':
      return mark.loops.flat()
    case 'points':
      return mark.points
    case 'label':
      return [mark.at]
    case 'field':
      return []
  }
}

/** Inside the SVG: the background, the marks cut off at the window, and the words. */
export function layers(picture: Picture, look: Look) {
  const { width, height } = outerSize(picture.window)
  const { left, top } = picture.window.margin
  const background: Shape = {
    tag: 'rect',
    attributes: {
      x: String(-left),
      y: String(-top),
      width: decimal(width),
      height: decimal(height),
      fill: look.background!.color,
    },
  }
  return {
    background,
    body: picture.shapes.filter(shape => shape !== undefined),
    words: picture.words,
  }
}

export function outerSize({ width, height, margin }: Window) {
  const { left, top, right, bottom } = margin
  return { width: width + left + right, height: height + top + bottom }
}

/** The window left inside a picture of this size. */
export function windowIn(
  width: number,
  height: number,
  view: View,
  options: WindowOptions,
  margin: Margin,
): Window {
  const { left, top, right, bottom } = margin
  return makeWindow(view, width - left - right, height - top - bottom, options, margin)
}

export interface RenderOptions extends View, WindowOptions {
  /** Size of the whole picture in pixels, with its margins. */
  width?: number
  height?: number
  look?: LookChanges
}

/** An SVG document, made without a browser. Look at `problems` before using the picture. */
export function render(
  drawing: Drawing,
  options: RenderOptions,
): { svg: string; problems: readonly string[] } {
  const { width = 640, height = 420, look: changes, ...rest } = options
  const look = lookWith(changes)
  const picture = composeIn(drawing, margin => windowIn(width, height, rest, rest, margin), look)
  return { svg: toSVG(picture, look), problems: picture.problems }
}

export function toSVG(picture: Picture, look: Look): string {
  const { width, height } = outerSize(picture.window)
  const { background, body, words } = layers(picture, look)
  const { left, top } = picture.window.margin
  // An inner svg element cuts off what lies outside it, and needs no id that could clash on a page.
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${decimal(width)}" height="${decimal(height)}" viewBox="${-left} ${-top} ${decimal(width)} ${decimal(height)}">`,
    markup(background),
    `<svg width="${decimal(picture.window.width)}" height="${decimal(picture.window.height)}">`,
    ...body.map(markup),
    '</svg>',
    ...words.map(markup),
    '</svg>',
    '',
  ].join('\n')
}

function markup({ tag, attributes, content = '' }: Shape): string {
  const list = Object.entries(attributes)
    .map(([name, value]) => ` ${name}="${escapeXML(value)}"`)
    .join('')
  return `<${tag}${list}>${content}</${tag}>`
}
