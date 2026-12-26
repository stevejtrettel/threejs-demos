import { branch, discover, follow, shorter } from './maxwell.ts'
import { type Surface, type V, shape, turn, tau, distance } from './geometry.ts'
import { ray } from './flow.ts'
import type { Drawing, Options } from './study.ts'

type Search = ReturnType<typeof discover>
type Trace = NonNullable<ReturnType<typeof follow>>
type Sheet = NonNullable<ReturnType<typeof branch>>
type Cache = {
  s: Surface
  p: V
  limit: number
  search: Search
  index: number
  trace: Trace | null
  children: Map<string, Sheet | null>
}
let cache: Cache | undefined
function get(s: Surface, p: V, limit: number, index: number) {
  if (!cache || cache.s !== s || distance(cache.p, p) > 1e-12 || cache.limit !== limit) {
    const search = discover(s, p, limit)
    cache = { s, p, limit, search, index: -1, trace: null, children: new Map() }
  }
  const i = Math.min(index, cache.search.seeds.length - 1)
  if (cache.index !== i) {
    cache.trace = follow(s, p, limit, cache.search, i)
    cache.children.clear()
    cache.index = i
  }
  return cache
}
export function arrivals(s: Surface, p: V, o: Options, d: Drawing) {
  const { length: limit } = o
  if (s.name === 'Sphere') {
    d.dots.push({ p: p.map(x => -x), color: 2, size: 0.04 })
    d.note =
      'The antipode at π is both cut and conjugate. Every heading arrives there. The two-angle system loses rank, so there is no regular pair branch.'
    if (limit < Math.PI) {
      d.dots.pop()
      d.note = 'Increase the search length to π to reach the antipode.'
    } else
      for (let i = 0; i < 8; i++) {
        const q = shape(s, p)
        d.paths.push({
          points: ray(s, p, turn(q.e, q.f, (i * tau) / 8), Math.PI).states.map(z => z.p),
          color: i % 2,
          width: 0.005,
        })
      }
    return d
  }
  const { search, trace, index, children } = get(s, p, limit, o.seed ?? 0)
  d.arrival = { seeds: search.seeds.map(z => z.x[2]!), index, hits: trace?.hits.length ?? 0 }
  if (o.compare) for (const x of search.foci) d.dots.push({ p: x, color: 2, size: 0.014 })
  if (!trace) {
    d.note = search.seeds.length
      ? 'Could not correct this pair. Choose another seed.'
      : 'No regular pair found in this fan. Try a longer search or another source.'
    return d
  }
  const selected = o.junction ?? -1
  const hit = trace.hits[selected]
  let sheet: Sheet = trace
  const child = o.child ?? 0
  if (hit && child) {
    const key = selected + '-' + child
    const x = hit.x
    if (!children.has(key))
      children.set(key, branch(s, p, [x[child - 1]!, x[2]!, x[3]!], hit.p, limit))
    const other = children.get(key)
    if (!other) {
      d.note = 'Could not continue this outgoing pair.'
      return d
    }
    sheet = other
  }
  const { samples, ends } = sheet
  const q = shape(s, p)
  for (const h of trace.hits) d.dots.push({ p: h.p, color: 4, size: 0.029 })
  d.paths.push({ points: samples.map(z => z.p), color: 1, width: 0.01 })
  const z = samples[Math.round((samples.length - 1) * (o.position ?? 0.5))]!
  const meeting = hit && o.showHit ? hit : z
  const time = meeting.x.at(-1)!
  const angles = meeting.x.slice(0, -1)
  function drawRay(angle: number, t: number, color: number) {
    const line = ray(s, p, turn(q.e, q.f, angle), t)
    d.paths.push({ points: line.states.map(z => z.p), color, width: 0.007 })
  }
  angles.forEach((a, i) => drawRay(a, time, [0, 3, 4][i]!))
  d.dots.push({ p: meeting.p, color: 0, size: 0.032 })
  const witness = shorter(s, p, meeting.p, time, search.rays)
  if (witness) drawRay(witness.a, witness.t, 2)
  const after = 'afterFocus' in meeting && meeting.afterFocus
  d.stats = {
    'Equal length': time.toFixed(5),
    Headings: angles
      .map(a => Math.round(((((a % tau) + tau) % tau) * 360) / tau) + '°')
      .join(' · '),
    'Endpoint gap': meeting.gap.toExponential(1),
    'Branch samples': String(samples.length),
    Stops: ends.join(' / '),
    'Shorter route': witness ? witness.t.toFixed(5) : 'none found',
  }
  d.note = witness
    ? 'Pink reaches this point sooner. The equal arrivals have already lost minimality.'
    : after
      ? 'A ray passed its first conjugate point. This pair cannot minimize.'
      : 'Cyan tracks equal arrivals. Gold and white meet at the selected point. The search for a shorter path is incomplete.'
  if (hit && o.showHit) d.note += ' Violet is a third equal arrival.'
  return d
}
