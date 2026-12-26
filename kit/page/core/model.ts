import { makeEngine, type Hold, type MotionNode } from './engine.ts'
import { control, isSource, state, step, type Node, type Source } from './nodes.ts'
import { same, type Changeable, type Known, type Values } from './values.ts'

/** A state moving by itself. */
export interface Motion {
  readonly label: string
  readonly running: boolean
  start(): void
  stop(): void
  /** Move by dt now, whether or not it is running. */
  advance(dt: number): void
}

export interface StateOptions<T, I extends readonly Known<any>[]> {
  /** What survives when a listed input changes. `now` and `before` are the lists of inputs.
   * Without this the state starts again. */
  carry?(old: T, now: Values<I>, before: Values<I>): T
}

export type Model = ReturnType<typeof makeModel>

/** The values of a page, as an author writes them. The engine keeps them in agreement. */
export function makeModel(wake: () => void) {
  const engine = makeEngine(wake)
  const nodeOf = new Map<Known<any>, Node>()

  function known<T>(node: Node): Known<T> {
    const result = {
      label: node.label,
      get value() {
        return engine.read(node) as T
      },
    }
    nodeOf.set(result, node)
    return result
  }
  function changeable<T>(source: Source): Changeable<T> {
    const result: Changeable<T> = {
      label: source.label,
      get value() {
        return engine.read(source) as T
      },
      set: next => engine.change(source, () => next),
      change: rule => engine.change(source, rule),
    }
    nodeOf.set(result, source)
    return result
  }
  function find(value: Known<any>): Node {
    const node = nodeOf.get(value)
    if (!node) throw new TypeError(`“${value?.label ?? value}” is not a value of this page`)
    return node
  }
  function sourceOf(value: Known<any>): Source {
    const node = find(value)
    if (!isSource(node))
      throw new TypeError(`“${value.label}” is worked out by a step, so it cannot be changed`)
    return node
  }

  // Everything else about a page is the engine's own.
  return Object.assign(engine, {
    /** A value set from outside. `fit` returns the value to use, or throws. */
    control<T>(label: string, value: T, fit: (value: T) => T = value => value): Changeable<T> {
      return changeable(engine.add(control(label, value, fit as Source['fit'])))
    },
    /** A value worked out from the listed ones. */
    step<const I extends readonly Known<any>[], T>(
      label: string,
      inputs: I,
      rule: (...inputs: Values<I>) => T,
    ): Known<T> {
      return known(engine.add(step(label, inputs.map(find), rule as (...inputs: any[]) => T)))
    },
    /** A value with a past: dragged, moved by a button, or moving by itself. */
    state<const I extends readonly Known<any>[], T>(
      label: string,
      inputs: I,
      start: (...inputs: Values<I>) => T,
      { carry }: StateOptions<NoInfer<T>, I> = {},
    ): Changeable<T> {
      return changeable(
        engine.add(state(label, inputs.map(find), start as (...inputs: any[]) => T, carry)),
      )
    },
    /** A step whose answer is put on the page. `apply` may return something to clean up. It is
     * called again with the earlier answer if the page has to go back. */
    drawing<const I extends readonly Known<any>[], T>(
      label: string,
      inputs: I,
      rule: (...inputs: Values<I>) => T,
      blank: T,
      apply: (value: T) => (() => void) | void,
    ) {
      engine.add(
        step(label, inputs.map(find), rule as (...inputs: any[]) => T, {
          blank,
          apply: apply as Node['apply'] & {},
        }),
      )
    },
    /** Let a state move by itself. */
    motion<S, const I extends readonly Known<any>[]>(
      label: string,
      moved: Changeable<S>,
      inputs: I,
      rule: (state: S, dt: number, ...inputs: Values<I>) => NoInfer<S>,
      { running = true }: { running?: boolean } = {},
    ): Motion {
      const motion = engine.addMotion({
        label,
        state: sourceOf(moved),
        inputs: inputs.map(find),
        rule: rule as MotionNode['rule'],
        running,
        runsAtFirst: running,
      })
      return {
        label,
        get running() {
          return motion.running
        },
        start: () => engine.start(motion),
        stop: () => engine.stop(motion),
        advance: dt => engine.advance([motion], dt),
      }
    },
    /** Test a value whenever it changes, whatever changed it. Throw to refuse it. */
    test<T>(value: Changeable<T>, test: (value: T) => void) {
      sourceOf(value).tests.push(test as (value: unknown) => void)
    },
    /** What has been asked for, for a control to show. */
    asked: <T>(value: Changeable<T>) => sourceOf(value).wanted?.value as T | undefined,
    isControl: (value: Changeable<any>) => sourceOf(value).kind === 'control',
    /** Whether the page shows what has been asked for. */
    met(value: Changeable<any>) {
      const { wanted, shown } = sourceOf(value)
      return wanted === shown || (!!shown && same(wanted?.value, shown.value))
    },
    /** A value by its label. */
    find(label: string): Known<any> {
      const all = [...nodeOf.keys()]
      const found = all.filter(value => value.label === label)
      if (found.length === 1) return found[0]!
      throw new RangeError(
        `${found.length ? 'Several values are' : 'Nothing is'} called “${label}”. There are ${all.map(value => value.label).join(', ')}`,
      )
    },
    /** Take hold of a value, as a drag does. */
    take: <T>(value: Changeable<T>): Hold<T> => engine.hold(sourceOf(value)),
  })
}
