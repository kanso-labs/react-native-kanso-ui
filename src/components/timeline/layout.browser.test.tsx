/// <reference lib="dom" />
/// <reference types="@vitest/browser-playwright" />
import type { ReactElement } from 'react'
import type { RootTag } from 'react-native'

import { composeStories } from '@storybook/react'
import { Children, isValidElement } from 'react'
import { AppRegistry, View } from 'react-native'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cdp } from 'vitest/browser'

import type { TimelineItemProps } from '.'

import { Timeline } from '.'
import { I18nProvider } from '../../i18n/provider'
import { ThemeScope } from '../../theme-scope'
import { LARGE_TEXT, RIGHT_TO_LEFT, textAt } from '../../theming/samples'
import * as stories from './index.stories'

// A timeline's layout, which needs it: the times, the marks and the titles
// lined up down every row and the disclosure, the now mark's pill inside the
// time column with its dot and line centred on it, a long time wrapping
// inside the column at a large text size rather than past the timeline's
// edge, a time breaking only between its words when the column grows with
// the text size, and all of it mirrored right to left. Jest lays nothing out, so this
// is pinned here, in Chromium through `npm run test:storybook`. So is the
// disclosure's name on the web, as Chromium computes it from what the button
// holds, which no other run reads.

const containers: HTMLElement[] = []

// A phone's width, a wider phone's and a tablet's, and the row's 16dp in.
const PHONE = 360
const WIDE_PHONE = 412
const TABLET = 768
const INSET = 16
const TIME_COLUMN = 72
const MARK_COLUMN = 16

// A day fixed in local time.
const at = (hours: number, minutes = 0) => new Date(2026, 0, 5, hours, minutes)
const NOW = at(14, 15)

// A time with its day period written out, long in Greek.
const LONG_TIME: Intl.DateTimeFormatOptions = {
  dayPeriod: 'long',
  hour: 'numeric',
  minute: '2-digit',
}

const DAY = [
  <Timeline.Item
    key="first"
    state="done"
    supporting="Step · done"
    time={at(8, 4)}
  >
    First item
  </Timeline.Item>,
  <Timeline.Item
    key="second"
    shape="diamond"
    state="late"
    supporting="Build · late"
    time={at(11, 20)}
  >
    Second item
  </Timeline.Item>,
  <Timeline.Item
    key="third"
    shape="square"
    supporting="Review · next"
    time={at(15, 0)}
  >
    Third item
  </Timeline.Item>,
]

// A day with two rows done before now, so the disclosure reads "2 done".
const TWO_DONE = [
  <Timeline.Item key="first" state="done" time={at(8, 4)}>
    First item
  </Timeline.Item>,
  <Timeline.Item key="second" state="done" time={at(9, 30)}>
    Second item
  </Timeline.Item>,
  <Timeline.Item key="third" shape="square" time={at(15, 0)}>
    Third item
  </Timeline.Item>,
]

// The stories' day, whose titles, lines and times are what a reader sees.
const { Default, LongWords } = composeStories(stories)
const STORY_DAY = Default.args.children
const STORY_ROWS = Children.toArray(STORY_DAY).filter(
  (child): child is ReactElement<TimelineItemProps> => isValidElement(child),
)
const TITLES = STORY_ROWS.map((row) => plainOf(row.props.children))
const LINES = STORY_ROWS.map((row) => plainOf(row.props.supporting))
const STORY_TIMES = STORY_ROWS.map((row) => row.props.time)

// The long-words story's day, German's compounds, whose longest word is 19
// letters.
const LONG_ROWS = Children.toArray(LongWords.args.children).filter(
  (child): child is ReactElement<TimelineItemProps> => isValidElement(child),
)

afterEach(() => {
  for (const container of containers.splice(0)) {
    container.remove()
  }
})

// A node of the document the DevTools protocol returns, as far as it is read
// here.
interface DomNode {
  readonly attributes?: string[]
  readonly backendNodeId: number
  readonly children?: DomNode[]
  readonly contentDocument?: DomNode
}

