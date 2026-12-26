/** Letters at one height and in one slant. */
interface Run {
  readonly text: string
  readonly level: 'line' | 'up' | 'down'
  readonly italic: boolean
}

const SCRIPT = 0.7 // size of a subscript or superscript
const RISE = { line: 0, up: -0.38, down: 0.22 } // in units of the full size, downward

/** Read x_1, x_{12} and e^{-t}. Single letters are italic. Words and numbers are upright. */
function runs(source: string): Run[] {
  const result: Run[] = []
  function add(source: string, level: Run['level']) {
    // A hyphen in front of a term is a minus sign. One inside a word is not.
    const text = source.replace(/(^|[\s(=,])-/g, '$1−')
    for (const piece of text.match(/\p{L}+|[^\p{L}]+/gu) ?? []) {
      result.push({ text: piece, level, italic: /^[a-zA-Zα-ω]$/.test(piece) })
    }
  }
  for (const [whole, sign, braced, single] of source.matchAll(
    /([_^])(?:\{([^}]*)\}|(.))|[^_^]+|[_^]/gsu,
  )) {
    if (sign) add(braced ?? single!, sign === '^' ? 'up' : 'down')
    else add(whole, 'line')
  }
  return result
}

/** An estimate in pixels. A script has no font to measure, and the page must place labels the same way. */
export function textWidth(source: string, size: number): number {
  return runs(source).reduce((sum, run) => {
    const letters = [...run.text].reduce((total, letter) => total + letterWidth(letter), 0)
    return sum + letters * size * (run.level === 'line' ? 1 : SCRIPT)
  }, 0)
}

function letterWidth(letter: string) {
  if (/[il.,;:|'()\s/·]/.test(letter)) return 0.3
  if (/[mwMW]/.test(letter)) return 0.8
  return /[A-ZΑ-Ω=+−]/.test(letter) ? 0.65 : 0.5
}

/** The contents of an SVG text element. */
export function textMarkup(source: string): string {
  let level = 0
  return runs(source)
    .map(run => {
      const size = run.level === 'line' ? 1 : SCRIPT
      const shift = (RISE[run.level] - level) / size
      level = RISE[run.level]
      const attributes = [
        shift ? ` dy="${+shift.toFixed(3)}em"` : '',
        size === 1 ? '' : ` font-size="${100 * size}%"`,
        run.italic ? ' font-style="italic"' : '',
      ].join('')
      return `<tspan${attributes}>${escapeXML(run.text)}</tspan>`
    })
    .join('')
}

export function escapeXML(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
}
