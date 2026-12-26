import { same } from './values.ts'
import type { Result, Source } from './nodes.ts'

type Results = Map<Source, Result>

/** One thing the reader did, as the results that it replaced.
 * Going back is a matter of putting these back. Nothing is ever undone by calculation. */
export interface Edit {
  /** What the reader changed. */
  readonly touched: Results
  /** States that changed as a consequence. These may move on by themselves without its being
   * something to undo, and they keep moving when they are put back. */
  readonly followed: Results
}

export const newEdit = (): Edit => ({ touched: new Map(), followed: new Map() })

/** Undo and redo for a whole page. `stop` is told about each state that is put back, because a
 * state that ran on at once would hide what undo did. */
export function makeHistory(stop: (source: Source) => void) {
  const past: Edit[] = []
  let future: Edit[] = []
  /** The edit that last changed each source, the latest at the end. What follows from a change
   * can then join its edit. */
  const cause = new Map<Source, Edit>()
  /** Where a source was when it began to move by itself, unless its run is already an edit. */
  const ranFrom = new Map<Source, Result>()
  const inRecordedRun = new Set<Source>()

  function push(edit: Edit) {
    past.push(edit)
    future = []
  }
  /** Make edits of what these sources did by themselves, so that undo does not jump over it. */
  function recordRuns(sources: Iterable<Source>) {
    const run = newEdit()
    for (const source of sources) {
      const from = ranFrom.get(source)
      if (from) run.touched.set(source, from)
      ranFrom.delete(source)
      inRecordedRun.delete(source)
    }
    if (run.touched.size) push(run)
  }
  /** Call before changing a source as part of an edit. */
  function touch(edit: Edit, source: Source) {
    if (edit.touched.has(source)) return
    cause.delete(source)
    cause.set(source, edit)
    recordRuns([source])
    edit.touched.set(source, source.wanted!)
  }
  /** Keep an edit that changed something, or that started a run and so will change something. */
  function finish(edit: Edit) {
    const runs = [...edit.touched.keys()].some(source => inRecordedRun.has(source))
    if (runs || changes(edit)) push(edit)
  }
  /** A source starts to run as part of an edit. Its run belongs to that edit, up to the next touch. */
  function startRun(edit: Edit, source: Source) {
    touch(edit, source)
    inRecordedRun.add(source)
  }
  /** A source moved by itself. */
  function moved(source: Source, before: Result) {
    cause.delete(source)
    if (!ranFrom.has(source) && !inRecordedRun.has(source)) ranFrom.set(source, before)
  }
  /** A state was carried or started again because of some of its sources. */
  function followed(state: Source, before: Result, changed: readonly Source[]) {
    // Not an edit older than the state's own, which already knows where the state was.
    const recent = [...cause.keys()]
    const later = recent.slice(recent.indexOf(state) + 1)
    const culprit = later.filter(source => changed.includes(source)).at(-1)
    const edit = culprit && cause.get(culprit)
    if (edit) follow(edit, state, before)
  }
  function follow(edit: Edit, state: Source, before: Result) {
    if (!edit.touched.has(state) && !edit.followed.has(state)) edit.followed.set(state, before)
  }
  /** Exchange an edit's results with the present ones. */
  function swap(edit: Edit): Edit {
    for (const source of edit.touched.keys()) stop(source)
    return { touched: exchange(edit.touched), followed: exchange(edit.followed) }
  }
  function exchange(results: Results): Results {
    const present: Results = new Map()
    for (const [source, result] of results) {
      present.set(source, source.wanted!)
      source.wanted = result
      cause.delete(source)
      ranFrom.delete(source)
      inRecordedRun.delete(source)
    }
    return present
  }
  function travel(from: Edit[], to: Edit[]) {
    let edit = from.pop()
    while (edit && !changes(edit)) edit = from.pop()
    if (!edit) return false
    to.push(swap(edit))
    return true
  }

  return {
    touch,
    follow,
    finish,
    startRun,
    moved,
    followed,
    /** The reader stops a source. What it did becomes an edit. */
    stopRun: (source: Source) => recordRuns([source]),
    undo() {
      // If what was last touched has run on since, that run is what goes first.
      recordRuns(past.at(-1)?.touched.keys() ?? [])
      return travel(past, future)
    },
    redo: () => travel(future, past),
    get canUndo() {
      return past.some(changes)
    },
    get canRedo() {
      return future.some(changes)
    },
  }
}

function changes(edit: Edit) {
  return [...edit.touched, ...edit.followed].some(
    ([source, before]) => !same(source.wanted!.value, before.value),
  )
}
