/// <reference lib="dom" />
import type { ReactElement } from 'react'
import type { RootTag } from 'react-native'

import { AppRegistry, View } from 'react-native'
import { afterEach, describe, expect, it } from 'vitest'

import type { ProgressRingSize } from '.'
import type { KuiTheme } from '../../tokens/defaults'

import { ProgressRing } from '.'
import { I18nProvider } from '../../i18n/provider'
import { ThemeScope } from '../../theme-scope'
import { LARGE_TEXT, RIGHT_TO_LEFT } from '../../theming/samples'

// ProgressRing as laid out, which Jest cannot measure: each size's diameter;
// the number clear of the stroke at rest, "10,000" at its style's size, a
// longer number set smaller, and at twice
// the text in a ring held to a phone's width, where the ring is no wider
// than its container; and right to left, the drawing turned as it is left to
// right. In Chromium, through `npm run test:storybook`.

const containers: HTMLElement[] = []

// A phone's column, and one wider than either ring.
const PHONE = 360
const WIDE = 600

// No writing direction of its own: the page's, left to right.
const LEFT_TO_RIGHT = {}

// No overrides: the scheme's own values.
const NO_THEME: KuiTheme = {}

const STROKES = { lg: 16, md: 14 } as const

afterEach(() => {
  for (const container of containers.splice(0)) {
    container.remove()
  }
})

function byTestId(container: HTMLElement, testID: string) {
  const node = container.querySelector(`[data-testid="${testID}"]`)
  if (!(node instanceof Element)) {
    throw new TypeError(`expected ${testID}`)
  }
  return node
}

// Renders `element` into a container of its own, `width` wide.
async function mounted(name: string, element: ReactElement, width = WIDE) {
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

// How far the number's farthest corner reaches past the inside edge of the
// stroke, in px: at most zero when it is clear of it.
function overlapOfStroke(container: HTMLElement, size: ProgressRingSize) {
  const box = byTestId(container, 'ring').getBoundingClientRect()
  const number = byTestId(
    container,
    'progress-ring-number',
  ).getBoundingClientRect()
  const centreX = box.left + box.width / 2
  const centreY = box.top + box.height / 2
  const stroke = (STROKES[size] * box.width) / (size === 'md' ? 280 : 340)
  const inside = box.width / 2 - stroke
  const reach = Math.max(
    ...[number.left, number.right].flatMap((x) =>
      [number.top, number.bottom].map((y) =>
        Math.hypot(x - centreX, y - centreY),
      ),
    ),
  )
  return reach - inside
}

function ring({
  locale = 'en-US',
  rtl = false,
  size = 'md',
  theme = NO_THEME,
  valueLabel = '28:00',
}: {
  readonly locale?: string
  readonly rtl?: boolean
  readonly size?: ProgressRingSize
  readonly theme?: KuiTheme
  readonly valueLabel?: string
}) {
  return (
    <ThemeScope theme={theme}>
      <I18nProvider locale={locale}>
        <View {...(rtl ? RIGHT_TO_LEFT : LEFT_TO_RIGHT)}>
          <ProgressRing
            caption="Ends 3:00 pm"
            kind="timer"
            label="Practice session"
            maxValue={50}
            size={size}
            statusLabel="Running"
            testID="ring"
            value={22}
            valueLabel={valueLabel}
          />
        </View>
      </I18nProvider>
    </ThemeScope>
  )
}

// Frames for React Native Web to lay the ring out, measure it and set the
// number to what it holds.
async function settled() {
  await document.fonts.ready
  for (let frame = 0; frame < 8; frame += 1) {
    // oxlint-disable-next-line no-await-in-loop -- one frame after another
    await nextFrame()
  }
}

// The ring's drawing, the first svg inside it, as react-native-svg draws it
// under React Native Web.
function turnOf(container: HTMLElement) {
  const drawing = byTestId(container, 'ring').querySelector('svg')
  if (drawing === null) {
    throw new TypeError('expected the drawing')
  }
  return getComputedStyle(drawing).transform
}

describe('ProgressRing in Chromium', () => {
  it.each([
    ['md', 280],
    ['lg', 340],
  ] as const)(
    'draws %s %spx square, its number clear of the stroke',
    async (size, diameter) => {
      const container = await mounted(`progress-ring-${size}`, ring({ size }))
      const box = byTestId(container, 'ring').getBoundingClientRect()

      expect(box.width).toBeCloseTo(diameter, 0)
      expect(box.height).toBeCloseTo(diameter, 0)
      expect(overlapOfStroke(container, size)).toBeLessThanOrEqual(0)
    },
  )

  it.each([
    ['md', 64],
    ['lg', 76],
  ] as const)(
    'sets "10,000" at %s’s full %spx, clear of the stroke',
    async (size, fontSize) => {
      const container = await mounted(
        `progress-ring-amount-${size}`,
        ring({ size, valueLabel: '10,000' }),
      )
      const number = byTestId(container, 'progress-ring-number')

      expect(Number.parseFloat(getComputedStyle(number).fontSize)).toBeCloseTo(
        fontSize,
        1,
      )
      expect(overlapOfStroke(container, size)).toBeLessThanOrEqual(0)
    },
  )

  it.each(['md', 'lg'] as const)(
    'sets "1:28:00" clear of the stroke in %s',
    async (size) => {
      const container = await mounted(
        `progress-ring-longer-${size}`,
        ring({ size, valueLabel: '1:28:00' }),
      )

      expect(overlapOfStroke(container, size)).toBeLessThanOrEqual(0)
    },
  )

  it.each(['28:00', '1:28:00'])(
    'holds the ring to a phone’s width at twice the text, with "%s" clear of the stroke',
    async (valueLabel) => {
      const container = await mounted(
        `progress-ring-large-${valueLabel.length}`,
        ring({ theme: LARGE_TEXT, valueLabel }),
        PHONE,
      )
      const box = byTestId(container, 'ring').getBoundingClientRect()

      expect(box.width).toBeCloseTo(PHONE, 0)
      expect(box.height).toBeCloseTo(PHONE, 0)
      expect(overlapOfStroke(container, 'md')).toBeLessThanOrEqual(0)
    },
  )

  it('turns the drawing the same way right to left, from twelve o’clock', async () => {
    const left = await mounted('progress-ring-ltr', ring({}))
    const right = await mounted(
      'progress-ring-rtl',
      ring({ locale: 'ar-EG', rtl: true, valueLabel: '٢٨:٠٠' }),
    )

    expect(turnOf(right)).toBe(turnOf(left))
    expect(turnOf(left)).not.toBe('none')
    expect(overlapOfStroke(right, 'md')).toBeLessThanOrEqual(0)
  })
})
