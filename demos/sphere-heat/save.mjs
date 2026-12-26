import { writeFile } from 'node:fs/promises'
import { encodeMeshFields } from 'kit/mesh-fields'
import { unitSphere, evolve } from './model.ts'

const { field, difference } = evolve(unitSphere(2), 0.4, 16)
await writeFile(
  process.argv[2] ?? new URL('../sphere-heat-replay/sphere.ktmf', import.meta.url),
  encodeMeshFields({ temperature: field, difference }),
)
