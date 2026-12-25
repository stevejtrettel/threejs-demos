import { makeHistory, type Edit, type HistoryOptions } from './history.ts'
import { control, isSource, state, step, valuesOf, type Node, type Result, type Source } from './nodes.ts'
import { refuseNaN, same, type Changeable, type Known, type Values } from './values.ts'

/** Why the page is not showing what was asked for. */
export interface Problem {
  /** The step, state or control that failed. */
  readonly label: string
  readonly message: string
  readonly error: unknown
}

/** A state moving by itself. */
export interface Motion {
  readonly label: string
  readonly running: boolean
  start(): void
  stop(): void
  /** Move by dt now, whether or not it is running. */
  advance(dt: number): void
}

/** The reader's hold on one value, from the press to the release. */
export interface Hold<T> {
  move(rule: (present: T) => T): void
  release(): void
}

export interface StateOptions<T, I extends readonly Known<any>[]> {
  /** What survives when a listed input changes. `now` and `before` are the lists of inputs.
   * Without this the state starts again. */
  carry?(old: T, now: Values<I>, before: Values<I>): T
}

interface MotionNode {
  readonly label: string
  readonly state: Source
  readonly inputs: readonly Node[]
  readonly rule: (state: any, dt: number, ...inputs: any[]) => unknown
  running: boolean
}

export type Model = ReturnType<typeof makeModel>

/** Controls, states and steps, kept in agreement.
 *
 * **The whole page changes, or none of it does.** `settle` works out every step for the values that
 * are wanted and only then puts any of them on the page. If one fails, all of them keep showing the
 * last wanted values that worked. Steps run in the order in which they were written.
 *
 * `wake` is called when there is something to settle. */
