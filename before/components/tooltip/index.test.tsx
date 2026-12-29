import type { ReactNode } from 'react'
import type {
  HostInstance,
  MeasureInWindowOnSuccessCallback,
  StyleProp,
  TextStyle,
  ViewProps,
  ViewStyle,
} from 'react-native'

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals'
import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
} from '@testing-library/react-native'
import { createRef, useCallback, useState } from 'react'
import { Dimensions, Platform, StyleSheet, Text, View } from 'react-native'
import { Easing, getAnimatedStyle } from 'react-native-reanimated'

import type { TooltipProps } from '.'

import { Tooltip } from '.'
import { PlusGlyph } from '../../glyphs'
import { holdFrames } from '../../testing/frames'
import { ThemeScope } from '../../theme-scope'
import { scopeFor } from '../../theme/scope'
import { Button } from '../button'
import { Chip } from '../chip'
import { Fab } from '../fab'
import { IconButton } from '../icon-button'
import { Popover } from '../popover'

// What the next tooltip the device draws is told about reduced motion.
let mockReducedMotion = false

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual<object>('react-native-reanimated'),
  useReducedMotion: () => mockReducedMotion,
}))

type Frame = readonly [x: number, y: number, width: number, height: number]

// What React Native's Jest preset draws a View as: a class component holding
// its props, with the native methods on its prototype.
type MockedView = Pick<HostInstance, 'measureInWindow'> & {
  readonly props: ViewProps
}

const { theme } = scopeFor('light', {})
const { colors, motion, radii, typography } = theme

const INITIAL = {
  screen: Dimensions.get('screen'),
  window: Dimensions.get('window'),
}

// Where `measureInWindow` reports each view: the triggers by their test ids,
// one in the middle of the window and one at its top edge, and the overlay
// layer, the only other view measured, filling a 400 by 800 window.
const FRAMES: Readonly<Record<string, Frame>> = {
  bottom: [180, 750, 40, 40],
  edge: [180, 10, 40, 40],
  trigger: [180, 300, 40, 40],
}
const LAYER: Frame = [0, 0, 400, 800]

const PLUS = <PlusGlyph />

// A press as the ripple reads it, which measures the view it landed on.
const PRESS = {
  currentTarget: { measure: () => undefined },
  nativeEvent: {},
}

async function advance(milliseconds: number) {
  await act(() => {
    jest.advanceTimersByTime(milliseconds)
  })
}

// Every tooltip shares one warm-up, as on web: once one has shown, the next
// opens at once until the cool-down after a close has run. The tests start
// cold, so a close is asked for here and the cool-down run, which does nothing
// when nothing is warm.
async function coolDown() {
  const view = await render(
    <ThemeScope>
      <Tooltip isOpen={false} label="Label">
        <Button testID="cool">Label</Button>
      </Tooltip>
    </ThemeScope>,
  )

  await fireEvent(screen.getByTestId('cool'), 'pressOut')
  await advance(2000)
  await view.unmount()
}

function disabled(
  isDisabled: boolean,
  onOpenChange?: TooltipProps['onOpenChange'],
) {
  return withScope(
    <Tooltip
      isDisabled={isDisabled}
      label="Supporting text"
      onOpenChange={onOpenChange}
      testID="tooltip"
    >
      <Button testID="trigger">Label</Button>
    </Tooltip>,
  )
}

// A tooltip whose open state the call site holds, opened from a press on
// something other than its trigger.
function Held() {
  const [isOpen, setOpen] = useState(false)
  const open = useCallback(() => {
    setOpen(true)
  }, [])

  return withScope(
    <>
      <Text onPress={open}>Elsewhere</Text>
      <Tooltip
        isOpen={isOpen}
        label="Supporting text"
        onOpenChange={setOpen}
        testID="tooltip"
      >
        <Button testID="trigger">Label</Button>
      </Tooltip>
    </>,
  )
}

// A tooltip the call site holds open or closed.
function heldOpen(isOpen: boolean) {
  return withScope(
    <Tooltip isOpen={isOpen} label="Supporting text" testID="tooltip">
      <Button testID="trigger">Label</Button>
    </Tooltip>,
  )
}

