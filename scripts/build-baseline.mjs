/**
 * Precomputes the equilibrated healthy adult and writes it to
 * src/engine/baseline.json.
 *
 * Settling a patient from the default state takes a few seconds, which is far
 * too long to do on first paint. Every scenario starts from this same healthy
 * person, so it is computed once here instead. `baseline.test.ts` asserts the
 * cached value still matches a fresh equilibration, so it cannot silently go
 * stale when the engine changes.
 */
import { writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const { defaultParams } = await import('../src/engine/constants.ts')
const { equilibrate } = await import('../src/engine/model.ts')

const t0 = Date.now()
const state = equilibrate(defaultParams())
// Strip the solver warm-start cache; it is an implementation detail.
const clean = Object.fromEntries(
  Object.entries(state).filter(([k]) => !k.startsWith('_')),
)
writeFileSync(join(root, 'src', 'engine', 'baseline.json'), JSON.stringify(clean, null, 1))
console.log(
  `baseline.json written in ${Date.now() - t0} ms — MAP ${state.map.toFixed(1)}, ` +
    `CO ${state.co.toFixed(2)}, GFR ${(state.gfr * 1000).toFixed(0)}`,
)
