import { DataTexture, LinearFilter, RGFormat } from 'three-study';
import { visibilitySamples } from './visibility.ts';

export function occlusion() {
  const samples = visibilitySamples();
  const texture = new DataTexture(samples.values, samples.w, samples.h, RGFormat);
  texture.magFilter = texture.minFilter = LinearFilter;
  function update(angle: number) {
    samples.update(angle);
    texture.needsUpdate = true;
  }
  return { texture, update };
}