function hint() {
  const value: unknown = trigger().props.accessibilityHint

  return value
}

function isMockedView(value: unknown): value is MockedView {
  return (
    typeof value === 'object' && value !== null && 'measureInWindow' in value
  )
}

// Reports the tooltip's size, which is what places it.
async function laidOut(width = 100, height = 24) {
  await fireEvent(surface(), 'layout', {
    nativeEvent: { layout: { height, width, x: 0, y: 0 } },
  })
}

async function renderTooltip(
  props: Partial<TooltipProps> = {},
  onPress?: () => void,
) {
  return render(
    <ThemeScope>
      <Tooltip label="Supporting text" testID="tooltip" {...props}>
        <Button onPress={onPress} testID="trigger" variant="outlined">
          Label
        </Button>
      </Tooltip>
    </ThemeScope>,
  )
}

function resize(width: number, height: number) {
  const metrics = { fontScale: 1, height, scale: 1, width }

  Dimensions.set({ screen: metrics, window: metrics })
}

// A user whose presses advance the fake clock.
function setUpUser() {
  return userEvent.setup({
    advanceTimers: (delay) => {
      jest.advanceTimersByTime(delay)
    },
  })
}

// The tooltip is hidden from screen readers, which a query leaves out unless
// told otherwise.
const HIDDEN = { includeHiddenElements: true }

function shown() {
  return screen.queryByTestId('tooltip', HIDDEN) !== null
}

function styleOf(element: {
  props: { style?: StyleProp<ViewStyle> }
}): ViewStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

function surface() {
  return screen.getByTestId('tooltip', HIDDEN)
}

function textStyleOf(element: {
  props: { style?: StyleProp<TextStyle> }
}): TextStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

function trigger() {
  return screen.getByTestId('trigger')
}

function withScope(children: ReactNode) {
  return <ThemeScope>{children}</ThemeScope>
}

beforeEach(async () => {
  jest.useFakeTimers()
  resize(400, 800)
  const prototype: unknown = View.prototype

  if (!isMockedView(prototype)) {
    throw new TypeError('expected the View the Jest preset mocks')
  }

  jest.spyOn(prototype, 'measureInWindow').mockImplementation(function measure(
    this: MockedView,
    callback: MeasureInWindowOnSuccessCallback,
  ) {
    const testID = this.props.testID ?? ''

    callback(...(FRAMES[testID] ?? LAYER))
  })

  await coolDown()
})

