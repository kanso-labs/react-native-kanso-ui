/// <reference lib="dom" />
import type { ReactElement } from 'react'
import type { RootTag } from 'react-native'

import { AppRegistry, Pressable, View } from 'react-native'
import { afterEach, describe, expect, it } from 'vitest'

import type { SwipeAction, SwipeSide } from '.'

import { SwipeActions } from '.'
import { ClockGlyph, CloseGlyph } from '../../glyphs'
import { ThemeScope } from '../../theme-scope'
import { LARGE_TEXT, RIGHT_TO_LEFT } from '../../theming/samples'
import { ListItem } from '../list-item'

// A swiped row's layout, which needs it: the actions the row's height and at
// least 88dp across at the row's end, the row slid by exactly their width,
// the end's actions at the left right to left with the row slid the other
// way, and at a large text size each word drawn whole inside its action,
// which grows no wider than its share of the row less 48dp, with the row as
// tall as the tallest action. Jest lays nothing out, so this is pinned here,
// in Chromium through `npm run test:storybook`. So is the drag itself under
// a pointer, which runs Gesture Handler's web recogniser.

const containers: HTMLElement[] = []

// The row's own content: a headline and its line.
const ROW = <ListItem supporting="Supporting line">Headline</ListItem>

// A row's content that holds a control of its own.
const WITH_CONTROL = (
  <View>
    <ListItem supporting="Supporting line">Headline</ListItem>
    <Pressable accessibilityRole="button" aria-label="Label" />
  </View>
)

// Somewhere on the screen outside the row, for a touch to land on.
const ELSEWHERE = { height: 48 }

// No writing direction of its own: the page's, left to right.
const LEFT_TO_RIGHT = {}

// No overrides: the scheme's own values.
const NO_THEME = {}

// A phone's column, and the narrowest an action is drawn.
const PHONE = 360
const ACTION = 88

const END: readonly SwipeAction[] = [
  { icon: <ClockGlyph />, label: 'Remind me later', onAction: () => {} },
  {
    icon: <CloseGlyph />,
    label: 'Delete',
    onAction: () => {},
    tone: 'critical',
  },
]

afterEach(() => {
  for (const container of containers.splice(0)) {
    container.remove()
  }
})

// The actions' buttons, in the order they are drawn.
function actionsOf(container: HTMLElement) {
  return END.map(({ label }) => {
    const word = textElement(container, label)
    const button = word.closest('[tabindex]')
    if (!(button instanceof HTMLElement)) {
      throw new TypeError(`expected the ${label} button`)
    }
    return button
  })
}

// A drag across the row toward its start, past half the actions' width.
async function dragged(container: HTMLElement, kind: 'mouse' | 'touch') {
  const box = container.getBoundingClientRect()
  const slid = slidOf(container)
  const y = slid.getBoundingClientRect().top + 30

  slid.dispatchEvent(pointer('pointerdown', box.left + 300, y, kind))
  for (const x of [290, 270, 240, 200, 160, 120]) {
    slid.dispatchEvent(pointer('pointermove', box.left + x, y, kind))
    // oxlint-disable-next-line no-await-in-loop -- one move a frame, as a pointer moves
    await nextFrame()
  }
  slid.dispatchEvent(pointer('pointerup', box.left + 120, y, kind))
  await settled()
}

// The lines a text element is drawn on, each as the text it holds.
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

// A pointer event at `x`, `y`, of a mouse's or a finger's.
function pointer(
  type: string,
  x: number,
  y: number,
  pointerType: 'mouse' | 'touch' = 'mouse',
) {
  return new PointerEvent(type, {
    bubbles: true,
    button: 0,
    buttons: type === 'pointerup' ? 0 : 1,
    cancelable: true,
    clientX: x,
    clientY: y,
    isPrimary: true,
    pointerId: 1,
    pointerType,
  })
}

function row({
  children = ROW,
  open = 'end',
  rtl = false,
  theme = NO_THEME,
}: {
  readonly children?: ReactElement
  readonly open?: null | SwipeSide
  readonly rtl?: boolean
  readonly theme?: object
} = {}) {
  return (
    <ThemeScope theme={theme}>
      <View {...(rtl ? RIGHT_TO_LEFT : LEFT_TO_RIGHT)}>
        <SwipeActions defaultRevealed={open} endActions={END} testID="row">
          {children}
        </SwipeActions>
        <View style={ELSEWHERE} testID="elsewhere" />
      </View>
    </ThemeScope>
  )
}

// Frames for React Native Web to apply the styles a render set, for the row
// to measure its actions, and for the settle to run its course.
async function settled() {
  await document.fonts.ready
  for (let frame = 0; frame < 40; frame += 1) {
    // oxlint-disable-next-line no-await-in-loop -- one frame after another
    await nextFrame()
  }
}

