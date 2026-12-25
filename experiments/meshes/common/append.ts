/** A longer copy of a typed array, ending in the extra values. */
export function append<A extends Float64Array | Uint32Array>(values: A, extra: ArrayLike<number>): A {
  const longer = new (values.constructor as new (length: number) => A)(values.length + extra.length)
  longer.set(values)
  longer.set(extra, values.length)
  return longer
}
