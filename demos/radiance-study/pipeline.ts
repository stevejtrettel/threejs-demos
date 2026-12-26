import * as T from 'three-study/webgpu'
import {
  pass,
  mrt,
  output,
  diffuseColor,
  normalView,
  velocity,
  vec4,
  uniform,
  mix,
} from 'three-study/tsl'
import { ssgi } from 'three-study/addons/tsl/display/SSGINode.js'
import { traa } from 'three-study/addons/tsl/display/TRAANode.js'
import { bloom } from 'three-study/addons/tsl/display/BloomNode.js'
import { dof } from 'three-study/addons/tsl/display/DepthOfFieldNode.js'

export function pipeline(renderer: T.WebGPURenderer, scene: T.Scene, camera: T.PerspectiveCamera) {
  const pipe = new T.RenderPipeline(renderer)
  const base = pass(scene, camera)
  base.setMRT(mrt({ output, diffuseColor, normalView, velocity }))
  const beauty = base.getTextureNode('output')
  const depth = base.getTextureNode('depth')
  const motion = base.getTextureNode('velocity')
  const albedo = base.getTextureNode('diffuseColor')
  const light = ssgi(beauty, depth, base.getTextureNode('normalView'), camera)
  light.sliceCount.value = 2
  light.stepCount.value = 8
  light.radius.value = 2.4
  light.thickness.value = 0.12
  light.giIntensity.value = 6
  light.aoIntensity.value = 1.35
  const bounce = albedo.rgb.mul(light.getGINode())
  const lit = beauty.rgb.mul(light.getAONode()).add(bounce)
  const diagnostic = uniform(0)
  const focus = uniform(10)

  // Separate node graphs so the cost of SSGI actually disappears in the
  // direct and baked views. Temporal history is local to each graph.
  function finish(color: T.Node) {
    const temporal = traa(color, depth, motion, camera)
    // r187 constructs a vec4 node but its addon declaration omits the output type.
    const blur = dof(temporal, base.getViewZNode(), focus, 3, 1.55) as ReturnType<typeof dof> &
      T.Node<'vec4'>
    const glow = bloom(temporal, 0.075, 0.38, 1.3)
    return {
      sharp: temporal.add(glow),
      soft: glow.add(blur),
      dispose() {
        temporal.dispose()
        blur.dispose()
        glow.dispose()
      },
    }
  }
  const dynamic = finish(vec4(mix(lit, bounce.mul(3), diagnostic), 1))
  const fixed = finish(beauty)
  function configure(mode: string, blur: boolean) {
    diagnostic.value = Number(mode === 'bounce')
    const graph = mode === 'ssgi' || mode === 'bounce' ? dynamic : fixed
    const next = blur && mode !== 'bounce' ? graph.soft : graph.sharp
    if (pipe.outputNode !== next) {
      pipe.outputNode = next
      pipe.needsUpdate = true
    }
  }
  return {
    render: () => pipe.render(),
    configure,
    focus,
    dispose() {
      for (const pass of [pipe, fixed, dynamic, light, base]) pass.dispose()
    },
  }
}