// The row's own view, which slides over the actions.
function slidOf(container: HTMLElement) {
  const title = textElement(container, 'Headline')
  let node: HTMLElement | null = title
  while (node !== null && !node.style.transform.includes('translateX')) {
    node = node.parentElement
  }
  if (node === null) {
    throw new TypeError('expected the sliding row')
  }
  return node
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

describe('SwipeActions in Chromium', () => {
  it('draws the actions the row’s height and 88dp across at least, at its end, with the row slid by their width', async () => {
    const container = await mounted('swipe-open', row())
    const box = container.getBoundingClientRect()
    const slid = slidOf(container).getBoundingClientRect()
    const actions = actionsOf(container).map((button) =>
      button.getBoundingClientRect(),
    )
    const first = actions.at(0)
    const last = actions.at(-1)
    if (first === undefined || last === undefined) {
      throw new Error('expected two actions')
    }

    expect(slid.height).toBeGreaterThanOrEqual(60)
    for (const action of actions) {
      expect(action.width).toBeGreaterThanOrEqual(ACTION)
      expect(action.height).toBeCloseTo(slid.height, 0)
      expect(action.height).toBeGreaterThanOrEqual(48)
    }
    expect(last.right).toBeCloseTo(box.right, 0)
    expect(first.right).toBeCloseTo(last.left, 0)
    expect(slid.left - box.left).toBeCloseTo(-(last.right - first.left), 0)
  })

  it('covers its actions while closed', async () => {
    const container = await mounted('swipe-closed', row({ open: null }))
    const box = container.getBoundingClientRect()
    const slid = slidOf(container)

    expect(slid.getBoundingClientRect().left).toBeCloseTo(box.left, 0)
    expect(slid.getBoundingClientRect().width).toBeCloseTo(PHONE, 0)
    expect(getComputedStyle(slid).backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
  })

  it('takes the end’s actions from the left right to left, and slides the row right', async () => {
    const container = await mounted('swipe-rtl', row({ rtl: true }))
    const box = container.getBoundingClientRect()
    const slid = slidOf(container).getBoundingClientRect()
    const edges = actionsOf(container).map((button) =>
      button.getBoundingClientRect(),
    )

    expect(Math.min(...edges.map(({ left }) => left))).toBeCloseTo(box.left, 0)
    expect(slid.left - box.left).toBeCloseTo(
      Math.max(...edges.map(({ right }) => right)) - box.left,
      0,
    )
  })

  it('keeps the actions out of the tab order and from assistive technology', async () => {
    const container = await mounted('swipe-hidden', row())

    for (const button of actionsOf(container)) {
      expect(button.tabIndex).toBe(-1)
      expect(button.closest('[aria-hidden="true"]')).not.toBeNull()
    }
  })

  it('draws each word whole inside its action at twice the text, and stands as tall as the tallest', async () => {
    const container = await mounted('swipe-large', row({ theme: LARGE_TEXT }))
    const slid = slidOf(container).getBoundingClientRect()

    for (const [index, button] of actionsOf(container).entries()) {
      const label = END[index]?.label ?? ''
      const word = textElement(container, label)
      const action = button.getBoundingClientRect()
      const text = word.getBoundingClientRect()

      expect(action.width).toBeLessThanOrEqual((PHONE - 48) / 2 + 0.5)
      expect(text.left).toBeGreaterThanOrEqual(action.left)
      expect(text.right).toBeLessThanOrEqual(action.right + 0.5)
      expect(text.bottom).toBeLessThanOrEqual(action.bottom + 0.5)
      expect(word.scrollWidth).toBeLessThanOrEqual(word.clientWidth + 1)
      const lines = linesOf(word)
      expect(lines.join(' ')).toBe(label)
      for (const line of lines) {
        expect(label.split(' ')).toEqual(
          expect.arrayContaining(line.split(' ')),
        )
      }
      expect(action.height).toBeCloseTo(slid.height, 0)
    }
  })

  it('opens under a pointer’s drag toward its start, past half the actions’ width', async () => {
    const container = await mounted('swipe-drag', row({ open: null }))
    const box = container.getBoundingClientRect()
    await dragged(container, 'mouse')

    expect(slidOf(container).getBoundingClientRect().left).toBeLessThan(
      box.left - ACTION,
    )
  })

  it('opens under a finger’s drag as under a pointer’s', async () => {
    const container = await mounted('swipe-touch', row({ open: null }))
    const box = container.getBoundingClientRect()
    await dragged(container, 'touch')

    expect(slidOf(container).getBoundingClientRect().left).toBeLessThan(
      box.left - ACTION,
    )
  })

  it('leaves a vertical drag to the browser, with touch-action pan-y on the row', async () => {
    const container = await mounted('swipe-pan-y', row({ open: null }))

    expect(getComputedStyle(slidOf(container)).touchAction).toBe('pan-y')
  })

  it('adds no tab stop over an open row beside the row’s own controls', async () => {
    const container = await mounted(
      'swipe-stops',
      row({ children: WITH_CONTROL }),
    )
    const stops = [...container.querySelectorAll('*')].filter(
      (node): node is HTMLElement =>
        node instanceof HTMLElement && node.tabIndex >= 0,
    )

    expect(stops.map((node) => node.getAttribute('aria-label'))).toEqual([
      'Label',
    ])
  })

  it('closes on a pointer down anywhere else, heard by the ThemeScope’s host', async () => {
    const container = await mounted('swipe-elsewhere', row())
    const box = container.getBoundingClientRect()
    expect(slidOf(container).getBoundingClientRect().left).toBeLessThan(
      box.left - ACTION,
    )
    const elsewhere = container.querySelector('[data-testid="elsewhere"]')
    if (!(elsewhere instanceof HTMLElement)) {
      throw new TypeError('expected somewhere else')
    }
    const spot = elsewhere.getBoundingClientRect()

    elsewhere.dispatchEvent(
      pointer('pointerdown', spot.left + 10, spot.top + 10),
    )
    elsewhere.dispatchEvent(pointer('pointerup', spot.left + 10, spot.top + 10))
    await settled()

    expect(slidOf(container).getBoundingClientRect().left).toBeCloseTo(
      box.left,
      0,
    )
  })

  it('stays open for a pointer down on its own actions', async () => {
    const container = await mounted('swipe-own', row())
    const box = container.getBoundingClientRect()
    const action = actionsOf(container).at(0)
    if (action === undefined) {
      throw new Error('expected an action')
    }
    const spot = action.getBoundingClientRect()

    action.dispatchEvent(pointer('pointerdown', spot.left + 10, spot.top + 10))
    await settled()

    expect(slidOf(container).getBoundingClientRect().left).toBeLessThan(
      box.left - ACTION,
    )
  })
})
