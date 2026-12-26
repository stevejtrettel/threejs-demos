import { valuesOf, type Node, type Result } from './nodes.ts'

/** Why the page is not showing what was asked for. */
export interface Problem {
  /** The step, state or control that failed. */
  readonly label: string
  readonly message: string
  readonly error: unknown
}

export function problem(label: string, error: unknown): Problem {
  return { label, message: error instanceof Error ? error.message : String(error), error }
}

type Cleanup = () => void

/** Work out every node for the values that are wanted, in the order in which they were written, and
 * then put the changed drawings on the page. If anything fails, put the earlier drawings back and
 * return the problem. `shown` is for the caller to change, once all of it has worked.
 *
 * `begin` is told which node is being worked out. */
export function workOut(
  nodes: readonly Node[],
  begin: (label: string) => void,
): { results: Map<Node, Result> } | { failure: Problem } {
  const results = new Map<Node, Result>()
  const drawn: Node[] = []
  let label = ''
  function enter(node: Node) {
    label = node.label
    begin(label)
  }
  const latest = (list: readonly Node[]) =>
    valuesOf(list.map(node => results.get(node) ?? node.shown))
  const cleanup: Cleanup[] = []
  try {
    for (const node of nodes) {
      enter(node)
      const result = node.next(latest(node.inputs), latest(node.sources))
      if (result !== node.shown) results.set(node, result)
    }
    for (const [node, { value }] of results) {
      if (!node.apply || (node.shown && node.shown.value === value)) continue
      enter(node)
      drawn.push(node)
      cleanup.push(...draw(node, value))
    }
  } catch (error) {
    const failure = problem(label, error)
    // These drawings worked before, so making them again is safe. What the new ones meant to clean
    // up is needed again, and is left alone.
    const undone = drawn.flatMap(node => draw(node, node.shown ? node.shown.value : node.blank))
    undone.forEach(clean => clean())
    return { failure }
  }
  cleanup.forEach(clean => clean())
  return { results }
}

function draw(node: Node, value: unknown): Cleanup[] {
  const clean = node.apply!(value)
  return clean ? [clean] : []
}
