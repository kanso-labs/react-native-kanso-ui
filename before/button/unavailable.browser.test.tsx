/// <reference lib="dom" />
import type { ReactElement } from 'react'
import type { RootTag } from 'react-native'

import { AppRegistry, View } from 'react-native'
import { afterEach, describe, expect, it } from 'vitest'

import { Button } from '../components/button'
import { IconButton } from '../components/icon-button'
import { SearchGlyph } from '../glyphs'
import { ThemeScope } from '../theme-scope'
import { CloudOffSample } from '../theming/sample-glyphs'
import { LARGE_TEXT, RIGHT_TO_LEFT } from '../theming/samples'

// An unavailable button as React Native Web draws it in Chromium, which Jest
// cannot: its place in the tab order beside a disabled button's, the
// description the browser resolves from its `aria-describedby`, its 40dp
// height with the dashed edge inside it, and its reason after its label,
// mirrored right to left and wrapping rather than cut off in a narrow column,
// at the default text size and at a large one. Run through
// `npm run test:storybook`.

const containers: HTMLElement[] = []

// A part that would stretch across the column, held at its own width.
const AT_OWN_WIDTH = { alignItems: 'flex-start' } as const

const CLOUD_OFF = <CloudOffSample />
const SEARCH = <SearchGlyph />

// A column narrower than the long reason beside its label, as a phone's is.
const NARROW = 240

const REASON = 'Needs a connection'

const LONG_REASON =
  'Waiting for a connection to come back before it can be sent'

afterEach(() => {
  for (const container of containers.splice(0)) {
    container.remove()
  }
})

// The text the elements an `aria-describedby` names hold, as the browser
// reads a description from them.
function descriptionOf(element: HTMLElement) {
  return (element.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join(' ')
}

function elementOf(container: HTMLElement, id: string) {
  const found = container.querySelector(`[data-testid="${id}"]`)
  if (!(found instanceof HTMLElement)) {
    throw new TypeError(`expected ${id}`)
  }
  return found
}

// Where the first letter of `text` is drawn.
function firstLetterOf(text: HTMLElement) {
  const range = document.createRange()
  const node = text.firstChild
  if (node === null) {
    throw new TypeError('expected a text')
  }
  range.setStart(node, 0)
  range.setEnd(node, 1)
  return range.getBoundingClientRect()
}

// Where the middle dot of the mark between the label and the reason is
// drawn: the box of that one character, not of the text holding it.
function markOf(container: HTMLElement) {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const at = node.textContent?.indexOf('·') ?? -1
    if (at !== -1) {
      const range = document.createRange()
      range.setStart(node, at)
      range.setEnd(node, at + 1)
      return range.getBoundingClientRect()
    }
  }
  throw new TypeError('expected the mark')
}

// Renders `element` into a container of its own, `width` wide.
async function mounted(name: string, element: ReactElement, width = 360) {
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

// The text a browser names an element by from its content: every text in
// it but those inside an `aria-hidden` element.
function nameFromContentOf(element: HTMLElement) {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
  const texts: string[] = []

  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    if (node.parentElement?.closest('[aria-hidden="true"]') === null) {
      texts.push(node.textContent ?? '')
    }
  }
  return texts.join('').trim()
}

// A frame for React Native Web to apply the styles a render set, and one for
// the browser to lay them out, once the fonts load.
async function settled() {
  await document.fonts.ready
  await new Promise((resolve) => requestAnimationFrame(resolve))
  await new Promise((resolve) => requestAnimationFrame(resolve))
}

// The texts a button draws, by what they hold.
function textOf(container: HTMLElement, text: string) {
  const found = [...container.querySelectorAll('div, span')].find(
    (each) =>
      each instanceof HTMLElement &&
      each.textContent === text &&
      each.children.length === 0,
  )
  if (!(found instanceof HTMLElement)) {
    throw new TypeError(`expected the text ${text}`)
  }
  return found
}

describe('an unavailable button in the tab order', () => {
  // A disabled Pressable is given a tabIndex of -1, which an unavailable
  // button is not.
  it('keeps its place, where a disabled button leaves it', async () => {
    const container = await mounted(
      'unavailable-tab-order',
      <View style={AT_OWN_WIDTH}>
        <Button testID="unavailable" unavailableReason={REASON}>
          Search
        </Button>
        <IconButton
          aria-label="Search"
          testID="icon"
          unavailableReason={REASON}
        >
          {SEARCH}
        </IconButton>
        <Button isDisabled testID="disabled">
          Search
        </Button>
      </View>,
    )

    expect(elementOf(container, 'unavailable').tabIndex).toBe(0)
    expect(elementOf(container, 'icon').tabIndex).toBe(0)
    expect(elementOf(container, 'disabled').tabIndex).toBe(-1)
  })

  it('takes focus from the keyboard, and says it is disabled', async () => {
    const container = await mounted(
      'unavailable-focus',
      <Button testID="unavailable" unavailableReason={REASON}>
        Search
      </Button>,
    )
    const button = elementOf(container, 'unavailable')

    button.focus()

    expect(document.activeElement).toBe(button)
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect(button.hasAttribute('disabled')).toBe(false)
  })

  it('is described by its reason, which stays out of its name', async () => {
    const container = await mounted(
      'unavailable-description',
      <View style={AT_OWN_WIDTH}>
        <Button testID="unavailable" unavailableReason={REASON}>
          Search
        </Button>
        <IconButton
          aria-label="Search"
          testID="icon"
          unavailableReason={REASON}
        >
          {SEARCH}
        </IconButton>
      </View>,
    )
    const button = elementOf(container, 'unavailable')
    const icon = elementOf(container, 'icon')

    expect(descriptionOf(button)).toBe(REASON)
    // Named by its content, as web's is, with the reason hidden from it.
    expect(button.hasAttribute('aria-label')).toBe(false)
    expect(nameFromContentOf(button)).toBe('Search')
    expect(descriptionOf(icon)).toBe(REASON)
    expect(icon.getAttribute('aria-label')).toBe('Search')
  })
})

