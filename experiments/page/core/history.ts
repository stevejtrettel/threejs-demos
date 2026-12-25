import { same } from './values.ts'
import type { Result, Source } from './nodes.ts'

/** One thing the reader did: what each touched source was before it.
 * Going back is a matter of putting these results back. Nothing is ever undone by calculation. */
export type Edit = Map<Source, Result>

export interface HistoryOptions {
  /** Whether undo also covers sliders and other controls. */
  controls: boolean
}

/** Undo and redo for a whole page. `stop` is told about each state that is put back, because a
 * state that ran on at once would hide what undo did. */
export function makeHistory(options: HistoryOptions, stop: (source: Source) => void) {
  const past: Edit[] = []
  let future: Edit[] = []
  /** The edit that last changed each source, the latest at the end. What follows from a change
   * can then join its edit. */
  const cause = new Map<Source, Edit>()
  /** Where a source was when it began to move by itself, unless its run is already an edit. */
  const ranFrom = new Map<Source, Result>()
  const inRecordedRun = new Set<Source>()

  const covers = (source: Source) => options.controls || source.kind === 'state'

  function push(edit: Edit) {
    past.push(edit)
    future = []
  }
  /** Make edits of what these sources did by themselves, so that undo does not jump over it. */
  function recordRuns(sources: Iterable<Source>) {
    const run: Edit = new Map()
    for (const source of sources) {
      const from = ranFrom.get(source)
      if (from) run.set(source, from)
      ranFrom.delete(source)
      inRecordedRun.delete(source)
    }
    if (run.size) push(run)
  }
  /** Call before changing a source as part of an edit. */
  function touch(edit: Edit, source: Source) {
    if (edit.has(source)) return
    cause.delete(source)
    cause.set(source, edit)
    recordRuns([source])
    edit.set(source, source.wanted!)
  }
  /** Keep an edit that changed something. */
  function finish(edit: Edit) {
    for (const source of edit.keys()) if (!covers(source)) edit.delete(source)
    if (changes(edit)) push(edit)
  }
  /** The reader starts a source running. The run is one edit, up to the next touch. */
  function startRun(source: Source) {
    recordRuns([source])
    push(new Map([[source, source.wanted!]]))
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
    const culprit = later.findLast(source => changed.includes(source) && covers(source))
    const edit = culprit && cause.get(culprit)
    if (edit) {
      if (!edit.has(state)) edit.set(state, before)
    } else if (!state.carries && changed.some(source => !covers(source))) {
      forget(state)
    }
  }
  /** Drop a state whose earlier values belong to a start that undo cannot bring back. */
  function forget(state: Source) {
    ranFrom.delete(state)
    inRecordedRun.delete(state)
    for (const edits of [past, future]) {
      for (const edit of edits) edit.delete(state)
    }
  }
  /** Exchange an edit's results with the present ones. */
  function swap(edit: Edit): Edit {
    const present: Edit = new Map()
    for (const [source, result] of edit) {
      present.set(source, source.wanted!)
      source.wanted = result
      cause.delete(source)
      ranFrom.delete(source)
      inRecordedRun.delete(source)
      stop(source)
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
    touch, finish, startRun, moved, followed,
    /** The reader stops a source. What it did becomes an edit. */
    stopRun: (source: Source) => recordRuns([source]),
    undo() {
      // If what was last touched has run on since, that run is what goes first.
      recordRuns(past.at(-1)?.keys() ?? [])
      return travel(past, future)
    },
    redo: () => travel(future, past),
    get canUndo() { return past.some(changes) },
    get canRedo() { return future.some(changes) },
    get coversControls() { return options.controls },
  }
}

function changes(edit: Edit) {
  return [...edit].some(([source, before]) => !same(source.wanted!.value, before.value))
}
