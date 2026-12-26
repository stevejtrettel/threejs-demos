/** How a calculation ended.
 * - `complete`: it did what was asked, under its stated assumptions.
 * - `partial`: it stopped on the way. What it holds is good as far as it goes.
 * - `failed`: there is no answer. Anything it holds is only for diagnosis.
 *
 * Bad input is not an outcome. It throws. */
export type Outcome<Reason = string> =
  | { readonly kind: 'complete'; readonly reason?: undefined }
  | { readonly kind: 'partial' | 'failed'; readonly reason: Reason }

export const complete: { readonly kind: 'complete'; readonly reason?: undefined } = {
  kind: 'complete',
}

export function failed<const R>(reason: R) {
  return { kind: 'failed' as const, reason }
}

type Answer<T> = T extends { readonly kind: 'complete' }
  ? T extends { readonly solution: infer S }
    ? S
    : 'trajectory' extends keyof T
      ? T & { readonly trajectory: NonNullable<T['trajectory']> }
      : T
  : never

/** The answer of a complete calculation: its `solution`, or the run itself if it
 * has no separate one. Any other throws, with the run as the cause of the error. */
export function requireComplete<T extends Outcome<unknown>>(run: T): Answer<T> {
  if (run.kind !== 'complete') {
    throw new Error('Incomplete calculation: ' + String(run.reason), { cause: run })
  }
  return ('solution' in run ? run.solution : run) as Answer<T>
}