describe("an unavailable button's layout", () => {
  // The dashed edge is drawn inside the padding, so a reason on one line
  // beside the label keeps the button at Kanso's 40dp.
  it("is Kanso's 40dp tall, inside a 1dp dashed edge", async () => {
    const container = await mounted(
      'unavailable-height',
      <View style={AT_OWN_WIDTH}>
        <Button
          icon={CLOUD_OFF}
          testID="unavailable"
          unavailableReason={REASON}
        >
          Search
        </Button>
      </View>,
    )
    const button = elementOf(container, 'unavailable')
    const style = getComputedStyle(button)

    expect(button.getBoundingClientRect().height).toBe(40)
    expect(style.borderTopStyle).toBe('dashed')
    expect(style.borderTopWidth).toBe('1px')
  })

  it('draws the reason after the label, to its right', async () => {
    const container = await mounted(
      'unavailable-order',
      <View style={AT_OWN_WIDTH}>
        <Button testID="unavailable" unavailableReason={REASON}>
          Search
        </Button>
      </View>,
    )
    const label = textOf(container, 'Search').getBoundingClientRect()
    const reason = textOf(container, REASON).getBoundingClientRect()

    expect(reason.left).toBeGreaterThanOrEqual(label.right)
  })

  // The glyph keeps the outlined button's inset from the edge it starts
  // at, since the dashed edge comes out of the padding.
  it('draws the reason to the left of the label, and the glyph at the right, right to left', async () => {
    const container = await mounted(
      'unavailable-rtl',
      <View {...RIGHT_TO_LEFT} style={AT_OWN_WIDTH}>
        <Button
          icon={CLOUD_OFF}
          testID="unavailable"
          unavailableReason={REASON}
        >
          Search
        </Button>
        <Button icon={CLOUD_OFF} testID="outlined" variant="outlined">
          Search
        </Button>
      </View>,
    )
    const insetOf = (id: string) => {
      const button = elementOf(container, id)
      const glyph = button.querySelector('svg')?.getBoundingClientRect()

      return button.getBoundingClientRect().right - (glyph?.right ?? 0)
    }
    const unavailable = elementOf(container, 'unavailable')
    const label = textOf(unavailable, 'Search').getBoundingClientRect()
    const reason = textOf(unavailable, REASON).getBoundingClientRect()
    const glyph = unavailable.querySelector('svg')?.getBoundingClientRect()

    expect(reason.right).toBeLessThanOrEqual(label.left)
    expect(glyph?.left).toBeGreaterThan(label.right)
    expect(insetOf('unavailable')).toBe(insetOf('outlined'))
  })

  // The mark sits between the two, with a space on either side of it, though
  // the reason's Latin script runs left to right inside the mirrored row.
  it('draws the mark between the reason and the label, right to left', async () => {
    const container = await mounted(
      'unavailable-rtl-mark',
      <View {...RIGHT_TO_LEFT} style={AT_OWN_WIDTH}>
        <Button testID="unavailable" unavailableReason={REASON}>
          Search
        </Button>
      </View>,
    )
    const unavailable = elementOf(container, 'unavailable')
    const label = textOf(unavailable, 'Search').getBoundingClientRect()
    const reason = textOf(unavailable, REASON).getBoundingClientRect()
    const mark = markOf(unavailable)

    expect(mark.left).toBeGreaterThan(reason.right)
    expect(mark.right).toBeLessThan(label.left)
  })

  it.each([
    ['the default text size', {}],
    ['a large text size', LARGE_TEXT],
  ] as const)(
    'wraps a long reason inside the edge in a narrow column, at %s',
    async (name, theme) => {
      const container = await mounted(
        `unavailable-long-${name}`,
        <ThemeScope theme={theme}>
          <View style={AT_OWN_WIDTH}>
            <Button
              icon={CLOUD_OFF}
              testID="unavailable"
              unavailableReason={LONG_REASON}
            >
              Send the file
            </Button>
          </View>
        </ThemeScope>,
        NARROW,
      )
      const button = elementOf(container, 'unavailable')
      const box = button.getBoundingClientRect()
      const label = textOf(container, 'Send the file')
      const reason = textOf(container, LONG_REASON)

      expect(box.width).toBeLessThanOrEqual(NARROW)
      expect(box.height).toBeGreaterThan(40)
      for (const text of [label, reason]) {
        const drawn = text.getBoundingClientRect()

        expect(drawn.left).toBeGreaterThanOrEqual(box.left)
        expect(drawn.right).toBeLessThanOrEqual(box.right)
        expect(drawn.bottom).toBeLessThanOrEqual(box.bottom)
        expect(text.scrollWidth).toBeLessThanOrEqual(text.clientWidth)
      }
      expect(reason.textContent).toBe(LONG_REASON)
      // The wrapped reason's first word sits against the mark, a space
      // away, not across the room the reason's lines are centred in.
      const size = Number.parseFloat(getComputedStyle(reason).fontSize)
      const first = firstLetterOf(reason)
      const mark = markOf(button)

      expect(first.left - mark.right).toBeLessThan(size / 2)
      // And on the reason's first line, not beside its last.
      expect(Math.abs(mark.top - first.top)).toBeLessThan(size / 2)
    },
  )
})