export function makeModel(options: HistoryOptions, wake: () => void) {
  const nodes: Node[] = []
  const motions: MotionNode[] = []
  const nodeOf = new Map<Known<any>, Node>()
  const held = new Set<Source>()
  const history = makeHistory(options, source => {
    for (const motion of motions) if (motion.state === source) motion.running = false
  })
  let dirty = false
  /** The edit that changes join while its function runs. */
  let open: Edit | undefined
  /** The rule being worked out. It may not read or change anything it did not list. */
  let working: string | undefined
  /** The wanted values do not work. */
  let failure: Problem | undefined
  /** Something was tried and taken back. */
  let refusal: Problem | undefined

  function changed() {
    dirty = true
    wake()
  }
  function problem(label: string, error: unknown): Problem {
    return { label, message: error instanceof Error ? error.message : String(error), error }
  }

  // Working out the page

  /** Bring the whole page to the wanted values, or leave all of it where it was. */
  function settle() {
    if (!dirty || working !== undefined) return
    dirty = false
    const results = new Map<Node, Result>()
    const drawn: Node[] = []
    const cleanup: (() => void)[] = []
    const draw = (node: Node, value: unknown) => {
      const clean = node.apply!(value)
      if (clean) cleanup.push(clean)
    }
    try {
      for (const node of nodes) {
        working = node.label
        const latest = (others: readonly Node[]) => valuesOf(others.map(other => results.get(other) ?? other.shown))
        const result = node.next(latest(node.inputs), latest(node.sources))
        if (result !== node.shown) results.set(node, result)
      }
      for (const [node, { value }] of results) {
        if (!node.apply || (node.shown && node.shown.value === value)) continue
        working = node.label
        drawn.push(node)
        draw(node, value)
      }
    } catch (error) {
      failure = problem(working!, error)
      // Each of these worked before, so drawing it again is safe. What the new drawing
      // meant to clean up is needed again.
      cleanup.length = 0
      for (const node of drawn) draw(node, node.shown ? node.shown.value : node.blank)
      cleanup.forEach(clean => clean())
      working = undefined
      return
    }
    working = undefined
    failure = undefined
    cleanup.forEach(clean => clean())
    noteFollowers(results)
    for (const [node, result] of results) {
      node.shown = result
      if (isSource(node)) node.wanted = result
    }
  }
  /** Tell the history about states that changed because their inputs did. */
  function noteFollowers(results: ReadonlyMap<Node, Result>) {
    for (const [node, result] of results) {
      if (!isSource(node) || !node.wanted || node.wanted.value === result.value) continue
      const causes = node.sources.filter(source => results.has(source))
      history.followed(node, node.wanted, causes)
    }
  }
  function pending(node: Node) {
    return !node.shown || [node, ...node.sources].some(other => isSource(other) && other.wanted !== other.shown)
  }
  function read(node: Node) {
    if (working !== undefined) throw new Error(`it reads “${node.label}”, which is not in its list`)
    if (pending(node)) settle()
    if (!node.shown) throw new Error(`“${node.label}” has no value yet${reason()}`)
    return node.shown.value
  }
  function reason() {
    return failure ? `. ${failure.label}: ${failure.message}` : ''
  }

  // Changing values

  /** Let a state follow its inputs before it is changed itself. */
  function ready(source: Source) {
    if (pending(source)) settle()
    if (!source.wanted) throw new Error(`“${source.label}” has not started${reason()}`)
  }
  function put(source: Source, value: unknown) {
    const wanted = source.wanted!
    const next = refuseNaN(source.fit(value))
    if (same(next, wanted.value)) return
    source.wanted = { ...wanted, value: next }
    changed()
  }
  /** Run a function whose changes belong to an edit. */
  function within(edit: Edit, run: () => void) {
    const outer = open
    open = edit
    try { run() } finally { open = outer }
  }
  /** Close an edit. Controls keep what was asked for, even if it fails. A state has nothing on the
   * page to show that with, so it goes back to what the page shows. */
  function close(edit: Edit) {
    settle()
    const states = [...edit.keys()].filter(source => source.kind === 'state')
    if (failure && states.length) {
      const why = failure
      for (const state of states) state.wanted = state.shown
      changed()
      settle()
      if (!failure) refusal = why
      // Otherwise a control is to blame, and the edit has done nothing.
      else for (const state of states) state.wanted = edit.get(state)
    }
    history.finish(edit)
    wake()
  }
  /** Changes that belong together: one undo for all of them. */
  function edit(label: string, run: () => void) {
    if (open) return run()
    const edit: Edit = new Map()
    refusal = undefined
    try {
      within(edit, run)
    } catch (error) {
      for (const [source, before] of edit) source.wanted = before
      refusal = problem(label, error)
      changed()
      throw error
    }
    close(edit)
  }
  function changeSource(source: Source, rule: (present: any) => unknown) {
    if (working !== undefined) throw new Error(`it changes “${source.label}”. Only the reader, a button or a motion may do that`)
    edit(source.label, () => {
      if (source.kind === 'state') ready(source)
      history.touch(open!, source)
      put(source, rule(source.wanted!.value))
    })
  }
  function hold<T>(value: Changeable<T>): Hold<T> {
    const source = sourceOf(value)
    if (held.has(source)) throw new Error(`“${source.label}” is already held`)
    ready(source)
    const edit: Edit = new Map()
    held.add(source)
    refusal = undefined
    history.touch(edit, source)
    return {
      move(rule) {
        try {
          if (source.kind === 'state' && source.sources.some(pending)) settle()
          within(edit, () => put(source, rule(source.wanted!.value as T)))
          refusal = undefined
        } catch (error) {
          refusal = problem(source.label, error)
          wake()
        }
      },
      release() {
        if (!held.delete(source)) return
        close(edit)
      },
    }
  }

  // Moving by itself

  /** Move some states by dt. If the page cannot follow, they stop where it last worked. */
  function advance(moving: readonly MotionNode[], dt: number) {
    if (failure || moving.some(motion => pending(motion.state) || motion.inputs.some(pending))) settle()
    if (failure) return       // time waits until the page works again
    const before = new Map(moving.map(motion => [motion.state, motion.state.wanted!]))
    let why: Problem | undefined
    try {
      for (const motion of moving) {
        working = motion.label
        put(motion.state, motion.rule(motion.state.wanted!.value, dt, ...valuesOf(motion.inputs.map(input => input.shown))))
      }
    } catch (error) {
      why = problem(working!, error)
    }
    working = undefined
    if (!why) {
      settle()
      why = failure
    }
    if (!why) {
      for (const [source, start] of before) history.moved(source, start)
      return
    }
    for (const [source, start] of before) source.wanted = start
    changed()
    settle()
    if (failure) return       // a control is to blame, not the motion
    refusal = why
    for (const motion of moving) stop(motion)
  }
  function stop(motion: MotionNode) {
    if (!motion.running) return
    motion.running = false
    history.stopRun(motion.state)
    wake()
  }

  // What an author writes

  function known<T>(node: Node): Known<T> {
    const result = {
      label: node.label,
      get value() { return read(node) as T },
    }
    nodeOf.set(result, node)
    return result
  }
  function changeable<T>(source: Source): Changeable<T> {
    const result: Changeable<T> = {
      label: source.label,
      get value() { return read(source) as T },
      set: next => changeSource(source, () => next),
      change: rule => changeSource(source, rule),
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
    if (!isSource(node)) throw new TypeError(`“${value.label}” is worked out by a step, so it cannot be changed`)
    return node
  }
  function add<N extends Node>(node: N): N {
    nodes.push(node)
    changed()
    return node
  }

  return {
    /** A value set from outside. `fit` returns the value to use, or throws. */
    control<T>(label: string, value: T, fit: (value: T) => T = value => value): Changeable<T> {
      return changeable(add(control(label, value, fit as Source['fit'])))
    },
    /** A value worked out from the listed ones. */
    step<const I extends readonly Known<any>[], T>(label: string, inputs: I, rule: (...inputs: Values<I>) => T): Known<T> {
      return known(add(step(label, inputs.map(find), rule as (...inputs: any[]) => T)))
    },
    /** A value with a past: dragged, moved by a button, or moving by itself. */
    state<const I extends readonly Known<any>[], T>(label: string, inputs: I, start: (...inputs: Values<I>) => T, { carry }: StateOptions<NoInfer<T>, I> = {}): Changeable<T> {
      return changeable(add(state(label, inputs.map(find), start as (...inputs: any[]) => T, carry)))
    },
    /** A step whose answer is put on the page. `apply` may return something to clean up. It is
     * called again with the earlier answer if the page has to go back. */
    drawing<const I extends readonly Known<any>[], T>(label: string, inputs: I, rule: (...inputs: Values<I>) => T, blank: T, apply: (value: T) => (() => void) | void) {
      add(step(label, inputs.map(find), rule as (...inputs: any[]) => T, { blank, apply: apply as Node['apply'] & {} }))
    },
    /** Let a state move by itself. */
    motion<S, const I extends readonly Known<any>[]>(label: string, moved: Changeable<S>, inputs: I,
      rule: (state: S, dt: number, ...inputs: Values<I>) => NoInfer<S>, { running = true }: { running?: boolean } = {}): Motion {
      const motion: MotionNode = { label, state: sourceOf(moved), inputs: inputs.map(find), rule: rule as MotionNode['rule'], running }
      motions.push(motion)
      wake()
      return {
        label,
        get running() { return motion.running },
        start() {
          if (motion.running) return
          ready(motion.state)
          refusal = undefined
          history.startRun(motion.state)
          motion.running = true
          wake()
        },
        stop: () => stop(motion),
        advance: dt => advance([motion], dt),
      }
    },
    /** Test a value whenever it changes, whatever changed it. Throw to refuse it. */
    test<T>(value: Changeable<T>, test: (value: T) => void) {
      sourceOf(value).tests.push(test as (value: unknown) => void)
    },
    /** What has been asked for, for a control to show. */
    asked: <T>(value: Changeable<T>) => sourceOf(value).wanted?.value as T | undefined,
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
      throw new RangeError(`${found.length ? 'Several values are' : 'Nothing is'} called “${label}”. There are ${all.map(value => value.label).join(', ')}`)
    },
    settle, edit, hold,
    /** Let everything that is running and not held move by dt. */
    tick(dt: number) {
      const moving = motions.filter(motion => motion.running && !held.has(motion.state))
      if (moving.length) advance(moving, dt)
      else settle()
    },
    get running() { return motions.some(motion => motion.running) },
    undo: () => travel(history.undo),
    redo: () => travel(history.redo),
    get canUndo() { return history.canUndo },
    get canRedo() { return history.canRedo },
    /** The wanted values do not work, so the page shows earlier ones. */
    get failure() { return failure },
    get problem() { return failure ?? refusal },
  }

  function travel(move: () => boolean) {
    if (held.size || !move()) return false
    refusal = undefined
    changed()
    settle()
    return true
  }
}
