import { writeFile } from 'node:fs/promises'
import { samplePath } from 'kit/paths'
import { kepler } from '../../experiments/math/flows/examples.ts'

// A single recorded shot. The first four times are analytic comparisons.
// The last is the selected numerical crossing, not a rounded grid time.
const speed = 1.1
const period = (2 * Math.PI) / (2 - speed ** 2) ** 1.5
const shot = kepler().peak.shootDirection([speed], [1], { record: true })
const times = Array.from({ length: 4 }, (_, i) => (i + 0.5) * period)
times.push(shot.t)
const orbit = samplePath(
  [0, shot.t],
  t => {
    const [x, y] = shot.trajectory.evaluate(t)
    return [x, y]
  },
  { segments: 512, pins: times },
)
await writeFile(
  process.argv[2] ?? new URL('orbit.json', import.meta.url),
  JSON.stringify({ speed, period, times, crossing: shot.crossing, orbit }) + '\n',
)
