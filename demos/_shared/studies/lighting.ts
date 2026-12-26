import * as T from 'three-study'
import { HDRLoader } from 'three-study/addons/loaders/HDRLoader.js'
import hdrURL from '../../../assets/hdri/studio.hdr?url'

export type Backdrop = 'plain' | 'room' | 'panorama'
export type Lighting = 'softboxes' | 'panorama' | 'none'

// Large luminous panels reflected in the glaze, separate from the background.
function softboxes(renderer: T.WebGLRenderer) {
  const stage = new T.Scene()
  stage.background = new T.Color(0x919caa)
  const plane = new T.PlaneGeometry()
  function panel(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    power: number,
    color: number,
  ) {
    const card = new T.Mesh(
      plane,
      new T.MeshBasicMaterial({
        color: new T.Color(color).multiplyScalar(power),
        side: T.DoubleSide,
      }),
    )
    card.position.set(x, y, z)
    card.scale.set(w, h, 1)
    card.lookAt(0, 0, 0)
    stage.add(card)
    return card.material
  }
  const cards = [
    panel(-4, -3, 6, 7, 4, 6, 0xfff1de),
    panel(0, 5, 2, 2, 9, 4, 0xe3f9ff),
    panel(5, -3, 1, 3, 7, 5, 0xffffff),
    panel(-3, 0, -5, 8, 5, 1.1, 0xe2eaff),
  ]
  const generator = new T.PMREMGenerator(renderer)
  const map = generator.fromScene(stage, 0.06)
  generator.dispose()
  plane.dispose()
  cards.forEach(c => c.dispose())
  return map
}

// The painted backdrop is deliberately independent of the incident light.
// In the room, intersect a camera ray with a virtual box. All shading is
// in room coordinates, so the floor, seams and skylight stay put on orbit.
function backdrop(roomBasis: T.Matrix3) {
  const paper = new T.ShaderMaterial({
    uniforms: {
      dark: { value: 0 },
      center: { value: new T.Vector2() },
      room: { value: false },
      basis: { value: roomBasis },
    },
    vertexShader: `
      varying vec2 p;
      varying vec3 ray;
      void main(){
        p = uv;
        ray = vec3((position.xy + vec2(projectionMatrix[2])) /
                   vec2(projectionMatrix[0][0], projectionMatrix[1][1]), -1.) * mat3(viewMatrix);
        gl_Position = vec4(position.xy,1.,1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      varying vec3 ray;
      uniform float dark;
      uniform vec2 center;
      uniform bool room;
      uniform mat3 basis;

      vec3 gallery(vec3 dir) {
        vec3 eye = basis * cameraPosition;
        vec3 d = basis * dir;
        vec3 halfSize = vec3(32., 24., 32.);
        vec3 t = (sign(d) * halfSize - eye) / (d + 1e-7);
        float hit = min(min(t.x,t.y),t.z);
        vec3 q = eye + hit * d;
        vec3 gap = halfSize - abs(q);
        float wall = step(t.x, t.z);
        float floorOrCeiling = step(t.y, min(t.x,t.z));
        float horizon = 1. - smoothstep(0., 0.22, gap.y);
        float seam = min(max(gap.x, gap.z), max(gap.y,min(gap.x,gap.z)));
        float shade = 0.66 + 0.19 * wall + 0.22 * (q.y / halfSize.y);
        // Reflected skylight and the wash of a tall window on one wall.
        float wash = exp(-pow(abs((q.z + 21.)/8.),2.) - pow(abs((q.y + 15.)/15.),2.));
        shade += 0.38 * wash + 0.16 * smoothstep(-30.,-16.,q.x);
        float pool = exp(-dot(q.xz,q.xz)/460.);
        shade = mix(shade,0.42 + 0.50 * pool, floorOrCeiling);
        shade -= 0.25 * exp(-max(seam,0.) * 0.45);
        shade -= 0.08 * horizon * (1. - floorOrCeiling);
        vec3 day = vec3(.685,.705,.703) + shade * vec3(.289,.27,.24);
        vec3 night = vec3(.015,.027,.048) + shade * vec3(.127,.16,.18);
        return mix(day, night, dark);
      }

      void main(){
        float glow = 1. - smoothstep(0., .89, length(p-center));
        vec3 paper = mix(vec3(.914,.91,.88),vec3(.999,.996,.98),glow);
        vec3 slate = mix(vec3(.031,.054,.088),vec3(.115,.19,.227),glow);
        float grain = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
        vec3 color = room ? gallery(normalize(ray)) : mix(paper,slate,dark);
        gl_FragColor = vec4(color + (grain - .5)*.013,1.);
      }`,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
  })
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), paper)
  mesh.frustumCulled = false
  mesh.renderOrder = -100
  return mesh
}

export type Environment = {
  dark: boolean
  backdrop: Backdrop
  lighting: Lighting
  rotation: number
  blur: number
  strength?: number
  image?: File | undefined
}