function attributeOf(node: DomNode, name: string) {
  const attributes = node.attributes ?? []
  const index = attributes.findIndex(
    (value, place) => place % 2 === 0 && value === name,
  )
  return index === -1 ? undefined : attributes[index + 1]
}

function boxOf(element: Element) {
  return element.getBoundingClientRect()
}

// The name Chromium gives the disclosure in `container`, read from its own
// accessibility tree over the DevTools protocol rather than worked out again
// in JavaScript, since how Chromium joins an inline comma, a block and a line
// break is what is being pinned. The session is the page's and the test runs
// in its frame, so the document is read with the frames pierced.
async function chromiumNameOf(container: HTMLElement) {
  const session = cdp()
  const { root } = await session.send('DOM.getDocument', {
    depth: -1,
    pierce: true,
  })
  const trigger = findNode(
    findNode(root, (node) => attributeOf(node, 'id') === container.id),
    (node) => attributeOf(node, 'aria-expanded') !== undefined,
  )
  const { nodes } = await session.send('Accessibility.getPartialAXTree', {
    backendNodeId: trigger.backendNodeId,
    fetchRelatives: false,
  })
  const name: unknown = nodes[0]?.name?.value
  if (typeof name !== 'string') {
    throw new TypeError('expected the disclosure to be named')
  }
  return name
}

// That `element` draws `text` whole, or broken only between its words.
function expectWholeWords(element: HTMLElement, text: string) {
  const words = text.split(/\s+/u)
  const lines = linesOf(element)

  expect(lines.join(' ')).toBe(text)
  for (const line of lines) {
    expect(words).toEqual(expect.arrayContaining(line.split(' ')))
  }
}

// The first node under `root`, itself included, that `test` accepts, across
// the frames.
function findNode(root: DomNode, test: (node: DomNode) => boolean): DomNode {
  const queue = [root]
  for (let node = queue.shift(); node !== undefined; node = queue.shift()) {
    if (test(node)) {
      return node
    }
    queue.push(
      ...(node.children ?? []),
      ...(node.contentDocument === undefined ? [] : [node.contentDocument]),
    )
  }
  throw new Error('expected the node')
}

// The lines a text element is drawn on, each as the text it holds, read from
// where the browser lays out each character.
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
      const rect = range.getClientRects().item(0)
      if (rect === null) {
        continue
      }
      const last = lines.at(-1)
      if (last === undefined || Math.abs(rect.top - last.top) > 1) {
        lines.push({ text: text.charAt(index), top: rect.top })
      } else {
        last.text += text.charAt(index)
      }
    }
  }
  return lines.map((line) => line.text.trim()).filter((line) => line !== '')
}

// The height a box's middle sits at.
function middle(box: DOMRect) {
  return box.top + box.height / 2
}

