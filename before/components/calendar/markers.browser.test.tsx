/// <reference lib="dom" />
import type { ReactElement } from 'react'
import type { RootTag } from 'react-native'

import { CalendarDate } from '@internationalized/date'
import { AppRegistry, View } from 'react-native'
import { afterEach, describe, expect, it } from 'vitest'

import type { CalendarMarker, CalendarMarkerKind } from '.'
import type { KuiTheme } from '../../tokens/defaults'

import { Calendar } from '.'
import { ThemeScope } from '../../theme-scope'
import { LARGE_TEXT, RIGHT_TO_LEFT } from '../../theming/samples'

// Calendar's marks and legend as laid out, which Jest cannot measure: each
// date's marks inside its 40dp circle, 4dp above its foot and centred, at
// their own sizes, the circle unmoved, and under the number's line at twice
// the text, where the date grows taller; the legend inside the calendar, its
// long words wrapping whole rather than running past it, at a phone's width
// and at twice the text; and right to left, the legend's first entry at the
// right. In Chromium, through `npm run test:storybook`.

const containers: HTMLElement[] = []

// A phone's column, the widest a single calendar is drawn.
const PHONE = 360

const KINDS: Readonly<Record<string, CalendarMarkerKind>> = {
  late: { label: 'Was due', shape: 'dashes', tone: 'caution' },
  session: { label: 'Session', shape: 'dot' },
}

const LONG_KINDS: Readonly<Record<string, CalendarMarkerKind>> = {
  late: {
    label: 'Überschrittener Fälligkeitstermin',
    shape: 'dashes',
    tone: 'caution',
  },
  session: { label: 'Wiederholungsveranstaltung', shape: 'dot' },
}

const MARKERS: readonly CalendarMarker[] = [
  { date: new CalendarDate(2026, 9, 9), kind: 'late' },
  { date: new CalendarDate(2026, 9, 9), kind: 'session' },
  { date: new CalendarDate(2026, 9, 15), kind: 'session' },
]

// No writing direction of its own: the page's, left to right.
const LEFT_TO_RIGHT = {}

// No overrides: the scheme's own values.
const NO_THEME: KuiTheme = {}

const SEPTEMBER = new CalendarDate(2026, 9, 15)

afterEach(() => {
  for (const container of containers.splice(0)) {
    container.remove()
  }
})

function calendar({
  kinds = KINDS,
  locale = 'en-US',
  rtl = false,
  theme = NO_THEME,
}: {
  readonly kinds?: Readonly<Record<string, CalendarMarkerKind>>
  readonly locale?: string
  readonly rtl?: boolean
  readonly theme?: KuiTheme
} = {}) {
  return (
    <ThemeScope theme={theme}>
      <View {...(rtl ? RIGHT_TO_LEFT : LEFT_TO_RIGHT)}>
        <Calendar
          aria-label="Label"
          defaultValue={SEPTEMBER}
          locale={locale}
          markerKinds={kinds}
          markers={MARKERS}
          showMarkerLegend
          testID="calendar"
        />
      </View>
    </ThemeScope>
  )
}

// A date's button, by the start of its name.
function dateOf(container: HTMLElement, name: string) {
  const found = [...container.querySelectorAll('[aria-label]')].find((node) =>
    node.getAttribute('aria-label')?.startsWith(name),
  )
  if (!(found instanceof HTMLElement)) {
    throw new TypeError(`expected the date ${name}`)
  }
  return found
}

// Each word of `text` drawn whole inside `bounds`, on lines that break only
// between words.
function expectWhole(element: HTMLElement, text: string, bounds: DOMRect) {
  const box = element.getBoundingClientRect()
  expect(box.left).toBeGreaterThanOrEqual(bounds.left - 0.5)
  expect(box.right).toBeLessThanOrEqual(bounds.right + 0.5)
  expect(element.scrollWidth).toBeLessThanOrEqual(element.clientWidth + 1)
  const lines = linesOf(element)
  expect(lines.join(' ')).toBe(text)
  for (const line of lines) {
    expect(text.split(' ')).toEqual(expect.arrayContaining(line.split(' ')))
  }
}

// The words of a text element, each line as the text it holds.
function linesOf(element: HTMLElement) {
  const lines: { text: string; top: number }[] = []
  const range = document.createRange()
  for (const node of element.childNodes) {
    if (node.nodeType !== Node.TEXT_NODE) {
      continue
    }
    const text = node.nodeValue ?? ''
    for (let index = 0; index < text.length; index += 1) {
      range.setStart(node, index)
      range.setEnd(node, index + 1)
      const { top } = range.getBoundingClientRect()
      const last = lines.at(-1)
      if (last === undefined || Math.abs(last.top - top) > 2) {
        lines.push({ text: text.charAt(index), top })
      } else {
        last.text += text.charAt(index)
      }
    }
  }
  return lines.map(({ text }) => text.trim())
}

