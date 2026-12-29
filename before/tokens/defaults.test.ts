import { describe, expect, it } from '@jest/globals'
import { readFileSync } from 'node:fs'

import { resolveTheme } from '../theme/resolve'
import { demoProductThemes } from '../theming/themes'
import { breakpoints, dark, light } from './defaults'

// The declarations in one block of kanso-ui-core's tokens.css. Its formatter breaks
// a long value over lines, so whitespace is folded back to what the value
// says.
function declarations(block: string): Record<string, string> {
  return Object.fromEntries(
    [...block.matchAll(/(--kui-[\w-]+):([^;]+);/gu)].map(([, name, value]) => [
      name,
      value
        .replaceAll(/\s+/gu, ' ')
        .replaceAll('( ', '(')
        .replaceAll(' )', ')')
        .trim(),
    ]),
  )
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

const css = readFileSync(
  require.resolve('@kanso-labs/kanso-ui-core/tokens.css'),
  'utf8',
).replaceAll(/\/\*[\s\S]*?\*\//gu, '')

// The bodies of the rules tokens.css writes for one selector, in order: the
// one at the top level, then the one under the dark scheme's media query. No
// value holds a brace, so a body ends at the first one.
function blocksOf(selector: string): string[] {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/gu)].flatMap(
    ([, prelude = '', body = '']) =>
      prelude.trim() === selector ? [body] : [],
  )
}

// `:root` holds the defaults, in the light scheme and under the dark one.
const [rootBlock = '', darkBlock = ''] = blocksOf(':root')
// The sample product theme kanso-ui-core ships for tests and stories.
const violet = demoProductThemes.violet.productTheme
const root = declarations(rootBlock)
const darkColors = declarations(darkBlock)

describe('the token defaults', () => {
  it('declare every property tokens.css does, at its light value', () => {
    expect(Object.keys(root).length).toBeGreaterThan(0)
    expect(light).toEqual(root)
  })

  it('take the dark colours tokens.css declares under a dark scheme', () => {
    expect(Object.keys(darkColors).length).toBeGreaterThan(0)
    expect(dark).toEqual({ ...root, ...darkColors })
  })

  it('read the two :root blocks alone, whatever rules follow them', () => {
    expect(blocksOf(':root')).toHaveLength(2)
  })

  it.each([
    ['light', light],
    ['dark', dark],
    ['a product’s light', violet.light],
    ['a product’s dark', violet.dark],
  ])(
    'hold values the theme resolver reads without a problem in %s',
    (_, theme) => {
      expect(resolveTheme(theme).problems).toEqual([])
    },
  )

  it('resolve a product’s own colours, not the base’s, in each scheme', () => {
    expect(violet.light['--kui-color-primary']).not.toBe(
      light['--kui-color-primary'],
    )
    expect(violet.dark['--kui-color-primary']).not.toBe(
      dark['--kui-color-primary'],
    )
    expect(resolveTheme(violet.light).theme.colors.primary).toBe(
      violet.light['--kui-color-primary'],
    )
    expect(resolveTheme(violet.dark).theme.colors.primary).toBe(
      violet.dark['--kui-color-primary'],
    )
  })

  it('carry the breakpoints in dp, as tokens.json gives them', () => {
    const source: unknown = JSON.parse(
      readFileSync(
        require.resolve('@kanso-labs/kanso-ui-core/tokens.json'),
        'utf8',
      ),
    )
    const layout = isRecord(source) ? source.layout : undefined
    const group = isRecord(layout) ? layout.breakpoint : undefined
    const expected = Object.fromEntries(
      Object.entries(isRecord(group) ? group : {}).flatMap(([key, token]) =>
        isRecord(token) && typeof token.$value === 'string'
          ? [[key, Number.parseFloat(token.$value)]]
          : [],
      ),
    )

    expect(Object.keys(expected).length).toBeGreaterThan(0)
    expect(breakpoints).toEqual(expected)
  })
})
