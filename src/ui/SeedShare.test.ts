import { expect, it } from 'vitest'
import { climbSeed } from '../gameplay/Run'
import { formatSeed } from './SeedShare'

it.each([['0', 0], ['00002026', 2026], ['4294967295', 0xffffffff]] as const)(
  'shares seed %s as canonical decimal digits on the current origin', (raw, expected) => {
    const seed = climbSeed(raw)
    const base = 'http://127.0.0.1:4173/index.html?seed=9&state=unused#fragment'
    const formatted = formatSeed(seed, base)
    expect(formatted).toEqual({
      label: 'SEED ' + expected,
      query: '?seed=' + expected,
      link: 'http://127.0.0.1:4173/?seed=' + expected,
    })
    expect(climbSeed(new URL(formatted.link).searchParams.get('seed'))).toBe(seed)
  })

it('shares the resolved random seed even if the original query was invalid', () => {
  const active = climbSeed('4294967296')
  const { link } = formatSeed(active, 'https://tower.example/?seed=4294967296')
  expect(link).toBe('https://tower.example/?seed=' + active)
  expect(active).toBeGreaterThanOrEqual(0)
  expect(active).toBeLessThanOrEqual(0xffffffff)
})