export function environment(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  home: T.Quaternion,
  invalidate: () => void,
  signal: AbortSignal,
  status: (message: string) => void,
) {
  const studio = softboxes(renderer)
  const basis = new T.Matrix4().makeRotationFromQuaternion(home.clone().invert())
  basis.premultiply(new T.Matrix4().makeRotationX(-0.39))
  basis.premultiply(new T.Matrix4().makeRotationY(0.72))
  const background = backdrop(new T.Matrix3().setFromMatrix4(basis))
  scene.add(background)
  const { uniforms } = background.material
  let panorama: T.Texture | undefined
  let source: File | undefined
  let request = 0
  let loading = false
  let current: Environment

  async function loadImage(file?: File) {
    const id = ++request
    const url = file ? URL.createObjectURL(file) : hdrURL
    loading = true
    status('Loading panorama…')
    try {
      const hdr = !file || /\.hdr$/i.test(file.name)
      const texture = hdr
        ? await new HDRLoader().loadAsync(url)
        : await new T.TextureLoader().loadAsync(url)
      if (signal.aborted || id !== request) {
        texture.dispose()
        return
      }
      texture.mapping = T.EquirectangularReflectionMapping
      if (!hdr) texture.colorSpace = T.SRGBColorSpace
      panorama = texture
      status('')
      apply(current)
    } catch {
      if (
        !signal.aborted &&
        id === request &&
        (current.lighting === 'panorama' || current.backdrop === 'panorama')
      ) {
        status('Cannot read panorama. Try a 2∶1 HDR, JPEG or PNG.')
      }
    } finally {
      if (file) URL.revokeObjectURL(url)
      if (id === request) loading = false
    }
  }

  function apply(state: Environment) {
    current = state
    const { dark, backdrop, lighting, rotation, blur } = state
    const photo = backdrop === 'panorama'
    const hdr = lighting === 'panorama'
    const needsImage = hdr || photo
    if (source !== state.image) {
      request++
      loading = false
      source = state.image
      panorama?.dispose()
      panorama = undefined
    }
    if (needsImage && !panorama && !loading) void loadImage(source)
    if (!needsImage) status('')
    const angle = (rotation * Math.PI) / 180
    const spin = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), angle)
    scene.backgroundRotation.setFromQuaternion(home.clone().multiply(spin))
    scene.environmentRotation.setFromQuaternion(
      hdr && panorama ? home.clone().multiply(spin) : spin,
    )
    scene.background = photo && panorama ? panorama : null
    scene.backgroundBlurriness = blur
    scene.backgroundIntensity = dark ? 0.28 : 1.2
    scene.environment = lighting === 'none' ? null : hdr && panorama ? panorama : studio.texture
    scene.environmentIntensity =
      (state.strength ?? 1) * (hdr && panorama ? 1.25 : dark ? 0.63 : 0.82)
    background.visible = scene.background === null
    uniforms.dark!.value = Number(dark)
    uniforms.room!.value = backdrop === 'room'
    invalidate()
  }
  signal.addEventListener('abort', () => {
    studio.dispose()
    panorama?.dispose()
  })
  return { apply, center: uniforms.center!.value as T.Vector2 }
}

// A small, authored lit sphere. The two lobes are fixed in *view* space.
// The resulting illustration can be compared with the live reflections.
export function litSphere() {
  const n = 256,
    pixels = new Uint16Array(n * n * 4)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const a = (2 * (x + 0.5)) / n - 1,
        b = (2 * (y + 0.5)) / n - 1
      const z = Math.sqrt(Math.max(0, 1 - a * a - b * b))
      const linear =
        0.18 +
        0.88 * Math.max(0, 0.68 * z - 0.52 * a + 0.56 * b) +
        0.55 * (1 - z) ** 3 +
        0.62 * Math.max(0, a - 0.3 * b) ** 4
      const shine =
        2.7 * Math.exp(-((a + 0.41) ** 2 * 32 + (b - 0.48) ** 2 * 92)) +
        0.43 * Math.exp(-((a - 0.8) ** 2 * 220 + (b - 0.12) ** 2 * 6))
      const k = 4 * (y * n + x)
      pixels[k] = T.DataUtils.toHalfFloat(linear + shine)
      pixels[k + 1] = T.DataUtils.toHalfFloat(linear + shine)
      pixels[k + 2] = T.DataUtils.toHalfFloat(linear * 1.03 + shine)
      pixels[k + 3] = T.DataUtils.toHalfFloat(1)
    }
  const texture = new T.DataTexture(pixels, n, n, T.RGBAFormat, T.HalfFloatType)
  texture.minFilter = texture.magFilter = T.LinearFilter
  texture.needsUpdate = true
  return texture
}

// An empty input selects the bundled HDR. Files stay local to the browser.
export const imagePicker = `
  <div class="panorama-file" hidden>
    <label>2∶1 panorama<input type="file" accept=".hdr,.jpg,.jpeg,.png" title="Choose a local HDR, JPEG or PNG"></label>
    <button type="button" hidden>Restore studio HDR</button>
  </div>`

export function panoramaFile(root: HTMLElement, enabled: boolean) {
  const picker = root.querySelector<HTMLElement>('.panorama-file')!
  const input = picker.querySelector('input')!
  const reset = picker.querySelector('button')!
  picker.hidden = !enabled
  reset.hidden = !input.files?.length
  reset.onclick = () => {
    input.value = ''
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }
  return input.files?.[0]
}
