// node experiments/studio/check.mjs runs every check at once and compares what it prints with what must hold.
import { spawn } from 'node:child_process'
const must = {
  bending: [/reference +(.*?) +max/, /A +1 1 2 3 4 5 5 6 7 7 7 +max diff 0/],
  'motion-test': [/keeps the state: 1\.0 5/, /only the motion: 2\.0 hit the wall true/, /whole gesture: 4\.0 → -0\.9/],
  'history-test': [/corrupted 0 .*back to start true redo true saved and reloaded true/, /\+2: 210 then −2: 201 \| other order: 120/, /accepted false state kept true/],
  async: [/mismatched 0 did not settle 0/],
  family: [/mismatched 0 wrong final 0 .*\[ 1 \]/],
  drag: [/repo orbit client: pictures while moving 0/, /final 94 of 94/],
  'recent-test': [/at once 10\.00/, /after a pause 0\.00/],
  'expression-test': [/\[ true, true, true, true, true, true \]/, /Unknown “alert”/],
  'linkage-check': [/L=3 \{\} +1\.000/, /L=2\.2 \{\} +1\.000/, /rod":1\} +1\.000/, /order 2\.0/, /speed 1\.0000000000/],
  'gradient-check': [/2\.43656581/, /1\.90614034/],
  'ports-check': [/speed 1\.83 \(expected 1\.83\)/, /-0\.500000 \+ 0\.500000i/, /2\.000000 3\.000000 7\.000000 tiles 1500 distinct 1500/, /helix chord error \d\.\de-(0?[89]|1\d)/],
  'three-check': [/χ 2 field stays in range true/, /points 480 area lost \/ 2πt (0\.99|1\.00)/, /escaped over the edge/],
}
const run = name => new Promise(done => { let out = ''; const p = spawn(process.execPath, [`${import.meta.dirname}/checks/${name}.ts`]); const stop = setTimeout(() => p.kill(), 55000)
  p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d); p.on('close', code => { clearTimeout(stop); done({ name, code, out, missing: must[name].filter(r => !r.test(out)) }) }) })
const results = await Promise.all(Object.keys(must).map(run))
for (const { name, code, out, missing } of results) { const ok = code === 0 && !missing.length; console.log(ok ? 'ok  ' : 'FAIL', name); if (!ok) console.log(missing.map(String).join('\n'), '\n' + out.slice(0, 1500)) }
process.exitCode = results.some(r => r.code !== 0 || r.missing.length) ? 1 : 0
