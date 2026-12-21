import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'vite'

test('Vite bundles the real public import for a browser and module worker', async () => {
  const { output } = await build({
    logLevel: 'error',
    build: { write: false, rollupOptions: { input: 'test/kit/browser/index.html' } },
  })
  const main = output.find(item => item.type === 'chunk' && item.isEntry)
  assert.ok(main)
  assert.ok(Object.keys(main.modules).some(path => path.endsWith('/kit/math/maps.ts')))
  for (const chunk of output.filter(item => item.type === 'chunk')) {
    assert.ok(!Object.keys(chunk.modules).some(path => /node_modules\/three(-study)?\//.test(path)))
  }
  assert.ok(output.some(item => item.type === 'asset' && /worker.*\.js$/.test(item.fileName)))
})

for (const [demo,entry] of [['saddle-geodesic','problems/index'],['moving-apocenter','functions/flow']])
test(demo+' ships the solver notice and uses no Three.js runtime', async () => {
  const { output } = await build({
    logLevel: 'error',
    build: { write: false, rollupOptions: { input: 'demos/'+demo+'/main.ts' } },
  })
  const chunks = output.filter(item => item.type === 'chunk')
  assert.ok(chunks.some(item => item.code.includes('Copyright (c) 2004, Ernst Hairer')))
  const modules = chunks.flatMap(chunk => Object.keys(chunk.modules))
  assert.ok(modules.some(id => id.endsWith('/kit/math/'+entry+'.ts')))
  assert.ok(!modules.some(id => /node_modules\/three(-study)?\//.test(id)))
})

for (const demo of ['saddle','unwind','associate-geodesic','hopf-links','figure-eight','pythagorean','geodesic-boards']) test(demo + ' bundles both kit entries and only the pinned Three.js revision', async () => {
  const { output } = await build({
    logLevel: 'error',
    build: { write: false, minify: false, rollupOptions: { input: 'demos/' + demo + '/main.ts' } },
  })
  const modules = output.flatMap(item => item.type === 'chunk' ? Object.keys(item.modules) : [])
  const model = demo === 'associate-geodesic' ? '/kit/math/problems/index.ts'
    : demo === 'geodesic-boards' ? '/kit/math/geodesics.ts'
    : demo === 'pythagorean' ? '/kit/math/regularize/switching.ts'
    : demo === 'figure-eight' ? '/kit/math/integrate/trajectory.ts'
    : demo === 'hopf-links' ? '/kit/math/hopf.ts' : '/kit/three/sheet.ts'
  if (demo === 'associate-geodesic' || demo === 'figure-eight' || demo === 'pythagorean' || demo === 'geodesic-boards') {
    assert.ok(output.some(item => item.type === 'chunk' && item.code.includes('Copyright (c) 2004, Ernst Hairer')))
  }
  for (const path of ['/kit/math/maps.ts', model, '/kit/three/tube.ts',
    '/node_modules/three-study/build/three.webgpu.js']) {
    assert.ok(modules.some(id => id.endsWith(path)), path)
  }
  assert.ok(!modules.some(id => id.includes('/node_modules/three/')))
  assert.equal(output.some(item => item.fileName.endsWith('.hdr')), demo !== 'unwind' && demo !== 'associate-geodesic')
})

test('light-cone isolates the solver in a worker and ships its notice with the demo', async () => {
  const { output } = await build({
    logLevel: 'error',
    build: { write: false, rollupOptions: { input: 'demos/light-cone/main.ts' } },
  })
  const worker = output.find(item => item.type === 'asset' && /worker.*\.js$/.test(item.fileName))
  assert.ok(worker)
  assert.ok(output.some(item => item.type === 'chunk' && item.code.includes('Copyright (c) 2004, Ernst Hairer')))
  const modules = output.flatMap(item => item.type === 'chunk' ? Object.keys(item.modules) : [])
  assert.ok(modules.some(id => id.endsWith('/node_modules/three-study/build/three.webgpu.js')))
  assert.ok(!modules.some(id => id.includes('/node_modules/three/') || id.endsWith('/dop853.ts')))
})

test('falling triangles ships the survey, license and three independent workers',async()=>{
  const {output}=await build({
    logLevel:'error',
    build:{write:false,rollupOptions:{input:'demos/falling-triangles/main.ts'}},
  })
  assert.ok(output.some(a=>a.type==='asset' && a.fileName.endsWith('.bin') && a.source.length===680652))
  for(const name of ['orbit','survey','raster'])assert.ok(output.some(a=>a.type==='asset' && a.fileName.includes(name+'.worker')))
  assert.ok(output.some(a=>a.type==='chunk' && a.code.includes('Copyright (c) 2004, Ernst Hairer')))
})

for (const [demo,entry] of [['field-sensor','discrete/poisson'],['stable-area','continuation/implicit'],['sphere-heat','discrete/surface']])
test(demo+' bundles the public mathematics independently of Three.js', async () => {
  const { output } = await build({
    logLevel:'error',
    build:{write:false,rollupOptions:{input:'demos/'+demo+'/main.ts'}},
  })
  const modules = output.flatMap(item => item.type==='chunk' ? Object.keys(item.modules) : [])
  assert.ok(modules.some(id=>id.endsWith('/kit/math/'+entry+'.ts')))
  assert.ok(!modules.some(id=>/node_modules\/three(-study)?\//.test(id)))
})
