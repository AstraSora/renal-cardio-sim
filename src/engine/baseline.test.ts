import { expect, test } from 'vitest'
import { defaultParams } from './constants'
import { equilibrate, healthyBaseline } from './model'

/**
 * The cached baseline is a build artefact. If the engine changes and the cache
 * is not regenerated, every scenario would silently start from the wrong
 * patient — so assert the two still agree.
 */
test('cached baseline matches a fresh equilibration', { timeout: 120000 }, () => {
  const fresh = equilibrate(defaultParams())
  const cached = healthyBaseline()
  for (const key of ['map', 'co', 'hr', 'gfr', 'serumNa', 'serumK', 'creatinine', 'ecfWater'] as const) {
    const a = fresh[key]
    const b = cached[key]
    expect(
      Math.abs(a - b) <= Math.max(Math.abs(a) * 0.01, 1e-4),
      `${key}: cached ${b} vs fresh ${a} — run \`npm run build:baseline\``,
    ).toBe(true)
  }
})
