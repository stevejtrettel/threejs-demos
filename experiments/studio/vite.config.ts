import path from 'node:path'
import { defineConfig } from 'vite'

const root = import.meta.dirname, repo = path.resolve(root, '../..')
// PORT=5201 npx vite --config experiments/studio/vite.config.ts
export default defineConfig({
  root, cacheDir: path.join(repo, 'node_modules/.vite-studio'),
  optimizeDeps: { exclude: ['three-study'] },
  worker: { format: 'es' },
  server: { port: Number(process.env.PORT ?? 5200), strictPort: true, fs: { allow: [repo] } },
  assetsInclude: ['**/*.hdr'],
  // Addons import "three" by name. Keep them on the pinned revision, as in the root config.
  plugins: [{ name: 'study-three-addons', enforce: 'pre', resolveId(id, importer) {
    if (importer?.includes('/node_modules/three-study/') && ['three', 'three/webgpu', 'three/tsl'].includes(id))
      return this.resolve(id.replace('three', 'three-study'), importer, { skipSelf: true })
  } }],
})
