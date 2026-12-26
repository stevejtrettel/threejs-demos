/** Something with a value on the page: a control, a state or the answer of a step. */
export interface Known<T> {
  readonly label: string
  /** The value the page shows now. Pending changes are worked out first. */
  readonly value: T
}

/** A value the reader or a button can change. */
export interface Changeable<T> extends Known<T> {
  set(next: T): void
  /** Set the value from the present one. */
  change(rule: (present: T) => T): void
}

/** The values of a list of known things, in order. */
export type Values<I extends readonly Known<any>[]> = {
  readonly [K in keyof I]: I[K] extends Known<infer T> ? T : never
}

const SHORT = 16

/** Equal numbers and words, or short lists of them. Anything else must be the same object. */
export function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  return (
    Array.isArray(a) &&
    Array.isArray(b) &&
    a.length === b.length &&
    a.length <= SHORT &&
    a.every((entry, i) => same(entry, b[i]))
  )
}

/** Where a value contains NaN, such as '.area[3]', or undefined if it does not.
 * This looks through lists and plain objects, four levels down. Infinity can be an honest
 * answer and is allowed here. */
export function findNaN(value: unknown, levels = 4): string | undefined {
  if (typeof value === 'number') return Number.isNaN(value) ? '' : undefined
  if (typeof value !== 'object' || value === null || levels === 0) return undefined
  if (value instanceof Float64Array || value instanceof Float32Array) {
    const i = value.findIndex(Number.isNaN)
    return i < 0 ? undefined : `[${i}]`
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const place = findNaN(value[i], levels - 1)
      if (place !== undefined) return `[${i}]${place}`
    }
    return undefined
  }
  if (Object.getPrototypeOf(value) !== Object.prototype) return undefined
  for (const [name, part] of Object.entries(value)) {
    const place = findNaN(part, levels - 1)
    if (place !== undefined) return `.${name}${place}`
  }
  return undefined
}

/** Pass a value on, unless it contains NaN. */
export function refuseNaN<T>(value: T): T {
  const place = findNaN(value)
  if (place !== undefined)
    throw new RangeError(place ? `the result is NaN at ${place}` : 'the result is NaN')
  return value
}
