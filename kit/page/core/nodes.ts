import { refuseNaN, same } from './values.ts'

/** A value together with what it was worked out from. Never changed once made. */
export interface Result {
  readonly value: unknown
  /** The listed inputs, in order. */
  readonly inputs: readonly unknown[]
  /** Every control and state further up, in order. Equal sources mean equal inputs,
   * even when a step in between has made its answer afresh. */
  readonly sources: readonly unknown[]
}

export interface Node {
  readonly label: string
  readonly inputs: readonly Node[]
  /** The controls and states this depends on, however indirectly. */
  readonly sources: readonly Source[]
  /** What the page shows. Undefined until the page has worked once. */
  shown: Result | undefined
  /** The result for new inputs, or `shown` itself if nothing changed. */
  next(inputs: readonly unknown[], sources: readonly unknown[]): Result
  /** Put a value on the page. Returns what to clean up once the whole page has succeeded. */
  readonly apply?: (value: unknown) => (() => void) | void
  /** What apply receives to clear the page again. */
  readonly blank?: unknown
}

/** A control or a state: a value that can be changed from outside. */
export interface Source extends Node {
  readonly kind: 'control' | 'state'
  /** What has been asked for. The same object as `shown` once the page has followed. */
  wanted: Result | undefined
  /** Go back to the first value. A state starts again, and has no value until the page settles. */
  restart(): void
  /** Put a new value within the limits, or throw. */
  readonly fit: (value: unknown) => unknown
  /** Tests that a value must pass, however it came about. */
  readonly tests: ((value: unknown) => void)[]
}

type Rule = (...inputs: any[]) => unknown
type Carry = (old: any, now: any, before: any) => unknown

const NOTHING: readonly never[] = []

export function control(label: string, value: unknown, fit: Source['fit']): Source {
  const first: Result = { value: refuseNaN(fit(value)), inputs: NOTHING, sources: NOTHING }
  const source: Source = {
    kind: 'control',
    label,
    fit,
    tests: [],
    inputs: NOTHING,
    sources: NOTHING,
    shown: undefined,
    wanted: first,
    next: () => source.wanted!,
    restart() {
      source.wanted = first
    },
  }
  return source
}

export function step(
  label: string,
  inputs: readonly Node[],
  rule: Rule,
  drawing: Pick<Node, 'apply' | 'blank'> = {},
): Node {
  const node: Node = {
    ...drawing,
    label,
    inputs,
    sources: sourcesOf(inputs),
    shown: undefined,
    next(now, sources) {
      const { shown } = node
      if (shown && unchanged(now, shown.inputs)) return shown
      const value = refuseNaN(rule(...now))
      if (value instanceof Promise)
        throw new TypeError('its answer comes later, and a step must answer at once')
      // An equal answer keeps the old object, so that later steps can rest.
      return {
        value: shown && same(value, shown.value) ? shown.value : value,
        inputs: now,
        sources,
      }
    },
  }
  return node
}

export function state(label: string, inputs: readonly Node[], start: Rule, carry?: Carry): Source {
  const source: Source = {
    kind: 'state',
    label,
    inputs,
    sources: sourcesOf(inputs),
    tests: [],
    shown: undefined,
    wanted: undefined,
    fit: value => value,
    restart() {
      source.wanted = undefined
    },
    next(now, sources) {
      const { shown, wanted } = source
      if (
        wanted &&
        wanted === shown &&
        unchanged(sources, wanted.sources) &&
        unchanged(now, wanted.inputs)
      )
        return shown
      const survives =
        wanted && (unchanged(sources, wanted.sources) || unchanged(now, wanted.inputs))
      const value = survives
        ? wanted.value
        : wanted && carry
          ? carry(wanted.value, now, wanted.inputs)
          : start(...now)
      for (const test of source.tests) test(value)
      return { value: refuseNaN(value), inputs: now, sources }
    },
  }
  return source
}

export const isSource = (node: Node): node is Source => 'wanted' in node

export const valuesOf = (results: readonly (Result | undefined)[]) =>
  results.map(result => result?.value)

function unchanged(now: readonly unknown[], before: readonly unknown[]) {
  return now.every((value, i) => Object.is(value, before[i]))
}

function sourcesOf(inputs: readonly Node[]): Source[] {
  return [
    ...new Set(
      inputs.flatMap(input => (isSource(input) ? [...input.sources, input] : input.sources)),
    ),
  ]
}
