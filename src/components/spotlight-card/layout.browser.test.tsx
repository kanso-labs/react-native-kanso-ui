/// <reference lib="dom" />
import type { ReactElement } from 'react'
import type { RootTag } from 'react-native'

import { AppRegistry, View } from 'react-native'
import { afterEach, describe, expect, it } from 'vitest'

import { SpotlightCard } from '.'
import { CheckCircleGlyph, ClockGlyph } from '../../glyphs'
import { ThemeScope } from '../../theme-scope'
import { LARGE_TEXT, RIGHT_TO_LEFT } from '../../theming/samples'

// The card's measurements, which need layout: the main action across the
// card at 56dp and the two others side by side at 48dp, each target the
// button itself; the pair stacked, each across the card, once a label has no
// room in half the row, as a large text size makes it on a phone, and side by
// side again once it fits; the status under the eyebrow where their row is
// full; the title beside the disc, and across the whole row with the disc
// below it where a run of it has no room beside the disc, as a large text
// size or one long word makes it on a phone, while a title of several words,
// a Japanese one, a long Korean word, two words joined by an em dash or a
// long word with soft hyphens wraps beside the disc; a lone status
// at the end of its row; and the lead disc at the start edge either way
// round. Jest lays nothing out, so this is pinned here, in Chromium through
// `npm run test:storybook`.

const containers: HTMLElement[] = []

const ITEM = <CheckCircleGlyph />
const CLOCK = <ClockGlyph />

// A title of several words that wraps beside the disc on a phone.
const WRAPPING = 'Headline that runs onto a second line'

// A Japanese title wider than the room beside the disc on a phone, which
// breaks between its characters. Long enough to wrap in any font, since a
// machine with no Japanese font draws each character narrower.
const JAPANESE = '二行目まで続く長い見出しは三行目まで続く'

// A long Korean word, which breaks between its syllables, long enough to wrap
// in any font: CI's Chromium has no Korean font, and draws each syllable
// narrower than one would.
const KOREAN = '표제줄의길이를시험하려고일부러길게이어붙인긴낱말입니다'

// One word wider than the room beside the disc on a phone.
const LONG_WORD = 'Internationalization'

// Two words joined by an em dash, which a line breaks either side of, so the
// title wraps beside the disc on a phone where the two together have no room.
const DASHED = 'Settings\u2014notifications'

// The long word with soft hyphens in it, which a line breaks at on the web, so
// it wraps beside the disc on a phone.
const SOFT_HYPHENATED = 'Inter\u00ADnation\u00ADalization'

// t-title's line height, which a title on one line is drawn in.
const TITLE_LINE = 38

// An eyebrow that leaves the status no room beside it on a phone at a large
// text size, where "1 of 3" and the status still share a row.
const LONG_EYEBROW = 'Supporting line, a longer one'

// Kanso's widest card, and a phone's column.
const WIDE = 400
const PHONE = 360

afterEach(() => {
  for (const container of containers.splice(0)) {
    container.remove()
  }
})

function boxOf(container: HTMLElement, name: string) {
  const found = [...container.querySelectorAll('[role="button"], button')].find(
    (node) => node.textContent === name,
  )
  if (!(found instanceof HTMLElement)) {
    throw new TypeError(`expected the ${name} button`)
  }
  return found.getBoundingClientRect()
}

function card(theme = {}, eyebrow = '1 of 3', title = 'Headline') {
  return (
    <ThemeScope theme={theme}>
      <SpotlightCard
        eyebrow={eyebrow}
        icon={ITEM}
        meta="Supporting line"
        status="Late"
        statusIcon={CLOCK}
        testID="card"
        title={title}
      >
        <SpotlightCard.Action>First action</SpotlightCard.Action>
        <SpotlightCard.Action variant="tonal">
          Second action
        </SpotlightCard.Action>
        <SpotlightCard.Action variant="outlined">
          Third action
        </SpotlightCard.Action>
      </SpotlightCard>
    </ThemeScope>
  )
}