afterEach(() => {
  mockReducedMotion = false
  Reflect.deleteProperty(globalThis, 'matchMedia')
  Dimensions.set(INITIAL)
  jest.clearAllMocks()
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe('Tooltip', () => {
  describe('a held press', () => {
    it('opens it at the platform’s long-press time', async () => {
      const user = setUpUser()
      await renderTooltip()

      await user.longPress(trigger(), { duration: 400 })

      expect(shown()).toBe(false)

      await user.longPress(trigger(), { duration: 600 })

      expect(shown()).toBe(true)
    })

    it('keeps its own delay for a resting pointer, not a held press', async () => {
      const user = setUpUser()
      await renderTooltip({ delay: 2000 })

      await user.longPress(trigger(), { duration: 600 })

      expect(shown()).toBe(true)
    })

    it('closes it closeDelay after the press ends', async () => {
      const onOpenChange = jest.fn()
      await renderTooltip({ closeDelay: 300, onOpenChange })

      await fireEvent(trigger(), 'longPress')
      await fireEvent(trigger(), 'pressOut')
      await advance(299)

      expect(onOpenChange.mock.calls).toEqual([[true]])

      await advance(1)

      expect(onOpenChange.mock.calls).toEqual([[true], [false]])

      await advance(motion.durationShort2)

      expect(shown()).toBe(false)
    })

    it('does not also press the trigger', async () => {
      const user = setUpUser()
      const onPress = jest.fn()
      await renderTooltip({}, onPress)

      await user.longPress(trigger(), { duration: 1500 })

      expect(onPress).not.toHaveBeenCalled()

      await user.press(trigger())

      expect(onPress).toHaveBeenCalledTimes(1)
    })
  })

  describe('a resting pointer', () => {
    it("opens it once it has rested on the trigger for Kanso's 500ms", async () => {
      await renderTooltip()

      await fireEvent(trigger(), 'hoverIn')
      await advance(499)

      expect(shown()).toBe(false)

      await advance(1)

      expect(shown()).toBe(true)
    })

    it('opens nothing for a pointer that leaves before delay', async () => {
      await renderTooltip()

      await fireEvent(trigger(), 'hoverIn')
      await advance(400)
      await fireEvent(trigger(), 'hoverOut')
      await advance(2000)

      expect(shown()).toBe(false)
    })

    it('closes it closeDelay after the pointer leaves', async () => {
      const onOpenChange = jest.fn()
      await renderTooltip({ closeDelay: 300, delay: 100, onOpenChange })

      await fireEvent(trigger(), 'hoverIn')
      await advance(100)
      await fireEvent(trigger(), 'hoverOut')
      await advance(299)

      expect(onOpenChange.mock.calls).toEqual([[true]])

      await advance(1)

      expect(onOpenChange.mock.calls).toEqual([[true], [false]])
    })

    it('closes it at once on a press of the trigger', async () => {
      const onOpenChange = jest.fn()
      await renderTooltip({ delay: 100, onOpenChange })

      await fireEvent(trigger(), 'hoverIn')
      await advance(100)
      await fireEvent(trigger(), 'pressIn', PRESS)

      expect(onOpenChange.mock.calls).toEqual([[true], [false]])
    })

    it('keeps it through a press with shouldCloseOnPress off, while the pointer rests', async () => {
      const onOpenChange = jest.fn()
      await renderTooltip({
        delay: 100,
        onOpenChange,
        shouldCloseOnPress: false,
      })

      await fireEvent(trigger(), 'hoverIn')
      await advance(100)
      await fireEvent(trigger(), 'pressIn', PRESS)
      await fireEvent(trigger(), 'pressOut')
      await advance(2000)

      expect(onOpenChange.mock.calls).toEqual([[true]])
    })

    it('is left out by trigger="focus", which opens on the held press alone', async () => {
      await renderTooltip({ trigger: 'focus' })

      await fireEvent(trigger(), 'hoverIn')
      await advance(2000)

      expect(shown()).toBe(false)

      await fireEvent(trigger(), 'longPress')

      expect(shown()).toBe(true)
    })

    it('opens the next tooltip at once once one has shown, and closes the first', async () => {
      await render(
        withScope(
          <>
            <Tooltip label="First item" testID="first">
              <Button testID="trigger">First item</Button>
            </Tooltip>
            <Tooltip label="Second item" testID="second">
              <Button testID="next">Second item</Button>
            </Tooltip>
          </>,
        ),
      )

      await fireEvent(trigger(), 'hoverIn')
      await advance(500)
      await fireEvent(trigger(), 'hoverOut')
      await fireEvent(screen.getByTestId('next'), 'hoverIn')

      expect(screen.getByTestId('second', HIDDEN)).toBeTruthy()

      await advance(motion.durationShort2)

      expect(screen.queryByTestId('first', HIDDEN)).toBe(null)
    })
  })

  describe('its state', () => {
    it('starts open with defaultOpen', async () => {
      await renderTooltip({ defaultOpen: true })

      expect(shown()).toBe(true)
    })

    it('follows isOpen when the call site holds the state', async () => {
      await render(<Held />)

      expect(shown()).toBe(false)

      await fireEvent.press(screen.getByText('Elsewhere'))

      expect(shown()).toBe(true)
    })

    it('stays mounted until its exit has run', async () => {
      await renderTooltip({ closeDelay: 0, defaultOpen: true })
      await laidOut()
      await advance(motion.durationShort2)

      await fireEvent(trigger(), 'pressIn', PRESS)
      await advance(motion.durationShort1 - 1)

      expect(shown()).toBe(true)

      await advance(1)

      expect(shown()).toBe(false)
    })

    it('stays mounted until its exit has been drawn, however late its frames run', async () => {
      await renderTooltip({ closeDelay: 0, defaultOpen: true })
      await laidOut()
      await advance(motion.durationShort2)

      const held = holdFrames()
      await fireEvent(trigger(), 'pressIn', PRESS)
      await advance(motion.durationShort2 * 2)
      const during = shown()
      held.release()

      expect(during).toBe(true)

      await advance(0)

      expect(shown()).toBe(false)
    })

    it('fades out on the accelerating curve', async () => {
      await render(heldOpen(true))
      await laidOut()
      await advance(motion.durationShort2)
      await screen.rerender(heldOpen(false))
      await advance(motion.durationShort1 / 2)

      const ease = Easing.bezier(...motion.easingEmphasizedAccelerate).factory()

      expect(getAnimatedStyle(surface()).opacity).toBeCloseTo(1 - ease(0.5), 2)
    })

    it('stays when it is opened again before it has left', async () => {
      await render(heldOpen(true))
      await laidOut()
      await advance(motion.durationShort2)
      await screen.rerender(heldOpen(false))
      await advance(motion.durationShort1 / 2)
      await screen.rerender(heldOpen(true))
      await advance(motion.durationShort2)

      expect(shown()).toBe(true)
      expect(getAnimatedStyle(surface()).opacity).toBe(1)
    })

    it('appears and goes at once under reduced motion', async () => {
      mockReducedMotion = true
      await render(heldOpen(true))
      await laidOut()
      await advance(0)

      expect(getAnimatedStyle(surface()).opacity).toBe(1)

      await screen.rerender(heldOpen(false))

      expect(shown()).toBe(false)
    })

    it('opens from nothing with isDisabled', async () => {
      const user = setUpUser()
      await renderTooltip({ isDisabled: true })

      await fireEvent(trigger(), 'hoverIn')
      await advance(2000)
      await user.longPress(trigger(), { duration: 1500 })

      expect(shown()).toBe(false)
    })
  })

  describe('disabled', () => {
    it('goes if it was open, and stays gone', async () => {
      await render(disabled(false))
      await fireEvent(trigger(), 'hoverIn')
      await advance(2000)
      await laidOut()
      expect(shown()).toBe(true)

      await screen.rerender(disabled(true))
      await advance(1000)
      expect(shown()).toBe(false)

      await fireEvent(trigger(), 'hoverOut')
      await screen.rerender(disabled(false))
      await advance(2000)
      expect(shown()).toBe(false)
    })

    it('stays gone if it was still waiting to open', async () => {
      const onOpenChange = jest.fn()
      await render(disabled(false, onOpenChange))
      await fireEvent(trigger(), 'hoverIn')
      await advance(200)
      await screen.rerender(disabled(true, onOpenChange))
      await fireEvent(trigger(), 'hoverOut')
      await advance(2000)
      await screen.rerender(disabled(false, onOpenChange))
      await advance(2000)

      expect(shown()).toBe(false)
      expect(onOpenChange).not.toHaveBeenCalled()
    })

    it('is not drawn though it is told to be open', async () => {
      const onOpenChange = jest.fn()
      await renderTooltip({ isDisabled: true, isOpen: true, onOpenChange })
      await advance(2000)

      expect(shown()).toBe(false)
      expect(onOpenChange).toHaveBeenCalledTimes(1)
      expect(onOpenChange).toHaveBeenCalledWith(false)
    })
  })

  describe('placement', () => {
    it('sits by a trigger it was disabled around at first', async () => {
      await render(disabled(true))
      await screen.rerender(disabled(false))
      await fireEvent(trigger(), 'longPress')
      await laidOut()

      expect(styleOf(surface())).toMatchObject({ left: 150, top: 344 })
    })

    it("sits below its trigger, centred on it, Kanso's 4dp away", async () => {
      await renderTooltip({ defaultOpen: true })
      await laidOut()

      expect(styleOf(surface())).toMatchObject({
        left: 150,
        position: 'absolute',
        top: 300 + 40 + 4,
      })
    })

    it('takes the side, the alignment and the offsets', async () => {
      await renderTooltip({
        align: 'start',
        alignOffset: 4,
        defaultOpen: true,
        side: 'bottom',
        sideOffset: 20,
      })
      await laidOut()

      expect(styleOf(surface())).toMatchObject({ left: 184, top: 360 })
    })

    it('flips above its trigger at the bottom of the window', async () => {
      await render(
        withScope(
          <Tooltip defaultOpen label="Supporting text" testID="tooltip">
            <Button testID="bottom">Label</Button>
          </Tooltip>,
        ),
      )
      await laidOut()

      expect(styleOf(surface())).toMatchObject({ top: 750 - 4 - 24 })
    })

    it('opens above its trigger with side="top"', async () => {
      await render(
        withScope(
          <Tooltip
            defaultOpen
            label="Supporting text"
            side="top"
            testID="tooltip"
          >
            <Button testID="trigger">Label</Button>
          </Tooltip>,
        ),
      )
      await laidOut()

      expect(styleOf(surface())).toMatchObject({ top: 300 - 4 - 24 })
    })

    it('is hidden until it is placed', async () => {
      await renderTooltip({ defaultOpen: true })

      expect(styleOf(surface())).toMatchObject({ opacity: 0 })
    })

    it('fades in over duration-short2 once placed', async () => {
      await renderTooltip({ defaultOpen: true })
      await laidOut()
      await advance(0)
      await advance(motion.durationShort2 / 2)
      const midway = getAnimatedStyle(surface()).opacity

      await advance(motion.durationShort2)

      expect(midway).toBeGreaterThan(0)
      expect(midway).toBeLessThan(1)
      expect(getAnimatedStyle(surface()).opacity).toBe(1)
      expect(getAnimatedStyle(surface()).transform).toBeUndefined()
    })
  })

  describe('appearance', () => {
    it("is Kanso's tooltip: ink, the 8dp corner, shadow-2", async () => {
      await renderTooltip({ defaultOpen: true })

      expect(styleOf(surface())).toMatchObject({
        backgroundColor: colors.ink,
        borderRadius: radii.kansoSm,
        boxShadow: theme.shadows.kanso2,
      })
    })

    it('pads its line 10dp at the ends and 6dp above and below, and wraps at 240dp', async () => {
      await renderTooltip({ defaultOpen: true })

      expect(styleOf(surface())).toMatchObject({
        maxWidth: 240,
        paddingHorizontal: 10,
        paddingVertical: 6,
      })
    })

    it('draws its label in t-caption on on-ink', async () => {
      await renderTooltip({ defaultOpen: true })

      expect(
        textStyleOf(screen.getByText('Supporting text', HIDDEN)),
      ).toMatchObject({
        color: colors.onInk,
        fontSize: typography.tCaptionSize,
        lineHeight: typography.tCaptionLineHeight,
      })
    })

    // The ink fill is painted over under forced colours, so the surface
    // keeps a border the mode recolours.
    it('keeps a 1dp edge under forced colours on the web', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      Object.defineProperty(globalThis, 'matchMedia', {
        configurable: true,
        value: () => ({
          addEventListener() {},
          matches: true,
          removeEventListener() {},
        }),
      })
      await renderTooltip({ defaultOpen: true })

      expect(styleOf(surface())).toMatchObject({
        borderColor: colors.ink,
        borderWidth: 1,
      })
    })

    it('keeps no edge without forced colours', async () => {
      await renderTooltip({ defaultOpen: true })

      expect(styleOf(surface()).borderWidth).toBeUndefined()
    })

    it("lands the call site's style and ref on the tooltip", async () => {
      const ref = createRef<HostInstance>()
      await renderTooltip({ defaultOpen: true, ref, style: { minWidth: 120 } })

      expect(styleOf(surface()).minWidth).toBe(120)
      expect(ref.current).not.toBe(null)
    })
  })

  describe('semantics', () => {
    it('keeps the tooltip from screen readers and lets presses through', async () => {
      await renderTooltip({ defaultOpen: true })
      await laidOut()

      expect(surface().props['aria-hidden']).toBe(true)
      expect(styleOf(surface()).pointerEvents).toBe('none')
      expect(surface().parent?.children).toHaveLength(1)
    })

    // The label is the trigger's name by default, which the trigger's own
    // `aria-label` already says: handing it over as a hint as well would have
    // a screen reader read it twice.
    it("leaves the trigger's hint alone as its name, the default", async () => {
      await renderTooltip()

      expect(hint()).toBe(undefined)
    })

    it('reads an icon button named by its own label once', async () => {
      await render(
        withScope(
          <Tooltip label="Add">
            <IconButton aria-label="Add" testID="trigger">
              {PLUS}
            </IconButton>
          </Tooltip>,
        ),
      )

      expect(
        trigger().props.accessibilityLabel ?? trigger().props['aria-label'],
      ).toBe('Add')
      expect(hint()).toBe(undefined)
    })

    it('gives its label to the trigger as the trigger\'s hint with purpose="hint"', async () => {
      await renderTooltip({ purpose: 'hint' })

      expect(hint()).toBe('Supporting text')
    })

    it.each([
      [
        'a Button',
        <Button accessibilityHint="Own hint" key="trigger" testID="trigger">
          Label
        </Button>,
      ],
      [
        'an IconButton',
        <IconButton
          accessibilityHint="Own hint"
          aria-label="Add"
          key="trigger"
          testID="trigger"
        >
          {PLUS}
        </IconButton>,
      ],
      [
        'a FAB',
        <Fab
          accessibilityHint="Own hint"
          aria-label="Add"
          key="trigger"
          testID="trigger"
        >
          {PLUS}
        </Fab>,
      ],
      [
        'a Chip',
        <Chip accessibilityHint="Own hint" key="trigger" testID="trigger">
          Label
        </Chip>,
      ],
    ])("keeps a hint of %s's own", async (_, button) => {
      await render(
        withScope(
          <Tooltip label="Supporting text" purpose="hint">
            {button}
          </Tooltip>,
        ),
      )

      expect(hint()).toBe('Own hint')
    })

    it('describes a Chip, opening on a pointer resting on it and closing on its press', async () => {
      const onOpenChange = jest.fn()
      await render(
        withScope(
          <Tooltip
            delay={100}
            label="Supporting text"
            onOpenChange={onOpenChange}
            purpose="hint"
          >
            <Chip testID="trigger" variant="assist">
              Label
            </Chip>
          </Tooltip>,
        ),
      )

      expect(hint()).toBe('Supporting text')

      await fireEvent(trigger(), 'hoverIn')
      await advance(100)
      await fireEvent(trigger(), 'pressIn', PRESS)

      expect(onOpenChange.mock.calls).toEqual([[true], [false]])
    })

    it("closes a Chip's tooltip once the pointer leaves it, and once a held press ends", async () => {
      const onOpenChange = jest.fn()
      await render(
        withScope(
          <Tooltip
            closeDelay={100}
            delay={100}
            label="Supporting text"
            onOpenChange={onOpenChange}
          >
            <Chip testID="trigger" variant="assist">
              Label
            </Chip>
          </Tooltip>,
        ),
      )

      await fireEvent(trigger(), 'hoverIn')
      await advance(100)
      await fireEvent(trigger(), 'hoverOut')
      await advance(100)

      expect(onOpenChange.mock.calls).toEqual([[true], [false]])

      await fireEvent(trigger(), 'longPress')
      await fireEvent(trigger(), 'pressOut')
      await advance(100)

      expect(onOpenChange.mock.calls).toEqual([
        [true],
        [false],
        [true],
        [false],
      ])
    })

    it('gives no hint while disabled', async () => {
      await renderTooltip({ isDisabled: true, purpose: 'hint' })

      expect(hint()).toBe(undefined)
    })

    it.each([
      [
        'an IconButton',
        <IconButton aria-label="Add" key="trigger" testID="trigger">
          {PLUS}
        </IconButton>,
      ],
      [
        'a FAB',
        <Fab aria-label="Add" key="trigger" testID="trigger">
          {PLUS}
        </Fab>,
      ],
      [
        'a close button',
        <Button key="trigger" slot="close" testID="trigger">
          Label
        </Button>,
      ],
      [
        'a link',
        <Button href="/elsewhere" key="trigger" testID="trigger">
          Label
        </Button>,
      ],
    ])('describes %s, and opens and closes from it', async (_, button) => {
      const onOpenChange = jest.fn()
      await render(
        withScope(
          <Tooltip
            closeDelay={300}
            label="Supporting text"
            onOpenChange={onOpenChange}
            purpose="hint"
          >
            {button}
          </Tooltip>,
        ),
      )

      expect(hint()).toBe('Supporting text')

      await fireEvent(trigger(), 'longPress')
      await fireEvent(trigger(), 'pressOut')
      await advance(300)
      await fireEvent(trigger(), 'longPress')
      await fireEvent(trigger(), 'pressIn', PRESS)

      expect(onOpenChange.mock.calls).toEqual([
        [true],
        [false],
        [true],
        [false],
      ])
    })

    it("keeps the trigger's own handlers, which run first", async () => {
      const calls: string[] = []
      const record = (name: string) => () => {
        calls.push(name)
      }
      await render(
        withScope(
          <Tooltip label="Supporting text" onOpenChange={record('open')}>
            <Button
              onHoverIn={record('hoverIn')}
              onHoverOut={record('hoverOut')}
              onLongPress={record('longPress')}
              onPressIn={record('pressIn')}
              onPressOut={record('pressOut')}
              testID="trigger"
            >
              Label
            </Button>
          </Tooltip>,
        ),
      )

      await fireEvent(trigger(), 'hoverIn')
      await fireEvent(trigger(), 'hoverOut')
      await fireEvent(trigger(), 'pressIn', PRESS)
      await fireEvent(trigger(), 'longPress')
      await fireEvent(trigger(), 'pressOut', PRESS)

      expect(calls).toEqual([
        'hoverIn',
        'hoverOut',
        'pressIn',
        'longPress',
        'open',
        'pressOut',
      ])
    })

    it('leaves a button outside it untouched', async () => {
      await render(withScope(<Button testID="trigger">Label</Button>))

      expect(hint()).toBe(undefined)
    })
  })

  describe('beside a popover', () => {
    it.each([
      [
        'around',
        <Tooltip
          key="tooltip"
          label="Supporting text"
          purpose="hint"
          testID="tooltip"
        >
          <Popover>
            <Button testID="trigger">Open</Button>
            <Popover.Content testID="panel">
              <Popover.Title>Headline</Popover.Title>
            </Popover.Content>
          </Popover>
        </Tooltip>,
      ],
      [
        'inside',
        <Popover key="popover">
          <Tooltip label="Supporting text" purpose="hint" testID="tooltip">
            <Button testID="trigger">Open</Button>
          </Tooltip>
          <Popover.Content testID="panel">
            <Popover.Title>Headline</Popover.Title>
          </Popover.Content>
        </Popover>,
      ],
    ])(
      'describes the trigger from %s it, which still opens the popover',
      async (_, tree) => {
        await render(withScope(tree))

        await fireEvent(trigger(), 'longPress')

        expect(shown()).toBe(true)
        expect(hint()).toBe('Supporting text')

        await fireEvent.press(trigger())

        expect(screen.getByTestId('panel')).toBeTruthy()
      },
    )

    it('leaves the buttons in a modal popover it describes the trigger of untouched', async () => {
      await render(
        withScope(
          <Tooltip label="Supporting text">
            <Popover defaultOpen modal>
              <Button>Open</Button>
              <Popover.Content>
                <Popover.Title>Headline</Popover.Title>
                <Button slot="close" testID="trigger">
                  Dismiss
                </Button>
              </Popover.Content>
            </Popover>
          </Tooltip>,
        ),
      )

      expect(hint()).toBe(undefined)
    })
  })
})