// The row of a date's marks, hidden inside its button, and the marks in it.
function marksOf(date: HTMLElement) {
  const row = [...date.querySelectorAll('[aria-hidden="true"]')].find(
    (node) => node instanceof HTMLElement && node.children.length > 0,
  )
  if (!(row instanceof HTMLElement)) {
    throw new TypeError('expected marks')
  }
  return { marks: [...row.children], row }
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

function textElement(container: HTMLElement, text: string) {
  const found = [...container.querySelectorAll('div, span')].find(
    (node) => node.textContent === text && node.children.length === 0,
  )
  if (!(found instanceof HTMLElement)) {
    throw new TypeError(`expected ${text}`)
  }
  return found
}

describe('Calendar’s marks in Chromium', () => {
  it('sits each date’s marks inside its circle, 4dp above its foot, centred, at their own sizes', async () => {
    const container = await mounted('marks-in-circle', calendar())
    const date = dateOf(container, 'Wednesday, September 9')
    const plain = dateOf(container, 'Thursday, September 10')
    const circle = date.getBoundingClientRect()
    const { marks, row } = marksOf(date)
    const placed = row.getBoundingClientRect()
    const boxes = marks.map((mark) => mark.getBoundingClientRect())
    const dashes = boxes.at(0)
    const dot = boxes.at(1)
    if (dashes === undefined || dot === undefined) {
      throw new Error('expected two marks')
    }

    expect(circle.width).toBeCloseTo(40, 0)
    expect(circle.height).toBeCloseTo(40, 0)
    expect(plain.getBoundingClientRect().height).toBeCloseTo(circle.height, 0)
    expect(dashes.width).toBeCloseTo(14, 0)
    expect(dashes.height).toBeCloseTo(3, 0)
    expect(dot.width).toBeCloseTo(4, 0)
    expect(dot.height).toBeCloseTo(4, 0)
    expect(dot.left - dashes.right).toBeCloseTo(2, 0)
    expect(circle.bottom - placed.bottom).toBeCloseTo(4, 0)
    expect((dashes.left + dot.right) / 2).toBeCloseTo(
      (circle.left + circle.right) / 2,
      0,
    )
    expect(placed.top).toBeGreaterThan(circle.top)
  })

  it('keeps the marks under the number’s line, at the default text size and at twice it', async () => {
    for (const [name, theme] of [
      ['marks-under-number', NO_THEME],
      ['marks-under-number-large', LARGE_TEXT],
    ] as const) {
      // oxlint-disable-next-line no-await-in-loop -- one calendar at a time
      const container = await mounted(name, calendar({ theme }))

      for (const [day, number] of [
        ['Wednesday, September 9', '9'],
        ['Tuesday, September 15', '15'],
      ] as const) {
        const date = dateOf(container, day)
        const line = [...date.querySelectorAll('div, span')].find(
          (node) => node.textContent === number && node.children.length === 0,
        )
        if (!(line instanceof HTMLElement)) {
          throw new TypeError(`expected the number ${number}`)
        }
        const text = line.getBoundingClientRect()
        const circle = date.getBoundingClientRect()
        const placed = marksOf(date).row.getBoundingClientRect()

        expect(text.bottom).toBeLessThanOrEqual(placed.top + 0.5)
        expect(text.top).toBeGreaterThanOrEqual(circle.top - 0.5)
        expect(circle.bottom - placed.bottom).toBeCloseTo(4, 0)
      }
    }
  })

  it('keeps the legend inside the calendar, after the grid', async () => {
    const container = await mounted('marks-legend', calendar())
    const frame = container.querySelector('[data-testid="calendar"]')
    if (!(frame instanceof HTMLElement)) {
      throw new TypeError('expected the calendar')
    }
    const bounds = frame.getBoundingClientRect()
    // The month's last date, in the grid's last row.
    const last = dateOf(container, 'Wednesday, September 30')

    for (const text of ['Was due', 'Session']) {
      const word = textElement(container, text)
      expectWhole(word, text, bounds)
      expect(word.getBoundingClientRect().top).toBeGreaterThan(
        last.getBoundingClientRect().bottom,
      )
      expect(word.getBoundingClientRect().bottom).toBeLessThanOrEqual(
        bounds.bottom,
      )
    }
  })

  it('wraps German’s long words whole at a phone’s width, and at twice the text', async () => {
    for (const [name, theme] of [
      ['marks-long', NO_THEME],
      ['marks-long-large', LARGE_TEXT],
    ] as const) {
      // oxlint-disable-next-line no-await-in-loop -- one calendar at a time
      const container = await mounted(
        name,
        calendar({ kinds: LONG_KINDS, locale: 'de-DE', theme }),
      )
      const frame = container.querySelector('[data-testid="calendar"]')
      if (!(frame instanceof HTMLElement)) {
        throw new TypeError('expected the calendar')
      }
      const bounds = frame.getBoundingClientRect()

      for (const { label } of Object.values(LONG_KINDS)) {
        expectWhole(textElement(container, label), label, bounds)
      }
      const { marks } = marksOf(dateOf(container, 'Mittwoch, 9. September'))
      expect(marks[0]?.getBoundingClientRect().width).toBeCloseTo(14, 0)
    }
  })

  it('runs the legend from the right, right to left, with the marks still centred', async () => {
    const container = await mounted(
      'marks-rtl',
      calendar({ locale: 'ar-EG', rtl: true }),
    )
    const due = textElement(container, 'Was due').getBoundingClientRect()
    const session = textElement(container, 'Session').getBoundingClientRect()
    const date = [...container.querySelectorAll('[aria-label]')].find(
      (node) =>
        node instanceof HTMLElement &&
        node.getAttribute('aria-label')?.includes('Was due') === true &&
        node.getAttribute('aria-label')?.includes('Session') === true,
    )
    if (!(date instanceof HTMLElement)) {
      throw new TypeError('expected the marked date')
    }
    const circle = date.getBoundingClientRect()
    const placed = marksOf(date).row.getBoundingClientRect()

    expect(due.left).toBeGreaterThan(session.right)
    expect((placed.left + placed.right) / 2).toBeCloseTo(
      (circle.left + circle.right) / 2,
      0,
    )
  })
})
