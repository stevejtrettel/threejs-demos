import path from 'node:path'
import { defineConfig } from 'vite'

const root = import.meta.dirname
const repository = path.resolve(root, '../..')

// npx vite --config experiments/page/vite.config.ts, then http://localhost:5226
export default defineConfig({
  root,
  cacheDir: path.join(repository, 'node_modules/.vite-page'),
  // The older mathematics in src/ imports by this name.
  resolve: { alias: { '@': path.join(repository, 'src') } },
  optimizeDeps: { exclude: ['three-study'] },
  server: { port: 5226, strictPort: true, fs: { allow: [repository] } },
  assetsInclude: ['**/*.hdr'],
  // Addons import "three" by name. Keep them on the pinned revision, as in the root config.
  plugins: [{
    name: 'study-three-addons',
    enforce: 'pre',
    resolveId(id, importer) {
      if (importer?.includes('/node_modules/three-study/') && ['three', 'three/webgpu', 'three/tsl'].includes(id)) {
        return this.resolve(id.replace('three', 'three-study'), importer, { skipSelf: true })
      }
      return undefined
    },
  }],
})
