import * as T from 'three-study/webgpu'
import type { Point3 } from './marks.ts'

/** What the line of sight meets first. */
export interface Hit {
  /** The label of the drawing. */
  readonly name: string
  readonly point: Point3
  /** The number of the ball, rod, arrow or box in its list. */
  readonly index: number | null
  /** The coordinates (u, v) on a sheet. */
  readonly chart: readonly [number, number] | null
}

/** Where the reader points in a picture in space. */
export interface SpacePointer {
  readonly ray: T.Ray
  /** What is drawn under the pointer, or null. */
  readonly hit: Hit | null
  /** The nearest place on one drawing, whatever is in front of it, or null if it is not under the
   * pointer. For dragging something along a surface, which the thing itself would hide. */
  on(name: string): Hit | null
  /** The index of the nearest point on the screen within some pixels, or null. */
  near(points: readonly Point3[], pixels?: number): number | null
  /** The point of the plane through `point`, facing the camera. For dragging something freely. */
  beside(point: Point3): Point3
  /** The point of a plane, or null if the line of sight misses it. */
  onPlane(normal: Point3, through?: Point3): Point3 | null
  /** The point of a sphere, or the nearest one if the line of sight misses it. */
  onSphere(center: Point3, radius: number): Point3
}

export function makePointer(
  event: PointerEvent,
  camera: T.PerspectiveCamera,
  canvas: HTMLCanvasElement,
  drawn: T.Group,
): SpacePointer {
  const box = canvas.getBoundingClientRect()
  const x = event.clientX - box.left
  const y = event.clientY - box.top
  camera.updateMatrixWorld()
  const caster = new T.Raycaster()
  caster.setFromCamera(new T.Vector2((2 * x) / box.width - 1, 1 - (2 * y) / box.height), camera)
  const { ray } = caster
  let hit: Hit | null | undefined

  function firstHit(object: T.Object3D): Hit | null {
    const [first] = caster.intersectObject(object, true)
    return first ? describe(first, drawn) : null
  }
  function onPlane(normal: Point3, through: Point3 = [0, 0, 0]): Point3 | null {
    const plane = new T.Plane().setFromNormalAndCoplanarPoint(
      new T.Vector3(...normal).normalize(),
      new T.Vector3(...through),
    )
    const point = ray.intersectPlane(plane, new T.Vector3())
    return point && tuple(point)
  }
  return {
    ray,
    get hit() {
      if (hit === undefined) hit = firstHit(drawn)
      return hit
    },
    on(name) {
      const group = drawn.children.find(group => group.name === name)
      if (!group) throw new Error(`nothing is drawn under the name “${name}”`)
      return firstHit(group)
    },
    near(points, pixels = 14) {
      let least = event.pointerType === 'touch' ? 2 * pixels : pixels // a finger is less exact than a mouse
      let nearest: number | null = null
      points.forEach((point, i) => {
        const screen = new T.Vector3(...point).project(camera)
        const distance = Math.hypot(
          ((screen.x + 1) / 2) * box.width - x,
          ((1 - screen.y) / 2) * box.height - y,
        )
        if (Math.abs(screen.z) <= 1 && distance <= least) {
          nearest = i
          least = distance
        }
      })
      return nearest
    },
    beside: point => onPlane(tuple(camera.getWorldDirection(new T.Vector3())), point)!,
    onPlane,
    onSphere(center, radius) {
      const middle = new T.Vector3(...center)
      const point =
        ray.intersectSphere(new T.Sphere(middle, radius), new T.Vector3()) ??
        ray.closestPointToPoint(middle, new T.Vector3()).sub(middle).setLength(radius).add(middle)
      return tuple(point)
    },
  }
}

function describe(hit: T.Intersection, drawn: T.Group): Hit {
  let group: T.Object3D = hit.object
  while (group.parent !== drawn) group = group.parent!
  const numbers = hit.object.userData.numbers as number[] | undefined
  return {
    name: group.name,
    point: tuple(hit.point),
    index: hit.instanceId === undefined ? null : (numbers?.[hit.instanceId] ?? hit.instanceId),
    chart: chartPoint(hit),
  }
}

/** A sheet from kit/three carries its grid, and its texture coordinates run from 0 to 1 across it. */
function chartPoint({ object, uv }: T.Intersection): Hit['chart'] {
  if (!('plan' in object) || !uv) return null
  const { u, v } = (object as ReturnType<typeof import('kit/three').sheet>).plan.domain
  return [u.a + uv.x * (u.b - u.a), v.a + uv.y * (v.b - v.a)]
}

const tuple = ({ x, y, z }: T.Vector3): Point3 => [x, y, z]
