import type { Pose } from './model.ts'

// Which two coordinates of a pose to plot, and half the width of each axis.
export const planes = [
  { name: 'θ₁, ω₁', x: 0, y: 2, width: Math.PI, height: 4 },
  { name: 'θ₂, ω₂', x: 1, y: 3, width: Math.PI, height: 5 },
  { name: 'θ₁, θ₂', x: 0, y: 1, width: Math.PI, height: Math.PI },
] as const

type Point = readonly [number, number]
const trailLength = 240

/** Two square panels on one canvas: phase plane on the left, pendulums on the right. */
export function drawing(canvas: HTMLCanvasElement) {
  const pen = canvas.getContext('2d')!
  let trail: Pose[] = []
  let size = 1

  function panel(left: number) {
    const half = 0.46 * size
    const center = left + size / 2
    return ([x, y]: Point): Point => [center + half * x, size / 2 - half * y]
  }

  function stroke(points: readonly Point[]) {
    pen.beginPath()
    points.forEach((p, i) => (i === 0 ? pen.moveTo(...p) : pen.lineTo(...p)))
    pen.stroke()
  }

  function dot([x, y]: Point, radius: number) {
    pen.beginPath()
    pen.arc(x, y, radius, 0, 2 * Math.PI)
    pen.fill()
  }

  return {
    clear() {
      trail = []
    },
    draw(poses: readonly Pose[], plane: (typeof planes)[number], moved: boolean) {
      const ratio = Math.min(devicePixelRatio, 2)
      const { clientWidth, clientHeight } = canvas
      canvas.width = ratio * clientWidth
      canvas.height = ratio * clientHeight
      pen.scale(ratio, ratio)
      pen.lineJoin = 'round'
      size = Math.min(clientWidth / 2, clientHeight)
      const inPhase = panel(0)
      const inSpace = panel(clientWidth - size)
      const { color: ink } = getComputedStyle(canvas)

      const phasePoint = (pose: Pose) =>
        inPhase([
          wrap(pose[plane.x], plane.width) / plane.width,
          (plane.y === 1 ? wrap(pose[plane.y], plane.height) : pose[plane.y]) / plane.height,
        ])
      const bobs = ([a, b]: Pose) => {
        const x = Math.sin(a) / 2
        const y = -Math.cos(a) / 2
        return [
          [0, 0],
          [x, y],
          [x + Math.sin(b) / 2, y - Math.cos(b) / 2],
        ].map(p => inSpace(p as [number, number]))
      }

      if (moved) trail.push(poses[0]!)
      trail = trail.slice(-trailLength)

      pen.strokeStyle = ink
      pen.globalAlpha = 0.25
      const corners: Point[] = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
        [-1, -1],
      ]
      stroke(corners.map(inPhase))
      stroke([inPhase([-1, 0]), inPhase([1, 0])])
      stroke([inPhase([0, -1]), inPhase([0, 1])])

      const others = poses.slice(1)
      pen.strokeStyle = pen.fillStyle = '#45c9b5'
      pen.lineWidth = 1.2
      for (const pose of others) {
        const [pivot, first, second] = bobs(pose)
        pen.globalAlpha = 0.25
        stroke([pivot!, first!, second!])
        pen.globalAlpha = 0.8
        dot(second!, 2.4)
        dot(phasePoint(pose), 2.4)
      }

      // The first pendulum in gold, with its recent path in both panels.
      pen.strokeStyle = pen.fillStyle = '#ffb34d'
      pen.lineWidth = 1.6
      for (let i = 1; i < trail.length; i++) {
        pen.globalAlpha = (0.7 * i) / trail.length
        const [a, b] = [trail[i - 1]!, trail[i]!]
        stroke([bobs(a)[2]!, bobs(b)[2]!])
        // Do not join the two sides of the plane when an angle wraps.
        const [p, q] = [phasePoint(a), phasePoint(b)]
        if (Math.hypot(p[0] - q[0], p[1] - q[1]) < size / 3) stroke([p, q])
      }
      pen.globalAlpha = 1
      pen.lineWidth = 2.5
      const arm = bobs(poses[0]!)
      stroke(arm)
      dot(arm[1]!, 5)
      dot(arm[2]!, 5)
      dot(phasePoint(poses[0]!), 5)
    },
  }
}

/** The representative of an angle in [−π, π), for half = π. */
function wrap(angle: number, half: number) {
  return angle - 2 * half * Math.floor((angle + half) / (2 * half))
}
