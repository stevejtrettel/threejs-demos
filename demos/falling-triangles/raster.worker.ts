import { archive } from './map.ts'
import { generate, type RasterRequest } from './raster.ts'

let data: ReturnType<typeof archive>
self.onmessage = ({ data: request }: MessageEvent<RasterRequest>) => {
  if (request.bin) data = archive(request.bin)
  const result = generate(data, request)
  postMessage(
    { ...result, chart: request.chart, revision: request.revision, view: request.view },
    { transfer: [result.out.buffer] },
  )
}
