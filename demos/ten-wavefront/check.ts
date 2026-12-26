// Independent checks of the model. Run with: node demos/ten-wavefront/check.ts
import { distance, type Triple } from 'kit/math'
import { axes, cutLocus, onEllipsoid, spray, umbilicNear } from './model.ts'

const starts = Array.from({ length: 100 }, (_, i) =>
  onEllipsoid([Math.sin(7.1 * i), Math.cos(3.3 * i), Math.sin(1.7 * i + 1)]),
)

/** From an umbilic point everything arrives opposite, after half of the ellipse y = 0. */
function umbilicFocus() {
  const start = umbilicNear([1, 0, 1])
  const steps = 1000
  let half = 0
  for (let i = 0; i < steps; i++) {
    const t = (Math.PI * (i + 0.5)) / steps
    half += Math.hypot(axes[0] * Math.sin(t), axes[2] * Math.cos(t)) * (Math.PI / steps)
  }
  const opposite = start.map(x => -x)
  const { rays } = spray(start)
  console.log('half ellipse', half, 'first conjugate distance', rays[17]!.conjugate)
  console.log(
    'largest miss at that distance',
    largest(rays.map(ray => distance(ray.at(half), opposite))),
  )
}

/** Itoh and Kiyohara: mirror geodesics meet, on the line of curvature through the opposite point. */
function cutPoints() {
  const gaps = starts.map(start => {
    const { rays } = spray(start, 120)
    return largest(
      rays.map((ray, k) => distance(ray.at(ray.cut), rays[(120 - k) % 120]!.at(ray.cut))),
    )
  })
  const drift = starts.map(start => {
    const [low, high] = confocal(start)
    const along = cutLocus(spray(start, 120)).map(confocal)
    const change = (i: 0 | 1, from: number) => largest(along.map(pair => Math.abs(pair[i] - from)))
    return Math.min(change(0, low), change(1, high))
  })
  console.log('largest gap between mirror geodesics', largest(gaps))
  console.log('largest drift off the line of curvature', largest(drift))
}

/** If q is at distance r, no point at distance r − 0.1 is much nearer to it than 0.1. */
function balls() {
  const { rays } = spray(starts[1]!, 720)
  for (const past of [-0.03, 0.05]) {
    const nearest = rays
      .filter((_, k) => k % 7 === 3)
      .map(ray => {
        const r = ray.cut + past
        const q = ray.at(r)
        return Math.min(...rays.map(other => distance(other.at(r - 0.1), q)))
      })
    console.log(
      `${past} past the cut point, the ball of radius r − 0.1 comes within`,
      Math.min(...nearest),
    )
  }
}

/** The conjugate distance has as many turning points as the conjugate locus has cusps. */
function fourCusps() {
  const counts = starts.map(start => {
    const d = spray(start).rays.map(ray => ray.conjugate)
    const rising = d.map((x, k) => d[(k + 1) % d.length]! > x)
    return rising.filter((up, k) => up !== rising[(k + 1) % d.length]).length
  })
  console.log('numbers of cusps seen in 100 conjugate loci', [...new Set(counts)])
}

/** The two λ besides 0 with Σ x²/(s² − λ) = 1: each is constant on one family of lines of curvature. */
function confocal(x: Triple): [number, number] {
  const s: Triple = [axes[0] ** 2, axes[1] ** 2, axes[2] ** 2]
  const sum = s[0] + s[1] + s[2] - x.reduce((total, xi) => total + xi * xi, 0)
  const product = s[0] * s[1] * s[2] * x.reduce((total, xi, i) => total + (xi / s[i]!) ** 2, 0)
  const root = Math.sqrt(Math.max(0, sum * sum - 4 * product))
  return [(sum - root) / 2, (sum + root) / 2]
}

function largest(values: number[]): number {
  return Math.max(...values)
}

umbilicFocus()
cutPoints()
balls()
fourCusps()
