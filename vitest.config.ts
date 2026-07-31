import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // The physiology tests settle patients over simulated weeks; several take
    // tens of seconds. The default 5 s limit fails them as timeouts, which
    // reads as a physiology regression when nothing is wrong.
    testTimeout: 300_000,
    hookTimeout: 300_000,
  },
})