// The lead disc: the 56dp square the item's icon sits in.
function discOf(container: HTMLElement) {
  const found = [...container.querySelectorAll('div')].find((node) => {
    const box = node.getBoundingClientRect()
    return box.width === 56 && box.height === 56
  })
  if (found === undefined) {
    throw new Error('expected the lead disc')
  }
  return found.getBoundingClientRect()
}

// Waits for the title to be drawn: the card lays it out unseen until its
// measure arrives, so a box read before then is the arrangement the card
// starts from, not the one the measure picks.
async function drawn(container: HTMLElement, text: string) {
  await expect
    .poll(() => {
      for (
        let node: HTMLElement | null = textElement(container, text);
        node !== null && node !== container;
        node = node.parentElement
      ) {
        if (getComputedStyle(node).opacity !== '1') {
          return false
        }
      }
      return true
    })
    .toBe(true)
}

function elementOf(container: HTMLElement, id: string) {
  const found = container.querySelector(`[data-testid="${id}"]`)
  if (!(found instanceof HTMLElement)) {
    throw new TypeError(`expected ${id}`)
  }
  return found
}

// Renders `element` into a container of its own, `width` wide.
async function mounted(name: string, element: ReactElement, width: number) {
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

// A frame for React Native Web to apply the styles a render set, one for the
// actions to measure their labels and stack, and one to lay that out, once
// the fonts load.
async function settled() {
  await document.fonts.ready
  await nextFrame()
  await nextFrame()
  await nextFrame()
  await nextFrame()
}

function textBox(container: HTMLElement, text: string) {
  return textElement(container, text).getBoundingClientRect()
}

function textElement(container: HTMLElement, text: string) {
  const found = [
    ...container.querySelectorAll('div, span, h1, h2, h3, h4, h5, h6'),
  ].find(
    (node) =>
      node.textContent === text &&
      node.children.length === 0 &&
      // Not the measure of the title's words, drawn out of sight.
      node.closest('[aria-hidden="true"]') === null,
  )
  if (!(found instanceof HTMLElement)) {
    throw new TypeError(`expected ${text}`)
  }
  return found
}

describe("the spotlight card's layout", () => {
  it('draws the main action across the card at 56dp, the others two-up at 48dp', async () => {
    const container = await mounted('spotlight-wide', card(), WIDE)
    const whole = elementOf(container, 'card').getBoundingClientRect()
    const first = boxOf(container, 'First action')
    const second = boxOf(container, 'Second action')
    const third = boxOf(container, 'Third action')

    expect(first.height).toBe(56)
    expect(first.width).toBe(whole.width - 40)
    expect(second.height).toBe(48)
    expect(third.height).toBe(48)
    expect(second.top).toBe(third.top)
    expect(third.left - second.right).toBe(8)
    expect(Math.abs(second.width - third.width)).toBeLessThanOrEqual(1)
  })

  it('stacks the two-up actions on a phone at a large text size', async () => {
    const container = await mounted('spotlight-large', card(LARGE_TEXT), PHONE)
    // The pair stacks once its labels' measures are laid out, which can take a
    // frame more than the rest while the fonts settle.
    await expect
      .poll(
        () =>
          boxOf(container, 'Third action').top -
          boxOf(container, 'Second action').bottom,
      )
      .toBeGreaterThan(0)
    const first = boxOf(container, 'First action')
    const second = boxOf(container, 'Second action')
    const third = boxOf(container, 'Third action')

    expect(third.top).toBeGreaterThan(second.bottom)
    expect(second.width).toBe(first.width)
    expect(third.width).toBe(first.width)
    // Each label stays on one line, so the button keeps its height.
    expect(second.height).toBe(48)
    expect(third.height).toBe(48)
  })

  it('drops the status under the eyebrow where their row is full', async () => {
    const container = await mounted(
      'spotlight-large-top',
      card(LARGE_TEXT, LONG_EYEBROW),
      PHONE,
    )
    const eyebrow = textBox(container, LONG_EYEBROW)
    const status = textBox(container, 'Late')

    expect(status.top).toBeGreaterThanOrEqual(eyebrow.bottom)
  })

  it('keeps the eyebrow and the status on one row where they fit', async () => {
    const container = await mounted('spotlight-top', card(), WIDE)
    const eyebrow = textBox(container, '1 of 3')
    const status = textBox(container, 'Late')

    expect(status.top).toBeLessThan(eyebrow.bottom)
    expect(status.left).toBeGreaterThan(eyebrow.right)
  })

  it('keeps the title beside the disc where its words fit', async () => {
    const container = await mounted('spotlight-beside', card(), PHONE)
    await drawn(container, 'Headline')
    const disc = discOf(container)
    const title = textBox(container, 'Headline')

    expect(title.left).toBeGreaterThanOrEqual(disc.right + 14)
    expect(title.top).toBeLessThan(disc.bottom)
  })

  it.each([
    ['of several words', WRAPPING],
    ['in Japanese', JAPANESE],
    ['of one long Korean word', KOREAN],
    ['of two words joined by an em dash', DASHED],
    ['of one long word with soft hyphens', SOFT_HYPHENATED],
  ])(
    'keeps a title %s beside the disc as it wraps on a phone',
    async (_, title) => {
      const container = await mounted(
        `spotlight-wraps-${title}`,
        card({}, '1 of 3', title),
        PHONE,
      )
      await drawn(container, title)
      const disc = discOf(container)
      const text = textBox(container, title)

      expect(text.height).toBeGreaterThan(TITLE_LINE)
      expect(text.left).toBeGreaterThanOrEqual(disc.right + 14)
      expect(text.top).toBeLessThan(disc.bottom)
    },
  )

  it('gives a word too long to sit beside the disc the whole row on a phone', async () => {
    const container = await mounted(
      'spotlight-long-word',
      card({}, '1 of 3', LONG_WORD),
      PHONE,
    )
    const whole = elementOf(container, 'card').getBoundingClientRect()
    // The title moves once its measure is laid out, which can take a frame
    // more than the rest while the fonts settle.
    await expect
      .poll(() => textBox(container, LONG_WORD).left)
      .toBe(whole.left + 20)
    const disc = discOf(container)
    const title = textBox(container, LONG_WORD)

    expect(title.left).toBe(whole.left + 20)
    expect(disc.top).toBeGreaterThanOrEqual(title.bottom)
    expect(disc.left).toBe(whole.left + 20)
  })

  it('puts a status with no eyebrow at the end of its row', async () => {
    const container = await mounted(
      'spotlight-status-alone',
      <ThemeScope>
        <SpotlightCard status="Late" testID="card" title="Headline" />
      </ThemeScope>,
      WIDE,
    )
    const whole = elementOf(container, 'card').getBoundingClientRect()
    const status = textBox(container, 'Late')

    expect(whole.right - 20 - status.right).toBeLessThan(16)
    expect(status.left - whole.left).toBeGreaterThan(whole.width / 2)
  })

  it('gives the title the whole row, with the disc below it, at a large text size', async () => {
    const container = await mounted(
      'spotlight-large-title',
      card(LARGE_TEXT),
      PHONE,
    )
    const whole = elementOf(container, 'card').getBoundingClientRect()
    // The title moves once its measure is laid out, which can take a frame
    // more than the rest while the fonts settle.
    await expect
      .poll(() => textBox(container, 'Headline').left)
      .toBe(whole.left + 20)
    const disc = discOf(container)
    const title = textBox(container, 'Headline')

    // The word whole on one line of t-title's 38dp, doubled, at the start
    // of the row.
    expect(title.left).toBe(whole.left + 20)
    expect(title.height).toBeLessThan(2 * 76)
    expect(disc.top).toBeGreaterThanOrEqual(title.bottom)
    expect(disc.left).toBe(whole.left + 20)
  })

  it('puts the lead disc at the start edge, on the right, right to left', async () => {
    const container = await mounted(
      'spotlight-rtl',
      <View {...RIGHT_TO_LEFT}>{card()}</View>,
      WIDE,
    )
    const whole = elementOf(container, 'card').getBoundingClientRect()
    const title = textBox(container, 'Headline')
    const second = boxOf(container, 'Second action')
    const third = boxOf(container, 'Third action')

    expect(title.right).toBeLessThan(whole.right - 20 - 56)
    expect(second.left).toBeGreaterThan(third.right)
  })
})