// Renders `element` into a container of its own, `width` wide.
async function mounted(name: string, element: ReactElement, width = PHONE) {
  const container = document.createElement('div')
  container.id = name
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

// The now mark: the one element named but not a control.
function nowMarkOf(container: HTMLElement) {
  const mark = container.querySelector('[aria-label]:not([role="button"])')
  if (!(mark instanceof HTMLElement)) {
    throw new TypeError('expected the now mark')
  }
  return mark
}

// The now mark's parts: the mark itself, its pill, the dot and the line.
function nowParts(container: HTMLElement, time = written(NOW)) {
  // The one element named but not a control: rows are named by their text.
  const mark = container.querySelector('[aria-label]:not([role="button"])')
  if (!(mark instanceof HTMLElement)) {
    throw new TypeError('expected the now mark')
  }
  const divs = [...mark.querySelectorAll('div')]
  const dot = divs.find((node) => {
    const box = boxOf(node)
    return box.width === 10 && box.height === 10
  })
  const line = divs.find((node) => boxOf(node).height === 2)
  // The pill: what the drawn time sits in.
  const pill = textOf(mark, time).parentElement
  if (dot === undefined || line === undefined || pill === null) {
    throw new Error('expected the pill, the dot and the line')
  }
  return {
    dot: boxOf(dot),
    line: boxOf(line),
    mark: boxOf(mark),
    pill: boxOf(pill),
  }
}

// A row's title or line as the stories write it, plain text.
function plainOf(node: unknown) {
  if (typeof node !== 'string') {
    throw new TypeError('expected plain text')
  }
  return node
}

// A row's time, among the rows rather than in the now mark's pill: the rows
// are the list items no name is given.
function rowTimeOf(container: HTMLElement, time: string) {
  const rowItem = [
    ...container.querySelectorAll('[role="listitem"]:not([aria-label])'),
  ].find((item) => item.textContent.includes(time))
  if (!(rowItem instanceof HTMLElement)) {
    throw new TypeError(`expected the row at ${time}`)
  }
  return textOf(rowItem, time)
}

// A frame for React Native Web to apply the styles a render set, and one for
// the browser to lay them out, once the fonts load.
async function settled() {
  await document.fonts.ready
  await new Promise((resolve) => requestAnimationFrame(resolve))
  await new Promise((resolve) => requestAnimationFrame(resolve))
}

// Renders `element` at twice the text size, 360px wide, where it stacks.
async function stackedAtTwice(name: string, element: ReactElement) {
  return mounted(name, <ThemeScope theme={LARGE_TEXT}>{element}</ThemeScope>)
}

function textOf(container: HTMLElement, text: string) {
  // The element whose own text is `text`, whatever it holds besides: the
  // disclosure's title also holds its unseen comma, and the space after it.
  const found = [...container.querySelectorAll('div, span')].find(
    (node) =>
      [...node.childNodes]
        .filter((child) => child.nodeType === Node.TEXT_NODE)
        .map((child) => child.nodeValue)
        .join('')
        .trim() === text,
  )
  if (!(found instanceof HTMLElement)) {
    throw new TypeError(`expected ${text}`)
  }
  return found
}

function timelineOf(container: HTMLElement) {
  const found = container.querySelector('[data-testid="timeline"]')
  if (!(found instanceof HTMLElement)) {
    throw new TypeError('expected the timeline')
  }
  return found
}

function written(
  time: Date,
  locale = 'en-US',
  options?: Intl.DateTimeFormatOptions,
) {
  return new Intl.DateTimeFormat(
    locale,
    options ?? { hour: 'numeric', minute: '2-digit' },
  ).format(time)
}

describe("a timeline's layout", () => {
  it('lines up the times and the titles down the rows and the disclosure', async () => {
    const container = await mounted(
      'timeline-columns',
      <Timeline defaultEarlierExpanded now={NOW} testID="timeline">
        {DAY}
      </Timeline>,
    )
    const whole = boxOf(timelineOf(container))
    const times = [at(8, 4), at(11, 20), at(15, 0)].map((time) =>
      boxOf(textOf(container, written(time))),
    )
    const titles = ['Earlier', 'First item', 'Second item', 'Third item'].map(
      (title) => boxOf(textOf(container, title)),
    )

    for (const time of times) {
      expect(time.right).toBeCloseTo(whole.left + INSET + TIME_COLUMN, 0)
    }
    for (const title of titles) {
      expect(title.left).toBeCloseTo(titles[0]?.left ?? Number.NaN, 0)
    }
  })

  it('draws the pill inside the time column, with the dot and the line centred on it', async () => {
    const container = await mounted(
      'timeline-now',
      <Timeline now={NOW} testID="timeline">
        {DAY}
      </Timeline>,
    )
    const { dot, line, mark, pill } = nowParts(container)

    expect(pill.left).toBeGreaterThanOrEqual(mark.left + INSET)
    expect(pill.right).toBeCloseTo(mark.left + INSET + TIME_COLUMN, 0)
    expect(pill.height).toBe(24)
    expect(middle(dot)).toBeCloseTo(middle(pill), 0)
    expect(middle(line)).toBeCloseTo(middle(pill), 0)
    expect(line.left).toBeGreaterThanOrEqual(dot.left)
    expect(line.right).toBeCloseTo(mark.right - INSET, 0)
  })

  it.each([
    ['1.3 times the text, 768', 1.3, TABLET],
    ['1.5 times the text, 768', 1.5, TABLET],
    ['twice the text, 768', 2, TABLET],
  ])(
    'keeps the rows side by side at %s wide, the column grown, a time breaking only between its words',
    async (_name, factor, width) => {
      const container = await mounted(
        `timeline-side-${String(factor)}-${String(width)}`,
        <ThemeScope theme={textAt(factor)}>
          <Timeline now={at(11, 20)} testID="timeline">
            {DAY}
          </Timeline>
        </ThemeScope>,
        width,
      )
      const whole = boxOf(timelineOf(container))
      const column = TIME_COLUMN * factor
      const time = written(at(11, 20))
      // The timeline starts from the window's width, which the test page's
      // narrower window can stack, and lays itself out again once it has
      // measured its own, which can take a frame more than `settled`.
      await vi.waitFor(() => {
        expect(boxOf(rowTimeOf(container, time)).right).toBeCloseTo(
          whole.left + INSET + column,
          0,
        )
      })
      const row = rowTimeOf(container, time)
      const { pill } = nowParts(container, time)
      const pillText = textOf(nowMarkOf(container), time)

      expect(pill.right).toBeCloseTo(whole.left + INSET + column, 0)
      for (const text of [row, pillText]) {
        expectWholeWords(text, time)
      }
    },
  )

  it.each([
    ['1.3 times the text, 360', 1.3, PHONE],
    ['1.3 times the text, 412', 1.3, WIDE_PHONE],
    ['1.5 times the text, 360', 1.5, PHONE],
    ['1.5 times the text, 412', 1.5, WIDE_PHONE],
    ['twice the text, 360', 2, PHONE],
    ['twice the text, 412', 2, WIDE_PHONE],
  ])(
    'breaks no title, line or time inside a word at %s wide',
    async (_name, factor, width) => {
      const container = await mounted(
        `timeline-words-${String(factor)}-${String(width)}`,
        <ThemeScope theme={textAt(factor)}>
          <Timeline defaultEarlierExpanded now={NOW} testID="timeline">
            {STORY_DAY}
          </Timeline>
        </ThemeScope>,
        width,
      )
      const texts = [
        ...TITLES,
        ...LINES,
        ...STORY_TIMES.map((time) => written(time)),
      ]

      expect(TITLES).toContain('Fourth item')
      for (const text of texts) {
        expectWholeWords(textOf(container, text), text)
      }
    },
  )

  it.each([
    ['360', PHONE],
    ['412', WIDE_PHONE],
  ])(
    'breaks no long German word at 1.5 times the text, %spx wide, where the column would take more than a quarter',
    async (_name, width) => {
      const container = await mounted(
        `timeline-long-words-${String(width)}`,
        <ThemeScope theme={textAt(1.5)}>
          <I18nProvider locale="de-DE">
            <Timeline defaultEarlierExpanded now={NOW} testID="timeline">
              {LONG_ROWS}
            </Timeline>
          </I18nProvider>
        </ThemeScope>,
        width,
      )
      const texts = new Set(
        LONG_ROWS.flatMap((row) => [
          plainOf(row.props.children),
          plainOf(row.props.supporting),
        ]),
      )

      expect(texts).toContain('Unterstützungszeile · verspätet')
      for (const text of texts) {
        expectWholeWords(textOf(container, text), text)
      }
    },
  )

  describe('stacked, at twice the text 360px wide', () => {
    it('writes each time above its title at the start, and lines the titles up with the disclosure', async () => {
      const container = await stackedAtTwice(
        'timeline-stacked',
        <Timeline defaultEarlierExpanded now={NOW} testID="timeline">
          {STORY_DAY}
        </Timeline>,
      )
      const disclosure = boxOf(textOf(container, 'Earlier'))

      for (const [index, title] of TITLES.entries()) {
        const time = STORY_TIMES[index] ?? NOW
        const titleBox = boxOf(textOf(container, title))
        const timeBox = boxOf(rowTimeOf(container, written(time)))

        expect(timeBox.bottom).toBeLessThanOrEqual(titleBox.top + 0.5)
        expect(timeBox.left).toBeCloseTo(titleBox.left, 0)
        expect(titleBox.left).toBeCloseTo(disclosure.left, 0)
      }
    })

    it('sits the pill on the line at the start of the content column, the dot in the mark column', async () => {
      const container = await stackedAtTwice(
        'timeline-stacked-now',
        <Timeline now={NOW} testID="timeline">
          {STORY_DAY}
        </Timeline>,
      )
      const { dot, line, mark, pill } = nowParts(container)
      const title = boxOf(textOf(container, 'Fifth item'))

      expect(pill.left).toBeCloseTo(title.left, 0)
      expect(linesOf(textOf(nowMarkOf(container), written(NOW)))).toEqual([
        written(NOW),
      ])
      expect(pill.right).toBeLessThan(mark.right - INSET)
      expect(middle(dot) * 2).toBeCloseTo(middle(pill) * 2, 0)
      expect(middle(line) * 2).toBeCloseTo(middle(pill) * 2, 0)
      expect(dot.left + dot.width / 2).toBeCloseTo(
        mark.left + INSET + MARK_COLUMN / 2,
        0,
      )
      expect(line.left).toBeLessThanOrEqual(dot.right)
      expect(line.left).toBeGreaterThanOrEqual(dot.left)
      expect(line.right).toBeCloseTo(mark.right - INSET, 0)
    })

    it('mirrors right to left: the times and the pill at the right of the titles, the line running leftward', async () => {
      const container = await stackedAtTwice(
        'timeline-stacked-rtl',
        <View {...RIGHT_TO_LEFT}>
          <I18nProvider locale="ar-AE">
            <Timeline defaultEarlierExpanded now={NOW} testID="timeline">
              {STORY_DAY}
            </Timeline>
          </I18nProvider>
        </View>,
      )
      const { dot, line, mark, pill } = nowParts(
        container,
        written(NOW, 'ar-AE'),
      )
      const title = boxOf(textOf(container, 'Fifth item'))
      const time = boxOf(rowTimeOf(container, written(at(15, 0), 'ar-AE')))
      const disclosure = boxOf(textOf(container, 'سابقًا'))

      expect(pill.right).toBeCloseTo(title.right, 0)
      expect(time.right).toBeCloseTo(title.right, 0)
      expect(time.bottom).toBeLessThanOrEqual(title.top + 0.5)
      expect(disclosure.right).toBeCloseTo(title.right, 0)
      expect(dot.left + dot.width / 2).toBeCloseTo(
        mark.right - INSET - MARK_COLUMN / 2,
        0,
      )
      expect(line.right).toBeGreaterThanOrEqual(dot.left)
      expect(line.right).toBeLessThanOrEqual(dot.right)
      expect(line.left).toBeCloseTo(mark.left + INSET, 0)
    })
  })

  it('takes no focus at the now mark', async () => {
    const container = await mounted(
      'timeline-focus',
      <Timeline now={NOW} testID="timeline">
        {DAY}
      </Timeline>,
    )
    const mark = container.querySelector('[aria-label]:not([role="button"])')
    if (!(mark instanceof HTMLElement)) {
      throw new TypeError('expected the now mark')
    }
    const before = document.activeElement
    mark.focus()

    expect(mark.hasAttribute('tabindex')).toBe(false)
    expect(mark.tabIndex).toBe(-1)
    expect(document.activeElement).toBe(before)
  })

  it("keeps an Arabic disclosure's title to its lines when it ends near the edge", async () => {
    const label = 'سابقًا في هذا اليوم'
    const container = await mounted(
      'timeline-arabic-edge',
      <View {...RIGHT_TO_LEFT}>
        <I18nProvider locale="ar-AE">
          <Timeline earlierLabel={label} now={NOW} testID="timeline">
            {TWO_DONE}
          </Timeline>
        </I18nProvider>
      </View>,
    )
    const title = textOf(container, label)
    const lineHeight = Number.parseFloat(getComputedStyle(title).lineHeight)
    const range = document.createRange()
    range.selectNodeContents(title.firstChild ?? title)
    // How much room the title has beside how wide its words are drawn, so
    // the container can be narrowed until the words end at the edge.
    const spare = boxOf(title).width - range.getBoundingClientRect().width

    for (let step = 0; step <= 24; step += 1) {
      container.style.width = `${String(PHONE - spare + step / 4)}px`
      // Each width is laid out and read before the next is set.
      // oxlint-disable-next-line eslint/no-await-in-loop -- see above
      await settled()

      expect(linesOf(title)).toEqual([label])
      expect(boxOf(title).height).toBe(lineHeight)
    }
  })

  it('wraps a long time inside the column', async () => {
    const container = await mounted(
      'timeline-long',
      <I18nProvider locale="el-GR">
        <Timeline formatOptions={LONG_TIME} now={NOW} testID="timeline">
          {DAY}
        </Timeline>
      </I18nProvider>,
    )
    const { dot, mark, pill } = nowParts(
      container,
      written(NOW, 'el-GR', LONG_TIME),
    )
    const time = textOf(container, written(at(15, 0), 'el-GR', LONG_TIME))

    expect(pill.height).toBeGreaterThan(24)
    expect(pill.left).toBeGreaterThanOrEqual(mark.left + INSET)
    expect(pill.right).toBeLessThanOrEqual(
      mark.left + INSET + TIME_COLUMN + 0.5,
    )
    expect(mark.right).toBeLessThanOrEqual(PHONE)
    expect(middle(dot)).toBeCloseTo(middle(pill), 0)
    expect(time.scrollWidth).toBeLessThanOrEqual(time.clientWidth)
    expect(boxOf(time).width).toBeLessThanOrEqual(TIME_COLUMN)
  })

  it('mirrors right to left: the times at the right, the line running leftward', async () => {
    const container = await mounted(
      'timeline-rtl',
      <View {...RIGHT_TO_LEFT}>
        <I18nProvider locale="ar-AE">
          <Timeline now={NOW} testID="timeline">
            {DAY}
          </Timeline>
        </I18nProvider>
      </View>,
    )
    const { dot, line, mark, pill } = nowParts(container, written(NOW, 'ar-AE'))
    const time = boxOf(textOf(container, written(at(15, 0), 'ar-AE')))
    const title = boxOf(textOf(container, 'Third item'))

    expect(pill.left).toBeCloseTo(mark.right - INSET - TIME_COLUMN, 0)
    expect(time.left).toBeCloseTo(mark.right - INSET - TIME_COLUMN, 0)
    expect(title.right).toBeLessThan(time.left)
    expect(line.right).toBeLessThanOrEqual(dot.right)
    expect(line.left).toBeCloseTo(mark.left + INSET, 0)
  })

  it("keeps the disclosure's title one line tall, the unseen comma adding no depth", async () => {
    const container = await mounted(
      'timeline-title',
      <ThemeScope theme={LARGE_TEXT}>
        <Timeline now={NOW} testID="timeline">
          {TWO_DONE}
        </Timeline>
      </ThemeScope>,
    )
    const title = textOf(container, 'Earlier')

    expect(boxOf(title).height).toBe(
      Number.parseFloat(getComputedStyle(title).lineHeight),
    )
  })

  it.each([
    ['en-US', 'Earlier, 2 done'],
    // Chromium puts a space at the break between the two drawn lines, which
    // stands where the comma has none of its own.
    ['ja-JP', 'これより前、 2件完了'],
    ['ar-AE', 'سابقًا و تم إنجاز اثنين'],
  ])(
    'names the disclosure in %s by what it draws, the comma unseen',
    async (locale, name) => {
      const container = await mounted(
        `timeline-name-${locale}`,
        <I18nProvider locale={locale}>
          <Timeline now={NOW} testID="timeline">
            {TWO_DONE}
          </Timeline>
        </I18nProvider>,
      )

      expect(await chromiumNameOf(container)).toBe(name)
    },
  )
})
