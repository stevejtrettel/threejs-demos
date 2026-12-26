import { latestRequest } from 'kit/interactive'
import '../sphere-heat/style.css'
import './style.css'
import * as T from 'three-study/webgpu'
import { OrbitControls } from 'three-study/addons/controls/OrbitControls.js'
import { readMeshFields, type MeshPoint } from 'kit/mesh-fields'
import { fieldSheet } from 'kit/three/field'
import { drawTriangles, palette } from '../sphere-heat/draw.ts'
import { heatCut } from './cut.ts'
import sample from './sphere.ktmf?url'

const stops = palette.map(([r, g, b]) => [r / 255, g / 255, b / 255] as const)

// The host owns the renderer. A mounted replay owns its scene, controls,
// requests and drawings, and has exclusive use of the canvas until disposal.
export function mountReplay(parent: HTMLElement, renderer: T.WebGPURenderer) {
  const root = document.createElement('main')
  root.innerHTML = `
  <header><div><small>Heat equation &nbsp; / &nbsp; Saved fields</small>
  <h1>Heat on a <i>sphere</i></h1></div>
  <div><button data-part="open">Open sphere file</button><input type="file" accept=".ktmf" hidden>
  <button data-part="example">Example</button></div></header>
  <div class="region"><div class="group"><button data-part="full" aria-pressed="true">Whole sphere</button>
  <button data-part="cut" aria-pressed="false">Temperature ≤ 0.01</button></div>
  <span data-part="area"></span></div>
  <div class="pair">
  <figure><h2>Temperature</h2><div class="view"><canvas aria-label="Rotatable temperature field"></canvas><b hidden></b></div>
  <div class="legend"><span></span><span>0</span><span></span></div></figure>
  <figure><h2>Spatial discrepancy</h2><div class="view"><canvas aria-label="Difference from the time-discretized sphere, front hemisphere"></canvas><b hidden></b></div>
  <div class="legend"><span></span><span>0</span><span></span></div></figure></div>
  <div class="probe"><span data-part="file"></span><button data-part="save" disabled>Save discrepancy PNG</button><label><input data-part="wire" type="checkbox" checked> Show triangles</label></div>
  <div class="metrics"><div>Source face<strong data-part="face"></strong></div><div>Temperature<strong data-part="u"></strong></div>
  <div>Difference<strong data-part="d"></strong></div><div>Whole sphere RMS<strong data-part="rms"></strong></div></div>
  <p data-part="transfer" hidden></p>
  <p>Drag the temperature sphere to rotate it. Point at either field to inspect the same location in both.
  The right view stays fixed. A marker disappears when its face turns away.</p>
  <p data-part="status" role="status"></p>
  <p>The difference includes any field transfer after an edge flip. The RMS uses the areas of the saved triangles.
  <a href="../sphere-heat/">Compute another solution</a></p>`
  parent.append(root)
  const get = (id: string) => root.querySelector<HTMLElement>('[data-part="' + id + '"]')!
  const left = renderer.domElement
  const placeholder = root.querySelector('canvas')!
  left.setAttribute('aria-label', placeholder.getAttribute('aria-label')!)
  placeholder.replaceWith(left)
  const right = root.querySelectorAll('canvas')[1]!
  const wire = root.querySelector<HTMLInputElement>('[data-part="wire"]')!
  const file = root.querySelector<HTMLInputElement>('input[type=file]')!
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 10)
  camera.position.z = 3
  const controls = new OrbitControls(
    camera as unknown as ConstructorParameters<typeof OrbitControls>[0],
    left,
  ) as OrbitControls & {
    addEventListener(type: 'change', fn: () => void): void
    removeEventListener(type: 'change', fn: () => void): void
    dispose(): void
  }
  controls.enablePan = controls.enableZoom = false
  const ray = new T.Raycaster()
  const front = new T.Vector3(0, 0, 1)
  const limit = (a: Float64Array) => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0) || 1
  function legend(canvas: HTMLCanvasElement, m: number) {
    const bar = canvas.closest('figure')!.querySelector('.legend')!
    const text = m < 0.01 ? m.toExponential(2) : m.toFixed(3)
    bar.firstElementChild!.textContent = '−' + text
    bar.lastElementChild!.textContent = '+' + text
  }

  function analyze(data: ReturnType<typeof readMeshFields>) {
    const temperature = data.field('temperature'),
      difference = data.field('difference')
    const geometry = data.mesh.geometry(),
      { x, faces } = geometry
    const vertex = (i: number) => new T.Vector3().fromArray(x, 3 * i)
    const normals: T.Vector3[] = []
    let area = 0,
      squared = 0
    for (let i = 0; i < faces.length; i += 3) {
      const a = faces[i]!,
        b = faces[i + 1]!,
        c = faces[i + 2]!
      const triangle = new T.Triangle(vertex(a), vertex(b), vertex(c))
      const normal = triangle.getNormal(new T.Vector3())
      if (
        normal.dot(triangle.a) <= 0 ||
        [a, b, c].some(j => Math.abs(vertex(j).length() - 1) > 1e-8)
      )
        throw new Error('Expected outward faces on the unit sphere')
      normals.push(normal)
      area += triangle.getArea()
      squared +=
        (triangle.getArea() *
          (difference.at(a) ** 2 + difference.at(b) ** 2 + difference.at(c) ** 2)) /
        3
    }
    const scale = limit(temperature.coefficients()),
      error = limit(difference.coefficients())
    return {
      temperature,
      difference,
      geometry,
      normals,
      scale,
      error,
      rms: Math.sqrt(squared / area),
    }
  }

  function prepare(input: ReturnType<typeof analyze>, clipped: boolean) {
    const { temperature, difference, scale, error } = input
    const region = clipped ? heatCut(temperature, difference, 0.01) : undefined
    const u = region?.temperature ?? temperature,
      d = region?.difference ?? difference
    const mesh = u.mesh,
      geometry = region ? mesh.geometry() : input.geometry
    if (!mesh.triangles) throw new RangeError('No surface at or below 0.01')
    const normals = region
      ? Array.from(
          { length: mesh.triangles },
          (_, i) => input.normals[region.piece.source(mesh.point(i, [1, 0, 0])).face]!,
        )
      : input.normals
    const globe = fieldSheet(u, { range: [-scale, scale], palette: stops })
    // Both views show the exterior, including when the cut exposes the back.
    if (region) (globe.material as T.Material).side = T.FrontSide
    const lines = new T.LineSegments(
      new T.WireframeGeometry(globe.geometry),
      new T.LineBasicMaterial({ color: 0x162832, transparent: true, opacity: 0.35 }),
    )
    globe.add(lines)
    const target = new T.Vector3(region ? -0.4 : 0.4, 0.3, 0.86)
    const first = normals.reduce(
      (best, n, i) => (n.dot(target) > normals[best]!.dot(target) ? i : best),
      0,
    )
    let p = mesh.point(first, [1 / 3, 1 / 3, 1 / 3])
    function mark(canvas: HTMLCanvasElement, v: T.Vector3, visible: boolean) {
      const dot = canvas.parentElement!.querySelector('b')!
      dot.hidden = !visible
      dot.style.left = (1 + v.x) * 50 + '%'
      dot.style.top = (1 - v.y) * 50 + '%'
    }
    function locate() {
      const v = new T.Vector3(...mesh.position(p)),
        n = normals[p.face]!
      mark(right, v, n.dot(front) > 0)
      mark(left, v.project(camera), n.dot(camera.position) > 0)
    }
    function inspect(next: MeshPoint) {
      p = next
      const hit = region?.inspect(p)
      get('face').textContent = String(hit?.source.face ?? p.face)
      get('u').textContent = (hit?.temperature ?? u.evaluate(p)).toFixed(6)
      get('d').textContent = (hit?.difference ?? d.evaluate(p)).toExponential(4)
      if (hit) {
        const delta = Math.max(
          Math.abs(hit.temperature - hit.sourceTemperature),
          Math.abs(hit.difference - hit.sourceDifference),
        )
        get('transfer').textContent =
          'Cut face ' +
          p.face +
          ' → source face ' +
          hit.source.face +
          ' · Largest absolute difference between cut and source readings ' +
          delta.toExponential(2)
      }
      locate()
    }
    function render() {
      renderer.render(scene, camera)
      locate()
    }
    function redraw() {
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
      renderer.setSize(left.clientWidth, left.clientWidth, false)
      lines.visible = wire.checked
      const pick = drawTriangles(right, geometry, d, error, undefined, wire.checked)
      right.onpointermove = e => {
        const hit = pick(e)
        if (hit) inspect(mesh.point(hit.face, hit.weights))
      }
      render()
    }
    return {
      render,
      redraw,
      mount(label: string) {
        get('full').setAttribute('aria-pressed', String(!region))
        get('cut').setAttribute('aria-pressed', String(!!region))
        get('transfer').hidden = !region
        get('area').textContent =
          mesh.triangles +
          ' triangles' +
          (region
            ? ' · Rim length ' +
              region.piece.rim.reduce((sum, line) => sum + line.length, 0).toFixed(6)
            : '')
        scene.add(globe)
        legend(left, scale)
        legend(right, error)
        get('file').textContent = label + ' · ' + mesh.vertices + ' vertices'
        get('rms').textContent = input.rms.toExponential(5)
        left.onpointermove = e => {
          if (e.buttons) return
          const r = left.getBoundingClientRect()
          ray.setFromCamera(
            new T.Vector2(
              (2 * (e.clientX - r.left)) / r.width - 1,
              1 - (2 * (e.clientY - r.top)) / r.height,
            ),
            camera,
          )
          const hit = ray.intersectObject(globe, false)[0]
          if (hit) inspect(globe.readHit(hit))
        }
        redraw()
        inspect(p)
      },
      dispose() {
        left.onpointermove = right.onpointermove = null
        scene.remove(globe)
        lines.geometry.dispose()
        lines.material.dispose()
        globe.dispose()
      },
    }
  }

  let current: ReturnType<typeof prepare> | undefined
  let loaded: { data: ReturnType<typeof analyze>; label: string } | undefined
  function show(input: NonNullable<typeof loaded>, clipped: boolean) {
    const next = prepare(input.data, clipped)
    exports.cancel()
    current?.dispose()
    current = next
    loaded = input
    next.mount(input.label)
    save.disabled = false
    get('status').textContent = ''
  }
  function select(clipped: boolean) {
    if (
      !loaded ||
      loads.pending ||
      get(clipped ? 'cut' : 'full').getAttribute('aria-pressed') === 'true'
    )
      return
    try {
      show(loaded, clipped)
    } catch (error) {
      get('status').textContent = String(error)
    }
  }
  get('full').onclick = () => select(false)
  get('cut').onclick = () => select(true)
  const loads = latestRequest(),
    exports = latestRequest()
  const save = get('save') as HTMLButtonElement
  let disposed = false
  function exportDifference(): Promise<Blob | undefined> {
    if (disposed || !current) return Promise.resolve(undefined)
    const finish = exports.start()
    return new Promise((resolve, reject) => {
      right.toBlob(blob => {
        if (!finish()) return resolve(undefined)
        if (!blob) return reject(new Error('Unable to encode discrepancy image'))
        resolve(blob)
      }, 'image/png')
    })
  }
  save.onclick = async () => {
    try {
      const blob = await exportDifference()
      if (!blob || disposed) return
      const link = document.createElement('a')
      const url = URL.createObjectURL(blob)
      link.href = url
      link.download = 'spatial-discrepancy.png'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (error) {
      if (!disposed) get('status').textContent = String(error)
    }
  }
  const ready = renderer.init()
  async function load(source?: File) {
    exports.cancel()
    const finish = loads.start()
    get('status').textContent = current
      ? 'Reading fields… Showing the previous file.'
      : 'Reading fields…'
    let buffer: ArrayBuffer
    try {
      ;[buffer] = await Promise.all([
        source ? source.arrayBuffer() : fetch(sample).then(r => r.arrayBuffer()),
        ready,
      ])
    } catch (error) {
      if (finish()) get('status').textContent = String(error)
      return
    }
    if (!finish()) return
    try {
      show(
        {
          data: analyze(readMeshFields(new Uint8Array(buffer))),
          label: source?.name ?? 'Example · t = 0.4 · 16 steps',
        },
        false,
      )
    } catch (error) {
      get('status').textContent = String(error)
    }
  }
  get('open').onclick = () => file.click()
  file.onchange = () => {
    if (file.files?.[0]) void load(file.files[0])
    file.value = ''
  }
  get('example').onclick = () => void load()
  wire.onchange = () => {
    exports.cancel()
    current?.redraw()
  }
  const resize = new ResizeObserver(() => current?.redraw())
  resize.observe(left)
  const redrawCamera = () => current?.render()
  controls.addEventListener('change', redrawCamera)
  function dispose() {
    if (disposed) return
    disposed = true
    loads.dispose()
    exports.dispose()
    resize.disconnect()
    controls.removeEventListener('change', redrawCamera)
    controls.dispose()
    current?.dispose()
    current = undefined
    loaded = undefined
    for (const button of root.querySelectorAll('button')) button.onclick = null
    file.onchange = wire.onchange = null
    left.remove()
    root.remove()
  }
  return { root, ready: load(), exportDifference, dispose }
}
