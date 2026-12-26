/** A browser window or a host-supplied frame clock. No ambient browser globals. */
export interface FrameClock {
  requestAnimationFrame(callback: () => void): number
  cancelAnimationFrame(id: number): void
}

/** Merge replacement values until the next frame. Each key takes its last
 * submitted value. Nested values are borrowed, so pass stable inputs.
 * Apply must be synchronous. Keep history-dependent commands outside the batch. */
export function frameEdits<T extends object>(
  clock: FrameClock,
  apply: (changes: Readonly<Partial<T>>, count: number) => void,
) {
  type Batch = { changes: Partial<T>; count: number; id: number }
  let pending: Batch | undefined
  let disposed = false

  function commit(batch: Batch) {
    if (pending !== batch) return
    // Clear first so edits submitted by apply belong to the next frame.
    pending = undefined
    apply(batch.changes, batch.count)
  }
  function edit(changes: Partial<T>) {
    if (disposed) return
    if (pending) {
      pending.changes = { ...pending.changes, ...changes }
      pending.count++
      return
    }
    const batch = { changes: { ...changes }, count: 1, id: 0 }
    batch.id = clock.requestAnimationFrame(() => commit(batch))
    pending = batch
  }
  function flush() {
    const batch = pending
    if (!batch) return
    clock.cancelAnimationFrame(batch.id)
    commit(batch)
  }
  function cancel() {
    const batch = pending
    pending = undefined
    if (batch) clock.cancelAnimationFrame(batch.id)
  }
  return {
    edit,
    flush,
    cancel,
    get pending() {
      return !!pending
    },
    dispose() {
      disposed = true
      cancel()
    },
  }
}

/** One outstanding right to publish per independent view. Call cancel at
 * invalidation if the replacement will start later. No task is started or
 * interrupted here. A stale producer still owns any resources it must release. */
export function latestRequest() {
  let current: (() => boolean) | undefined
  let disposed = false
  function start() {
    function finish() {
      if (current !== finish) return false
      current = undefined
      return true
    }
    if (!disposed) current = finish
    return finish
  }
  function cancel() {
    current = undefined
  }
  return {
    start,
    cancel,
    get pending() {
      return !!current
    },
    dispose() {
      disposed = true
      cancel()
    },
  }
}
