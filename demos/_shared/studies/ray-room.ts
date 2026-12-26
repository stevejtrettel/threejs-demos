// The room of World's light path scenes: ten units wide, centered at the origin.
import * as T from 'three-study/webgpu'
import type { Triple } from 'kit/math'
import { movingStage } from './moving-stage.ts'

const HALF = 5

export async function roomStage(canvas: HTMLCanvasElement) {
  const stage = await movingStage(canvas, { eye: [7.5, 5, 26], floor: -HALF - 0.02 })
  // Only the inner faces are drawn, so the walls nearest the viewer vanish.
  const walls = new T.Mesh(
    new T.BoxGeometry(2 * HALF, 2 * HALF, 2 * HALF),
    new T.MeshStandardMaterial({ color: '#2b5268', roughness: 0.8, side: T.BackSide }),
  )
  walls.receiveShadow = true
  stage.scene.add(walls)

  function addBall(center: Triple, radius: number, material: T.Material) {
    const mesh = new T.Mesh(new T.SphereGeometry(radius, 64, 40), material)
    mesh.position.set(...center)
    mesh.castShadow = true
    stage.scene.add(mesh)
  }
  return { ...stage, addBall }
}

/** A ball to look into. */
export function clearSkin(color: string, opacity: number) {
  return new T.MeshPhysicalMaterial({
    color,
    opacity,
    transparent: true,
    depthWrite: false,
    roughness: 0.05,
    clearcoat: 1,
  })
}
