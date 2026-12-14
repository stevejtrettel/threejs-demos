import type { Node } from './tree.ts'
import { graph, intersection, series, type Divisor } from './embedded.ts'
import { number } from './polynomial.ts'

// Layout follows incidence after the last blow-up, not chronological order.
// An edge can be subdivided several times by later point blow-ups.
export function diagram(
  host: HTMLElement,
  tree: Node[],
  center: Node | undefined,
  leaf: Node | undefined,
  choose: (n: Node) => void,
) {
  const { divisors, branches } = graph(tree)
  type Site = { node: Node; x: number; y: number; label: string; weight?: number }
  const sites: Site[] = [],
    lines: string[] = []
  let row = 0,
    width = 0
  const edge = (a: Site, b: Site) => lines.push(`<path d="M${a.x} ${a.y} L${b.x} ${b.y}"/>`)
  function place(d: Divisor, depth: number, prev?: Divisor) {
    const children: Site[] = []
    for (const next of d.neighbors) if (next !== prev) children.push(place(next, depth + 1, d))
    for (const [i, b] of branches.entries())
      if (b.parent === d.center) {
        const site = { node: b, x: 30 + (depth + 1) * 70, y: 31 + row++ * 60, label: 'B' + (i + 1) }
        sites.push(site)
        children.push(site)
      }
    const y = children.length ? (children[0]!.y + children.at(-1)!.y) / 2 : 31 + row++ * 60
    const site = { node: d.center, x: 30 + depth * 70, y, label: 'E' + d.id, weight: d.weight }
    sites.push(site)
    children.forEach((child) => edge(site, child))
    return site
  }
  for (const root of tree) {
    const first = divisors.get(root)
    if (first) place(first, 0)
  }
  host.replaceChildren()
  if (!sites.length) return
  width = Math.max(...sites.map((s) => s.x)) + 32
  const height = row * 60 + 8
  const board = document.createElement('div')
  board.style.cssText = 'position:relative;width:' + width + 'px;height:' + height + 'px'
  board.innerHTML = `<svg width="${width}" height="${height}" stroke="#7098ac" stroke-width="1.6">${lines.join('')}</svg>`
  for (const site of sites) {
    const btn = document.createElement('button')
    btn.style.left = site.x + 'px'
    btn.style.top = site.y + 'px'
    btn.className = site.weight ? 'divisor' : 'branch'
    btn.textContent = site.label
    const d = divisors.get(site.node)
    if (d) {
      const tag = document.createElement('small')
      tag.textContent = String(d.weight).replace('-', '−')
      btn.append(tag)
      btn.title = 'Self-intersection ' + d.weight + ' · pullback order ' + d.total
    }
    btn.setAttribute('aria-pressed', String(site.node === center || site.node === leaf))
    btn.onclick = () => choose(site.node)
    board.append(btn)
  }
  host.append(board)
  const selected = divisors.get(center!)
  const branch = branches.indexOf(leaf!)
  const other = leaf
    ? branches.flatMap((b, i) => {
        if (b === leaf) return []
        const value = intersection(leaf, b)
        return value ? ['I(B' + (branch + 1) + ', B' + (i + 1) + ') = ' + value] : []
      })
    : []
  return { selected, divisors, branch: branch + 1, other }
}
const power = (n: number) =>
  n === 1
    ? ''
    : String(n)
        .split('')
        .map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+c])
        .join('')
export function expansion(leaf: Node, order: number) {
  const s = series(leaf, 12)
  function expression(c: number[], constant: number) {
    let out = constant ? number(constant) : ''
    for (let k = 1; k <= order; k++) {
      const v = c[k]!
      if (Math.abs(v) < 1e-10) continue
      out +=
        (v < 0 ? ' − ' : out ? ' + ' : '') +
        (Math.abs(Math.abs(v) - 1) < 1e-10 ? '' : number(Math.abs(v))) +
        't' +
        power(k)
    }
    return out.trim() || '0'
  }
  const evalAt = (a: number[], t: number) => a.slice(0, order + 1).reduceRight((r, c) => r * t + c, 0)
  const points = Array.from({ length: 301 }, (_, i) => {
    const t = 0.9 * (i / 150 - 1)
    return { x: s.center.x + evalAt(s.x, t), y: s.center.y + evalAt(s.y, t) }
  })
  return {
    points,
    m: s.m,
    text: 'x ≈ ' + expression(s.x, s.center.x) + '   ·   y ≈ ' + expression(s.y, s.center.y),
  }
}
