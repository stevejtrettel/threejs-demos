// Mirror Vite's resolution of the addon's bare "three" import for TypeScript.
declare module 'three-study/addons/loaders/HDRLoader.js' {
  import { DataTextureLoader, type DataTextureLoaderTexData } from 'three-study';
  export class HDRLoader extends DataTextureLoader {
    parse(buffer: ArrayBuffer): DataTextureLoaderTexData;
  }
}
