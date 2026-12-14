import { point, data } from '../saddle.ts'

postMessage([point.x, point.y, point.z, ...data.values, ...data.valid])
