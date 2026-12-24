import { expect, it } from 'vitest'

/* The rule that keeps online play possible: the game does not know that 3D or React exist. */
it('keeps src/core free of React, three.js and the scene', () => {
  const files = import.meta.glob('../../src/core/**/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
  expect(Object.keys(files).length).toBeGreaterThan(2)
  for (const [name, text] of Object.entries(files)) {
    for (const [, from] of text.matchAll(/from '([^']+)'/g)) expect(from, name).toMatch(/^(\.\/|chess\.js$)/)
  }
})
