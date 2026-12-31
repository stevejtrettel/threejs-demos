import { makeHistory, newEdit, type Edit } from './history.ts'
import { isSource, valuesOf, type Node, type Result, type Source } from './nodes.ts'
import { problem, workOut, type Problem } from './settle.ts'
import { refuseNaN, same } from './values.ts'

/** A rule that moves a state by itself. */
export interface MotionNode {
  readonly label: string
  readonly state: Source
  readonly inputs: readonly Node[]
  readonly rule: (state: any, dt: number, ...inputs: any[]) => unknown
  /** Whether it runs when the page opens. */
  readonly runsAtFirst: boolean
  running: boolean
}

/** The reader's hold on one value, from the press to the release. */
export interface Hold<T> {
  move(rule: (present: T) => T): void
  release(): void
}

/** Keeps the nodes of a page in agreement while things change.
 *
 * **The whole page changes, or none of it does.** Every change goes to the wanted value of a control
 * or a state. `settle` works out every node for the wanted values, and only if all of them succeed
 * does the page show any. Otherwise it keeps the last wanted values that worked.
 *
 * `wake` is called when there is something to settle. */
export function makeEngine(wake: () => void) {
  const nodes: Node[] = []
  const motions: MotionNode[] = []
  /** What the reader is holding, each with the edit that its hold will make. */
  const held = new Map<Source, Edit>()
  const history = makeHistory(source => {
    for (const motion of motions) if (motion.state === source) motion.running = false
  })
  let dirty = false
  /** The edit that changes join while its function runs. */
  let open: Edit | undefined
  /** The rule being worked out. It may not read or change anything it did not list. */
  let working: string | undefined
  /** Motions whose own rule stopped them. Their last step still belongs to the run. */
  let ending: MotionNode[] = []
  /** The wanted values do not work. */
  let failure: Problem | undefined
  /** Something was tried and taken back. */
  let refusal: Problem | undefined

  function changed() {
    dirty = true
    wake()
  }

  // Showing what is wanted

  /** Bring the whole page to the wanted values, or leave all of it where it was. */
  function settle() {
    if (!dirty || working !== undefined) return
    dirty = false
    const outcome = workOut(nodes, label => {
      working = label
    })
    working = undefined
    if ('failure' in outcome) {
      failure = outcome.failure
      return
    }
    failure = undefined
    const { results } = outcome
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
    return (
      !node.shown ||
      [node, ...node.sources].some(other => isSource(other) && other.wanted !== other.shown)
    )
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
    try {
      run()
    } finally {
      open = outer
    }
  }
  /** Close an edit. Controls keep what was asked for, even if it fails. A state has nothing on the
   * page to show that with, so it goes `back`: after a drag to the last place that worked, and
   * after a button to where it was before, because a button does all of its work or none. */
  function close(edit: Edit, back = (state: Source) => edit.touched.get(state)) {
    settle()
    const states = [...edit.touched.keys()].filter(source => source.kind === 'state')
    if (failure && states.length) {
      const why = failure
      for (const state of states) state.wanted = back(state)
      changed()
      settle()
      if (!failure) refusal = why
      // Otherwise a control is to blame, and the edit has done nothing.
      else for (const state of states) state.wanted = edit.touched.get(state)
    }
    history.finish(edit)
    wake()
  }
  /** Changes that belong together: one undo for all of them. */
  function edit(label: string, run: () => void) {
    if (open) return run()
    const edit = newEdit()
    const before = motions.map(motion => motion.running)
    refusal = undefined
    try {
      within(edit, run)
    } catch (error) {
      for (const [source, result] of edit.touched) source.wanted = result
      motions.forEach((motion, i) => {
        motion.running = before[i]!
      })
      refusal = problem(label, error)
      changed()
      throw error
    }
    close(edit)
  }
  /** The edit that a change belongs to, if there is one. While the reader holds a value, whatever
   * else changes it belongs to that hold. */
  function editOf(source: Source) {
    return held.get(source) ?? open
  }
  function change(source: Source, rule: (present: any) => unknown) {
    if (working !== undefined)
      throw new Error(
        `it changes “${source.label}”. Only the reader, a button or a motion may do that`,
      )
    edit(source.label, () => {
      if (source.kind === 'state') ready(source)
      history.touch(editOf(source)!, source)
      put(source, rule(source.wanted!.value))
    })
  }
  function hold(source: Source): Hold<any> {
    if (held.has(source)) throw new Error(`“${source.label}” is already held`)
    ready(source)
    const edit = newEdit()
    held.set(source, edit)
    refusal = undefined
    history.touch(edit, source)
    // The reader has taken over. It would be rude to pull the value away at the release.
    for (const motion of motions) if (motion.state === source) stop(motion)
    return {
      move(rule) {
        try {
          if (source.kind === 'state' && source.sources.some(pending)) settle()
          within(edit, () => put(source, rule(source.wanted!.value)))
          refusal = undefined
        } catch (error) {
          refusal = problem(source.label, error)
          wake()
        }
      },
      release() {
        if (!held.delete(source)) return
        close(edit, state => state.shown)
      },
    }
  }

  // Moving by itself

  function advance(moving: readonly MotionNode[], dt: number) {
    step(moving, dt)
    for (const { state } of ending) history.stopRun(state)
    ending = []
  }
  /** Move some states by dt. If the page cannot follow, they stop where it last worked. */
  function step(moving: readonly MotionNode[], dt: number) {
    if (failure || moving.some(motion => pending(motion.state) || motion.inputs.some(pending)))
      settle()
    if (failure) return // time waits until the page works again
    for (const { state } of moving) {
      const edit = editOf(state)
      if (edit) history.touch(edit, state)
    }
    const before = new Map(moving.map(motion => [motion.state, motion.state.wanted!]))
    let why: Problem | undefined
    try {
      for (const motion of moving) {
        working = motion.label
        put(
          motion.state,
          motion.rule(
            motion.state.wanted!.value,
            dt,
            ...valuesOf(motion.inputs.map(input => input.shown)),
          ),
        )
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
      for (const [source, start] of before) {
        // A motion that is waiting has done nothing to undo.
        const still = same(source.wanted!.value, start.value)
        if (!still && !editOf(source)) history.moved(source, start)
      }
      return
    }
    for (const [source, start] of before) source.wanted = start
    changed()
    settle()
    if (failure) return // a control is to blame, not the motion
    refusal = why
    for (const motion of moving) stop(motion)
  }
  function start(motion: MotionNode) {
    if (motion.running || held.has(motion.state)) return
    edit(motion.label, () => {
      ready(motion.state)
      history.startRun(open!, motion.state)
      motion.running = true
    })
  }
  function stop(motion: MotionNode) {
    if (!motion.running) return
    motion.running = false
    if (working === undefined) history.stopRun(motion.state)
    else ending.push(motion)
    wake()
  }

  // Undo

  /** Put every control and state back as they were when the page opened, as one edit. */
  function reset() {
    if (held.size) return
    const edit = newEdit()
    refusal = undefined
    for (const motion of motions) stop(motion)
    for (const source of nodes.filter(isSource)) {
      if (!source.wanted) continue
      if (source.kind === 'control') history.touch(edit, source)
      else history.follow(edit, source, source.wanted)
      source.restart()
    }
    changed()
    close(edit)
    for (const motion of motions) motion.running = motion.runsAtFirst
    wake()
  }
  /** Go back or forward by one edit, and on past any setting that the page had refused. */
  function travel(move: () => boolean) {
    if (held.size || !move()) return false
    refusal = undefined
    do {
      changed()
      settle()
    } while (failure && move())
    return true
  }

  return {
    add<N extends Node>(node: N): N {
      nodes.push(node)
      changed()
      return node
    },
    addMotion(motion: MotionNode) {
      motions.push(motion)
      wake()
      return motion
    },
    settle,
    read,
    change,
    edit,
    hold,
    start,
    stop,
    advance,
    reset,
    /** Let everything that is running move by dt. */
    tick(dt: number) {
      const moving = motions.filter(motion => motion.running)
      if (moving.length) advance(moving, dt)
      else settle()
    },
    get running() {
      return motions.some(motion => motion.running)
    },
    undo: () => travel(history.undo),
    redo: () => travel(history.redo),
    get canUndo() {
      return history.canUndo
    },
    get canRedo() {
      return history.canRedo
    },
    /** The wanted values do not work, so the page shows earlier ones. */
    get failure() {
      return failure
    },
    get problem() {
      return failure ?? refusal
    },
  }
}
