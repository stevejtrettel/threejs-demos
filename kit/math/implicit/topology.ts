import type { Face } from './join.ts'

export interface Topology {
  readonly components: number
  /** Euler characteristic of the triangles and their vertices. */
  readonly euler: number
  /** Closed boundary loops, each in order with the surface on its left. */
  readonly boundary: number[][]
  /** Edges shared by three or more triangles, or by two that disagree in orientation. */
  readonly badEdges: [number, number][]
  /** Vertices whose triangles do not form a single disk or half disk. */
  readonly pinched: number[]
  /** Points in no triangle. */
  readonly unused: number[]
}

export function topology(vertices: number, faces: readonly Face[]): Topology {
  // links[a] holds the edge b → c opposite a in every triangle (a, b, c).
  const links = Array.from({ length: vertices }, () => [] as [number, number][])
  const directed = new Map<number, number>()
  const key = (a: number, b: number) => a * vertices + b
  for (const [a, b, c] of faces) {
    links[a]!.push([b, c])
    links[b]!.push([c, a])
    links[c]!.push([a, b])
    for (const edge of [key(a, b), key(b, c), key(c, a)])
      directed.set(edge, (directed.get(edge) ?? 0) + 1)
  }

  let edges = 0
  const badEdges: [number, number][] = []
  const open = new Map<number, number[]>()
  for (const [edge, count] of directed) {
    const a = Math.floor(edge / vertices)
    const b = edge % vertices
    const opposite = directed.get(key(b, a)) ?? 0
    if (a < b || !opposite) edges++
    if (count > 1 || opposite > 1) {
      if (a < b || !opposite) badEdges.push([a, b])
    } else if (!opposite) {
      open.set(a, [...(open.get(a) ?? []), b])
    }
  }

  const used = links.flatMap((link, i) => (link.length ? [i] : []))
  return {
    components: components(links, used),
    euler: used.length - edges + faces.length,
    boundary: loops(open),
    badEdges,
    pinched: used.filter(i => !singleFan(links[i]!)),
    unused: links.flatMap((link, i) => (link.length ? [] : [i])),
  }
}

/** Whether the edges opposite a vertex form one path or one cycle. */
function singleFan(link: readonly [number, number][]) {
  const next = new Map(link)
  const ends = new Set(link.map(([, c]) => c))
  if (next.size !== link.length || ends.size !== link.length) return false
  const first = link.find(([b]) => !ends.has(b)) ?? link[0]!
  let at: number | undefined = first[0]
  let steps = 0
  while (at !== undefined && steps <= link.length) {
    at = next.get(at)
    if (at === undefined) break
    steps++
    if (at === first[0]) break
  }
  return steps === link.length
}

function components(links: readonly (readonly [number, number][])[], used: readonly number[]) {
  const waiting = new Set(used)
  let count = 0
  for (const start of used) {
    if (!waiting.delete(start)) continue
    count++
    const stack = [start]
    while (stack.length) {
      for (const edge of links[stack.pop()!]!) {
        for (const i of edge) if (waiting.delete(i)) stack.push(i)
      }
    }
  }
  return count
}

/** Chain directed edges into closed loops. A bad edge can break a chain, which
 * is then returned as it stands. */
function loops(open: Map<number, number[]>) {
  const result: number[][] = []
  for (const [start, ends] of open) {
    while (ends.length) {
      const loop: number[] = []
      let at = start
      let next = open.get(at)?.pop()
      while (next !== undefined) {
        loop.push(at)
        at = next
        if (at === start) break
        next = open.get(at)?.pop()
      }
      result.push(loop)
    }
  }
  return result
}
