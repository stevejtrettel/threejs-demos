import * as T from 'three-study'

// The single directional light has a 12-unit square orthographic frustum,
// 24 units deep. A sun of angular radius a casts a penumbra of radius
// tan(a) * (receiver depth - blocker depth) in the shadow plane.
export const shadowWidth = 12,
  shadowDepth = 24
const filter = `
  vec2 disk(int i, int n, float phase) {
    float angle = 2.39996323 * float(i) + phase;
    return vec2(cos(angle),sin(angle)) * sqrt((float(i)+.5)/float(n));
  }
  float studyShadow(sampler2D depths, vec3 p, float slope) {
    if (slope <= 0.) return step(p.z, texture2D(depths, p.xy).r);
    float phi = 6.283185 * fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    float sum = 0., count = 0.;
    for (int i=0; i<16; i++) {
      float z = texture2D(depths, p.xy + slope * .2 * disk(i,16,phi)).r;
      if(z < p.z) { sum += p.z-z; count++; }
    }
    if(count < .5) return 1.;
    float radius = max(.0006, slope * sum / count);
    float light = 0.;
    for (int i=0; i<40; i++) {
      float z = texture2D(depths,p.xy + radius * disk(i,40,phi)).r;
      light += step(p.z,z);
    }
    return light / 40.;
  }
`

// Keep the engine's bias, bounds, intensity and receiver toggle. Only the
// room and the enamel shader use this patch. It targets r187's depth test.
const shadowChunk = T.ShaderChunk.shadowmap_pars_fragment
const test = 'shadow = step( shadowCoord.z, depth );'
if (!shadowChunk.includes(test))
  throw new Error('Check the shadow filter against the study version of Three.js.')
export const softShadows =
  filter +
  shadowChunk.replace(test, 'shadow = studyShadow(shadowMap, shadowCoord.xyz, shadowRadius);')

export function makeRoom() {
  const plaster = new T.MeshStandardMaterial({ roughness: 1 })
  const contacts = { value: 1 }
  plaster.onBeforeCompile = shader => {
    shader.uniforms.contacts = contacts
    shader.vertexShader =
      'varying vec3 roomPoint;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nroomPoint=(modelMatrix * vec4(position,1.)).xyz;',
      )
    shader.fragmentShader =
      'varying vec3 roomPoint; uniform float contacts;\n' +
      shader.fragmentShader.replace('#include <shadowmap_pars_fragment>', softShadows).replace(
        '#include <opaque_fragment>',
        `
        // Soft falloff at the three joints and under the two test spheres.
        vec3 gap = max(vec3(4.-roomPoint.x,roomPoint.y,roomPoint.z+2.3),0.);
        float joint = min(gap.x+gap.y,min(gap.y+gap.z,gap.z+gap.x));
        float left = distance(roomPoint,vec3(-2.28,0.,1.05));
        float right = distance(roomPoint,vec3(1.85,0.,1.05));
        float shade = .36*exp(-3.*joint) + .2*exp(-18.*joint);
        shade += contacts * (.88*exp(-left*5.) + .8*exp(-right*9.)
          + .15*exp(-.76*dot(roomPoint,roomPoint)));
        float grain = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
        outgoingLight *= (1. - shade) * (.45 + .55*exp(-.067*dot(roomPoint,roomPoint)) + .035*(grain-.5));
        #include <opaque_fragment>
      `,
      )
  }
  const plane = new T.PlaneGeometry(1, 1)
  const wall = new T.Mesh(plane, plaster)
  wall.position.set(-8, 9, -2.3)
  wall.scale.set(24, 18, 1)
  const side = new T.Mesh(plane, plaster)
  side.position.set(4, 9, 9.7)
  side.rotation.y = -Math.PI / 2
  side.scale.set(24, 18, 1)
  const floor = new T.Mesh(plane, plaster)
  floor.position.set(-8, 0, 9.7)
  floor.rotation.x = -Math.PI / 2
  floor.scale.set(24, 24, 1)
  return { floor, wall, side, plaster, contacts }
}
