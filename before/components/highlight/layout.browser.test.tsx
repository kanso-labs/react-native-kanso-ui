/// <reference lib="dom" />
import type { ReactElement } from 'react'
import type { RootTag } from 'react-native'

import { AppRegistry, View } from 'react-native'
import { afterEach, describe, expect, it } from 'vitest'

import type { KuiTheme } from '../../tokens/defaults'

import { Highlight } from '.'
import { I18nProvider } from '../../i18n/provider'
import { ThemeScope } from '../../theme-scope'
import { LARGE_TEXT, RIGHT_TO_LEFT } from '../../theming/samples'
import { Text } from '../text'

// Highlight as laid out, which Jest cannot measure: the mark drawn inline in
// its line, underlined, at the text's own size and line; a mark inside a long
// word that wraps kept inside the column on every line, at a phone's width and
// at twice the text; and right to left, the first word's mark at the right.
// In Chromium, through `npm run test:storybook`.

const containers: HTMLElement[] = []

// A phone's column.
const PHONE = 360

// No writing direction of its own: the page's, left to right.
const LEFT_TO_RIGHT = {}

// No overrides: the scheme's own values.
const NO_THEME: KuiTheme = {}

const LONG_WORDS =
  'Dokumentationsverwaltungsbereich und Benutzeroberflächengestaltungsrichtlinien'

afterEach(() => {
  for (const container of containers.splice(0)) {
    container.remove()
  }
})

function line({
  locale = 'en-US',
  query,
  rtl = false,
  text,
  theme = NO_THEME,
}: {
  readonly locale?: string
  readonly query: string
  readonly rtl?: boolean
  readonly text: string
  readonly theme?: KuiTheme
}) {
  return (
    <ThemeScope theme={theme}>
      <I18nProvider locale={locale}>
        <View {...(rtl ? RIGHT_TO_LEFT : LEFT_TO_RIGHT)} testID="column">
          <Text testID="line" variant="bodyLarge">
            <Highlight query={query}>{text}</Highlight>
          </Text>
        </View>
      </I18nProvider>
    </ThemeScope>
  )
}

// The marks a line draws: the spans nested in the Highlight's own.
function marksIn(container: HTMLElement) {
  const root = container.querySelector('[data-testid="line"]')
  if (!(root instanceof HTMLElement)) {
    throw new TypeError('expected the line')
  }
  const marks = [...root.querySelectorAll('span span')].filter(
    (node): node is HTMLElement => node instanceof HTMLElement,
  )
  return { marks, root }
}

// Renders `element` into a container of its own, `width` wide.
async function mounted(name: string, element: ReactElement, width = PHONE) {
  const container = document.createElement('div')
  container.style.width = `${String(width)}px`
  document.body.append(container)
  containers.push(container)
  AppRegistry.registerComponent(name, () => () => element)
  AppRegistry.runApplication(name, {
    initialProps: {},
    // React Native Web takes the element to render into where React Native
    // takes a native root's tag, which its types alone describe.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- see above
    rootTag: container as unknown as RootTag,
  })
  await settled()

  return container
}

async function nextFrame() {
  await new Promise((resolve) => requestAnimationFrame(resolve))
}

// Frames for React Native Web to apply the styles a render set.
async function settled() {
  await document.fonts.ready
  for (let frame = 0; frame < 4; frame += 1) {
    // oxlint-disable-next-line no-await-in-loop -- one frame after another
    await nextFrame()
  }
}

describe('Highlight in Chromium', () => {
  it('draws the mark inline, underlined, at the text’s own size and weight', async () => {
    const container = await mounted(
      'highlight-inline',
      line({ query: 'plan', text: 'Open the reading plan before the next' }),
    )
    const { marks, root } = marksIn(container)
    expect(marks).toHaveLength(1)
    const mark = marks.at(0)
    if (mark === undefined) {
      throw new Error('expected a mark')
    }
    const drawn = getComputedStyle(mark)
    const around = getComputedStyle(root)
    expect(mark.textContent).toBe('plan')
    expect(drawn.textDecorationLine).toBe('underline')
    expect(drawn.fontSize).toBe(around.fontSize)
    expect(drawn.fontWeight).toBe(around.fontWeight)
    expect(drawn.borderTopLeftRadius).toBe('4px')
    expect(mark.getClientRects()).toHaveLength(1)
    const box = mark.getBoundingClientRect()
    const text = root.getBoundingClientRect()
    expect(box.top).toBeGreaterThanOrEqual(text.top - 0.5)
    expect(box.bottom).toBeLessThanOrEqual(text.bottom + 0.5)
  })

  it('keeps a mark in a long word inside the column on every line, at a phone’s width and at twice the text', async () => {
    for (const [name, theme] of [
      ['highlight-long', NO_THEME],
      ['highlight-long-large', LARGE_TEXT],
    ] as const) {
      // oxlint-disable-next-line no-await-in-loop -- one line at a time
      const container = await mounted(
        name,
        line({
          locale: 'de-DE',
          query: 'verwaltung gestaltung',
          text: LONG_WORDS,
          theme,
        }),
      )
      const column = container.getBoundingClientRect()
      const { marks, root } = marksIn(container)
      expect(marks.map((mark) => mark.textContent)).toEqual([
        'verwaltung',
        'gestaltung',
      ])
      expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth + 1)
      for (const mark of marks) {
        const rects = [...mark.getClientRects()]
        expect(rects.length).toBeGreaterThan(0)
        for (const rect of rects) {
          expect(rect.left).toBeGreaterThanOrEqual(column.left - 0.5)
          expect(rect.right).toBeLessThanOrEqual(column.right + 0.5)
        }
      }
    }
  })

  it('marks the first word at the right, right to left', async () => {
    const container = await mounted(
      'highlight-rtl',
      line({
        locale: 'ar-EG',
        query: 'خطة',
        rtl: true,
        text: 'خطة القراءة',
      }),
    )
    const { marks, root } = marksIn(container)
    expect(marks).toHaveLength(1)
    const box = marks.at(0)?.getBoundingClientRect()
    const text = root.getBoundingClientRect()
    if (box === undefined) {
      throw new Error('expected a mark')
    }
    expect(box.right).toBeGreaterThan((text.left + text.right) / 2)
    expect(text.right).toBeCloseTo(container.getBoundingClientRect().right, 0)
  })
})
