/** A typed formula such as `a*s + sin(2s)`, as a function of the listed names.
 *
 *     sum     = product (('+' | '-') product)*
 *     product = signed (('*' | '/') signed | power)*      2x means 2*x, and x2 is refused
 *     signed  = '-' signed | power
 *     power   = atom ('^' signed)?                        2^3^2 is 2^(3^2)
 *     atom    = number | name | constant | function '(' sum ')' | '(' sum ')'
 */
export type Formula = ((...values: number[]) => number) & { readonly text: string }

type Evaluate = (values: readonly number[]) => number

const FUNCTIONS: Record<string, (x: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  atan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  exp: Math.exp,
  log: Math.log,
  ln: Math.log,
  sqrt: Math.sqrt,
  abs: Math.abs,
}
const CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E }

export function formula(text: string, names: readonly string[]): Formula {
  const tokens = (text.match(/\d+\.?\d*(?:e[+-]?\d+)?|\.\d+|[a-z]+|\S/gi) ?? []).flatMap(split)
  let position = 0

  function fail(message: string): never {
    throw new RangeError(`${message} in “${text}”`)
  }
  function accept(token: string) {
    if (tokens[position] !== token) return false
    position++
    return true
  }
  /** Read xy as x times y, when x and y are names and xy is nothing. */
  function split(token: string): string[] {
    const known =
      names.includes(token) || Object.hasOwn(FUNCTIONS, token) || Object.hasOwn(CONSTANTS, token)
    const letters = [...token]
    return !known && letters.length > 1 && letters.every(letter => names.includes(letter))
      ? letters
      : [token]
  }
  function sum(): Evaluate {
    let left = product()
    for (;;) {
      const before = left
      if (accept('+')) {
        const right = product()
        left = values => before(values) + right(values)
      } else if (accept('-')) {
        const right = product()
        left = values => before(values) - right(values)
      } else return left
    }
  }
  function product(): Evaluate {
    let left = signed()
    for (;;) {
      const before = left
      if (accept('*')) {
        const right = signed()
        left = values => before(values) * right(values)
      } else if (accept('/')) {
        const right = signed()
        left = values => before(values) / right(values)
      } else if (/^[a-z(]/i.test(tokens[position] ?? '')) {
        const right = power()
        left = values => before(values) * right(values)
      } else return left
    }
  }
  function signed(): Evaluate {
    if (!accept('-')) return power()
    const inner = signed()
    return values => -inner(values)
  }
  function power(): Evaluate {
    const base = atom()
    if (!accept('^')) return base
    const exponent = signed()
    return values => base(values) ** exponent(values)
  }
  function atom(): Evaluate {
    const token = tokens[position++]
    if (token === undefined) return fail('Something is missing')
    if (token === '(') return closed()
    if (/^[\d.]/.test(token)) {
      const number = Number(token)
      return Number.isNaN(number) ? fail(`Unexpected “${token}”`) : () => number
    }
    const index = names.indexOf(token)
    if (index >= 0) return values => values[index]!
    if (Object.hasOwn(FUNCTIONS, token)) {
      const apply = FUNCTIONS[token]!
      if (!accept('(')) return fail(`Write ${token}(…)`)
      const inner = closed()
      return values => apply(inner(values))
    }
    if (Object.hasOwn(CONSTANTS, token)) return () => CONSTANTS[token]!
    return fail(/^[a-z]/i.test(token) ? `Unknown “${token}”` : `Unexpected “${token}”`)
  }
  function closed(): Evaluate {
    const inner = sum()
    return accept(')') ? inner : fail('Missing )')
  }

  const whole = sum()
  if (position < tokens.length) fail(`Unexpected “${tokens[position]}”`)
  return Object.assign((...values: number[]) => whole(values), { text })
}
