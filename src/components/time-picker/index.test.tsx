import type { ComponentRef, ReactNode } from 'react'
import type { StyleProp, TextStyle, ViewStyle } from 'react-native'
import type { TestInstance, TestNode } from 'test-renderer'

import { CalendarDateTime, Time } from '@internationalized/date'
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
  within,
} from '@testing-library/react-native'
import { createRef } from 'react'
import {
  DeviceEventEmitter,
  Platform,
  StyleSheet,
  TextInput,
  View,
} from 'react-native'
import { State } from 'react-native-gesture-handler'
import {
  fireGestureHandler,
  getByGestureTestId,
} from 'react-native-gesture-handler/jest-utils'
import { getAnimatedStyle } from 'react-native-reanimated'

import type { TimePickerProps } from '.'

import { TimePicker } from '.'
import { I18nProvider } from '../../i18n/provider'
import { ThemeScope } from '../../theme-scope'
import { scopeFor } from '../../theme/scope'

type Point = readonly [x: number, y: number]

// What the UI thread has handed the JavaScript thread and is held back, as a
// busy JavaScript thread holds it, while a test sets this to a list.
let mockHeld: (() => void)[] | undefined

jest.mock('react-native-worklets', () => {
  const actual = jest.requireActual<{
    scheduleOnRN: (
      run: (...args: unknown[]) => void,
      ...args: unknown[]
    ) => void
  }>('react-native-worklets/src/mock')
  return {
    __esModule: true,
    ...actual,
    scheduleOnRN: (run: (...args: unknown[]) => void, ...args: unknown[]) => {
      if (mockHeld === undefined) {
        actual.scheduleOnRN(run, ...args)
      } else {
        mockHeld.push(() => {
          run(...args)
        })
      }
    },
  }
})

const { theme } = scopeFor('light', {})
const { colors, motion } = theme

const CALL_SITE = { marginTop: 4 }

// The dial's centre and its outer ring's radius, in its own coordinates.
const CENTRE = 128
const OUTER_RING = 101

// One frame at 60 frames a second, in which an animated style follows a
// shared value.
const FRAME = 16

// A fixed time, so every case reads the same whenever it runs.
const TIME = new Time(9, 30)

// Places on the dial, in its own coordinates: the outer ring and the inner
// one at three, six and twelve o'clock.
const OUTER_THREE: Point = [229, 128]
const OUTER_SIX: Point = [128, 229]
const OUTER_TWELVE: Point = [128, 27]
const INNER_THREE: Point = [192, 128]
const INNER_TWELVE: Point = [128, 64]
// Seven minutes past, between two of the minute labels.
const SEVEN_PAST: Point = [
  128 + 101 * Math.sin((7 / 60) * 2 * Math.PI),
  128 - 101 * Math.cos((7 / 60) * 2 * Math.PI),
]

async function advance(milliseconds: number) {
  await act(() => {
    jest.advanceTimersByTime(milliseconds)
  })
}

// The modal's boxes, by the part each stands for.
function boxOf(part: 'hour' | 'minute') {
  return within(container()).getByLabelText(`${part}, Label`)
}

function child(node: TestInstance['children'][number] | undefined) {
  if (node === undefined || typeof node === 'string') {
    throw new TypeError('expected a view')
  }
  return node
}

function clockButton(name = 'Select time Label') {
  return screen.getByRole('button', { name })
}

// The colour a dial label is drawn in, as the UI thread last drew it.
function colourOf(text: string) {
  const label = within(dial()).getByText(text, { includeHiddenElements: true })
  const style: object = getAnimatedStyle(label)
  return 'color' in style ? style.color : undefined
}

// The modal's container, which closes on VoiceOver's escape gesture.
function container() {
  return screen.getByTestId('picker-modal')
}

// The dial, which a screen reader is not shown.
function dial() {
  return screen.getByTestId('picker-dial', { includeHiddenElements: true })
}

// What the dial's labels say, in turn round each ring.
function dialLabels() {
  return findAll(dial(), (node) => node.type === 'Text').map((node) =>
    node.children
      .map((each) => (typeof each === 'string' ? each : ''))
      .join(''),
  )
}

// A pan on the dial, carried through to its end: begun at the first place,
// moved through the rest, and let go at the last.
async function drag(...along: readonly Point[]) {
  const [first = OUTER_TWELVE] = along
  const last = along.at(-1) ?? first
  await act(() => {
    fireGestureHandler(getByGestureTestId('picker-dial-pan'), [
      { state: State.BEGAN, x: first[0], y: first[1] },
      ...along.map(([x, y]) => ({ state: State.ACTIVE, x, y })),
      { state: State.END, x: last[0], y: last[1] },
    ])
  })
  // The gesture runs on the UI thread and hands what it picks to the
  // JavaScript thread after it, which the next frame runs.
  await advance(0)
  await advance(FRAME)
}

// The field's own segments, outside the modal, by what each shows.
function fieldShows() {
  return screen
    .getAllByRole(Platform.OS === 'web' ? 'spinbutton' : 'adjustable')
    .filter((segment) => !isIn(segment, 'picker-modal'))
    .map(textOf)
}

function findAll(
  node: TestInstance['children'][number],
  matches: (node: TestInstance) => boolean,
): TestInstance[] {
  if (typeof node === 'string') {
    return []
  }
  return [
    ...(matches(node) ? [node] : []),
    ...node.children.flatMap((each) => findAll(each, matches)),
  ]
}

// The hand and the views it is drawn in: the whole hand, turned about the
// dial's centre, its line, its handle and the dot on the handle.
function hand() {
  const whole = child(dial().children.at(1))
  const line = child(whole.children.at(0))
  const knob = child(whole.children.at(1))
  return { between: child(knob.children.at(0)), knob, line, whole }
}

// Where the hand's handle is drawn, as the UI thread last drew it: its
// centre in the dial's coordinates, rounded to the dp.
function handle() {
  const { knob, whole } = hand()
  const { rotate } = transformOf(whole)
  const { translateY = 0 } = transformOf(knob)
  const angle = (Number.parseFloat(String(rotate)) * Math.PI) / 180
  const radius = OUTER_RING - Number(translateY)
  return [
    Math.round(CENTRE + radius * Math.sin(angle)),
    Math.round(CENTRE - radius * Math.cos(angle)),
  ]
}

// A pan on the dial held part of the way, which a test can look at before it
// ends.
function heldDrag() {
  const { handlerTag } = getByGestureTestId('picker-dial-pan')
  const send = async (name: string, event: object) => {
    await act(() => {
      DeviceEventEmitter.emit(name, { handlerTag, ...event })
    })
    await advance(0)
    await advance(FRAME)
  }

  return {
    begin: async ([x, y]: Point) => {
      await send('onGestureHandlerStateChange', {
        oldState: State.UNDETERMINED,
        state: State.BEGAN,
        x,
        y,
      })
      await send('onGestureHandlerStateChange', {
        oldState: State.BEGAN,
        state: State.ACTIVE,
        x,
        y,
      })
    },
    end: async ([x, y]: Point) => {
      await send('onGestureHandlerStateChange', {
        oldState: State.ACTIVE,
        state: State.END,
        x,
        y,
      })
    },
    move: async ([x, y]: Point) => {
      await send('onGestureHandlerEvent', { state: State.ACTIVE, x, y })
    },
  }
}

// The hidden input the boxes take their keys through on iOS and Android.
function input() {
  return within(container()).getByDisplayValue(/^ /u, {
    includeHiddenElements: true,
    normalizer: (text) => text,
  })
}

function instanceOf(node: null | TestNode | undefined): TestInstance {
  if (node === null || node === undefined || typeof node === 'string') {
    throw new TypeError('expected an element')
  }
  return node
}

function isIn(node: TestInstance, testID: string) {
  let at: null | TestInstance = node

  while (at !== null) {
    if (at.props.testID === testID) {
      return true
    }
    at = at.parent
  }
  return false
}

// The `Modal` the picker's modal is drawn in.
function modal() {
  let node: null | TestInstance = container()

  while (node !== null && !('onRequestClose' in node.props)) {
    node = node.parent
  }
  if (node === null) {
    throw new TypeError('expected the Modal around the container')
  }
  return node
}

async function open() {
  await fireEvent.press(clockButton())
}

async function renderPicker(
  props: Partial<TimePickerProps> = {},
  wrap?: (children: ReactNode) => ReactNode,
) {
  const picker = (
    <TimePicker
      defaultValue={TIME}
      label="Label"
      locale="en-US"
      testID="picker"
      {...props}
    />
  )

  return render(
    <ThemeScope>{wrap === undefined ? picker : wrap(picker)}</ThemeScope>,
  )
}

// The scrim, the first thing the `Modal` draws, in the view its overlay host
// keeps its content in.
function scrim() {
  return child(child(modal().children[0]).children[0])
}

function styleOf(element: {
  props: { style?: StyleProp<TextStyle | ViewStyle> }
}): TextStyle & ViewStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

async function tap([x, y]: Point) {
  await act(() => {
    fireGestureHandler(getByGestureTestId('picker-dial-tap'), [
      { state: State.BEGAN, x, y },
      { state: State.ACTIVE, x, y },
      { state: State.END, x, y },
    ])
  })
  await advance(0)
  await advance(FRAME)
}

// A segment's or a box's text, its first child's.
function textOf(segment: TestInstance) {
  const text = child(segment.children.at(0)).children.at(0)
  return typeof text === 'string' ? text : undefined
}

// An animated view's transform, as one object.
function transformOf(element: TestInstance): Record<string, unknown> {
  const { transform }: { transform?: unknown } = getAnimatedStyle(element)
  const moves: unknown[] = Array.isArray(transform) ? transform : []
  const merged: Record<string, unknown> = {}
  for (const move of moves) {
    if (typeof move === 'object' && move !== null) {
      Object.assign(merged, move)
    }
  }
  return merged
}

// Types each key into the boxes' hidden input, as the keyboard hands them
// over one change at a time after the space it holds.
async function typeKeys(keys: string) {
  for (const key of keys) {
    // oxlint-disable-next-line no-await-in-loop -- each key is an act of its own, and two acts may not overlap
    await fireEvent.changeText(input(), ` ${key}`)
  }
}

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  mockHeld = undefined
  jest.clearAllMocks()
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe('TimePicker', () => {
  describe('the field', () => {
    it("draws the time in TimeField's segments, and an empty picker's placeholders", async () => {
      await renderPicker()

      expect(fieldShows()).toEqual(['9', '30', 'AM'])

      await renderPicker({ defaultValue: undefined })

      expect(fieldShows()).toEqual(['––', '––', 'AM'])
    })

    it('ends the box in a clock button naming the label, saying whether it is open', async () => {
      await renderPicker()

      expect(clockButton()).toBeEnabled()
      expect(clockButton()).toBeCollapsed()
      expect(
        clockButton().queryAll((node) => node.type === 'RNSVGSvgView'),
      ).toHaveLength(1)

      await open()

      expect(clockButton()).toBeExpanded()
    })

    it('disables the button while the field is disabled or read only', async () => {
      await renderPicker({ isDisabled: true })

      expect(clockButton()).toBeDisabled()

      await renderPicker({ isReadOnly: true })

      expect(clockButton()).toBeDisabled()
    })

    it('puts style, ref and testID on the field as a whole', async () => {
      const ref = createRef<ComponentRef<typeof View>>()

      await renderPicker({ ref, style: CALL_SITE })

      expect(screen.getByTestId('picker')).toHaveStyle(CALL_SITE)
      expect(ref.current).not.toBeNull()
    })
  })

  // Hermes on Android resolves `hour12: false` in en-US to `h24`, and writes
  // the hour from 0 to 23 all the same; React Stately keeps an hour on that
  // cycle one higher than the hour of the day.
  describe('where a twenty-four hour clock resolves to h24, as on Android', () => {
    beforeEach(() => {
      // oxlint-disable-next-line typescript/unbound-method -- called with the formatter as `this`, through `call`
      const resolve = Intl.DateTimeFormat.prototype.resolvedOptions

      jest
        .spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions')
        .mockImplementation(function resolved(this: Intl.DateTimeFormat) {
          const options = resolve.call(this)

          return options.hourCycle === 'h23' && !options.locale.includes('-hc-')
            ? { ...options, hourCycle: 'h24' }
            : options
        })
    })

    afterEach(() => {
      jest.restoreAllMocks()
    })

    it('writes the hour that is chosen, in the field and in the modal', async () => {
      await renderPicker({ defaultValue: new Time(21, 30), hourCycle: 24 })

      expect(fieldShows()).toEqual(['21', '30'])

      await open()

      expect(textOf(boxOf('hour'))).toBe('21')

      await tap(INNER_THREE)

      expect(textOf(boxOf('hour'))).toBe('15')
    })
  })

  describe('the modal', () => {
    it("opens on the dial, headed by the page's words, with the field's time in the boxes", async () => {
      await renderPicker()
      await open()

      expect(
        within(container()).getByRole('heading', { name: 'Select time' }),
      ).toBeOnTheScreen()
      expect(textOf(boxOf('hour'))).toBe('09')
      expect(textOf(boxOf('minute'))).toBe('30')
      expect(dialLabels()).toEqual([
        '12',
        '1',
        '2',
        '3',
        '4',
        '5',
        '6',
        '7',
        '8',
        '9',
        '10',
        '11',
      ])
    })

    it('names itself by its headline and the label on iOS and Android', async () => {
      await renderPicker()
      await open()

      expect(container()).toHaveProp('aria-label', 'Select time, Label')
      expect(container()).toHaveProp('role', 'dialog')
    })

    it('marks the box the dial sets as selected, the hour first', async () => {
      await renderPicker()
      await open()

      expect(styleOf(boxOf('hour')).backgroundColor).toBe(
        colors.primaryContainer,
      )
      expect(styleOf(child(boxOf('hour').children[0])).color).toBe(
        colors.onPrimaryContainer,
      )
      expect(styleOf(boxOf('minute')).backgroundColor).toBe(
        colors.surfaceContainerHighest,
      )
      expect(styleOf(child(boxOf('minute').children[0])).color).toBe(
        colors.onSurface,
      )
    })

    // Kanso's primary container is a step from the unselected box's grey,
    // and its ink the same as the unselected box's, so the fill alone says
    // nothing: the selected box has to differ in something else.
    it('marks the selected box by more than its fill', async () => {
      await renderPicker()
      await open()

      const selected = { ...styleOf(boxOf('hour')), backgroundColor: undefined }
      const unselected = {
        ...styleOf(boxOf('minute')),
        backgroundColor: undefined,
      }

      expect(selected).toMatchObject({
        borderColor: colors.primary,
        borderWidth: 2,
      })
      expect(unselected.borderWidth).toBeUndefined()
      expect(selected).not.toEqual(unselected)
    })

    it('opens on an empty field at the placeholder, else at midnight', async () => {
      await renderPicker({
        defaultValue: undefined,
        placeholderValue: new Time(14, 5),
      })
      await open()

      expect(textOf(boxOf('hour'))).toBe('02')
      expect(textOf(boxOf('minute'))).toBe('05')

      await renderPicker({ defaultValue: undefined })
      await open()

      expect(textOf(boxOf('hour'))).toBe('12')
      expect(textOf(boxOf('minute'))).toBe('00')
    })

    it('draws the colon between the boxes, and no day period box', async () => {
      await renderPicker()
      await open()

      expect(within(container()).queryByLabelText('AM/PM, Label')).toBeNull()
      const colon = within(container()).getByText(':', {
        includeHiddenElements: true,
      })

      expect(styleOf(colon)).toMatchObject({
        color: colors.onSurface,
        textAlign: 'center',
      })
      // The space before the day period is left out with it.
      expect(
        boxOf('hour').parent?.children.flatMap((each) =>
          typeof each !== 'string' && each.type === 'Text' ? each.children : [],
        ),
      ).toEqual([':'])
    })

    it('hides the dial from a screen reader', async () => {
      await renderPicker()
      await open()

      expect(dial()).toHaveProp('aria-hidden', true)
    })

    it('lays the dial out left to right, where its labels are placed', async () => {
      await renderPicker()
      await open()

      let square = dial().parent

      while (square !== null && styleOf(square).width === undefined) {
        square = square.parent
      }

      expect(square).toHaveStyle({ direction: 'ltr' })
    })
  })

  // The drag runs on the UI thread, so the hand follows the finger while the
  // JavaScript thread is busy, and the boxes catch up once it is free.
  describe('the hand, on the UI thread', () => {
    it('follows the finger while the JavaScript thread is busy', async () => {
      await renderPicker()
      await open()

      mockHeld = []
      const held = heldDrag()
      await held.begin(OUTER_TWELVE)
      await held.move(OUTER_SIX)
      await held.move(OUTER_THREE)

      expect(handle()).toEqual([229, 128])
      expect(textOf(boxOf('hour'))).toBe('09')

      // Let go before the JavaScript thread is free: the hand stays where
      // the finger left it rather than going back to nine.
      await held.end(OUTER_THREE)
      expect(handle()).toEqual([229, 128])

      const waiting = mockHeld
      mockHeld = undefined
      await act(() => {
        for (const run of waiting) {
          run()
        }
      })
      await advance(FRAME)

      // The hour is set, and the dial moves on to the minutes, where the
      // hand points at half past.
      expect(textOf(boxOf('hour'))).toBe('03')
      expect(dialLabels()[0]).toBe('00')
      expect(handle()).toEqual([128, 229])
    })

    it('keeps the hand where it was let go while the picks before it catch up', async () => {
      await renderPicker()
      await open()

      mockHeld = []
      const held = heldDrag()
      await held.begin(OUTER_TWELVE)
      await held.move(OUTER_SIX)
      await held.move(OUTER_THREE)
      await held.end(OUTER_THREE)

      // The JavaScript thread runs the picks one at a time: the first two
      // render six o'clock in the boxes, and the hand stays at three.
      const waiting = mockHeld
      mockHeld = undefined
      for (const run of waiting.slice(0, 2)) {
        // oxlint-disable-next-line no-await-in-loop -- each pick is a render of its own, and two acts may not overlap
        await act(() => {
          run()
        })
        // oxlint-disable-next-line no-await-in-loop -- as above
        await advance(FRAME)
      }

      expect(textOf(boxOf('hour'))).toBe('06')
      expect(handle()).toEqual([229, 128])
    })

    it('hands the JavaScript thread a move only when it lands on another minute', async () => {
      await renderPicker()
      await open()
      await fireEvent.press(boxOf('minute'))

      mockHeld = []
      const held = heldDrag()
      await held.begin(OUTER_THREE)
      // A degree either way of three o'clock, still on 15.
      await held.move([229, 126])
      await held.move([229, 130])
      // A minute on, at 16.
      await held.move([
        CENTRE + OUTER_RING * Math.sin((16 / 60) * 2 * Math.PI),
        CENTRE - OUTER_RING * Math.cos((16 / 60) * 2 * Math.PI),
      ])

      // The first pick, then one for 16: the moves that stayed on 15 hand
      // nothing over.
      expect(mockHeld).toHaveLength(2)
      expect(getAnimatedStyle(hand().between).opacity).toBe(1)
    })

    it('draws the label under the hand as selected before React renders', async () => {
      await renderPicker()
      await open()

      mockHeld = []
      const held = heldDrag()
      await held.begin(OUTER_TWELVE)
      await held.move(OUTER_THREE)

      // The boxes still read nine, and the label under the hand is three.
      expect(textOf(boxOf('hour'))).toBe('09')
      expect(colourOf('3')).toBe(colors.onPrimary)
      expect(colourOf('9')).toBe(colors.onSurface)
      expect(colourOf('12')).toBe(colors.onSurface)

      await held.end(OUTER_THREE)
    })

    it('sets the inner ring’s hour where a twenty-four hour drag lands on it', async () => {
      await renderPicker({ hourCycle: 24 })
      await open()

      mockHeld = []
      const held = heldDrag()
      await held.begin(OUTER_TWELVE)
      await held.move(INNER_THREE)

      // The handle comes in to the inner ring, 64dp out, and its label is 15.
      expect(handle()).toEqual([192, 128])
      expect(transformOf(hand().line).scaleY).toBeCloseTo(64 / OUTER_RING)
      expect(colourOf('15')).toBe(colors.onPrimary)
      expect(colourOf('03')).toBe(colors.onSurface)
      expect(textOf(boxOf('hour'))).toBe('09')

      await held.end(INNER_THREE)
      const waiting = mockHeld
      mockHeld = undefined
      await act(() => {
        for (const run of waiting) {
          run()
        }
      })
      await advance(FRAME)

      expect(textOf(boxOf('hour'))).toBe('15')
    })

    it('keeps the afternoon for a tap on a twelve-hour dial', async () => {
      await renderPicker({ defaultValue: new Time(15) })
      await open()

      expect(handle()).toEqual([229, 128])

      mockHeld = []
      await tap([27, 128])

      // The hand is at nine at once, and the boxes catch up with it.
      expect(handle()).toEqual([27, 128])
      expect(colourOf('9')).toBe(colors.onPrimary)
      expect(colourOf('3')).toBe(colors.onSurface)

      const waiting = mockHeld
      mockHeld = undefined
      await act(() => {
        for (const run of waiting) {
          run()
        }
      })
      await advance(FRAME)

      expect(textOf(boxOf('hour'))).toBe('09')
      expect(
        within(container()).getByRole('radio', { name: 'PM' }),
      ).toBeChecked()
    })

    it('keeps a drag’s hold when the tap before it runs late', async () => {
      await renderPicker()
      await open()

      // A tap at nine, then a drag that begins at three before the
      // JavaScript thread has taken the tap.
      mockHeld = []
      await tap([27, 128])
      await heldDrag().begin(OUTER_THREE)

      // The tap's pick is held first, the drag's grab after it. The pick
      // runs and renders the dial on the minutes: the hand stays with the
      // drag.
      expect(mockHeld).toHaveLength(2)
      const [pick] = mockHeld
      mockHeld = []
      await act(() => {
        pick()
      })
      await advance(FRAME)

      expect(handle()).toEqual([229, 128])
    })

    it('sets the part the hand was turned for, when a drag begins before the dial moves on', async () => {
      await renderPicker()
      await open()

      // An hour drag lets go at three, and the next drag, at nine, begins
      // before the JavaScript thread has moved the dial on to the minutes,
      // so the hand is turned for an hour again.
      mockHeld = []
      await drag(OUTER_TWELVE, OUTER_THREE)
      const first = mockHeld
      mockHeld = []
      const held = heldDrag()
      await held.begin([27, 128])
      await held.end([27, 128])
      const second = mockHeld
      mockHeld = undefined

      // The first drag's work renders the dial on the minutes before the
      // second drag's picks run.
      for (const waiting of [first, second]) {
        // oxlint-disable-next-line no-await-in-loop -- each drag's work is a render of its own, and two acts may not overlap
        await act(() => {
          for (const run of waiting) {
            run()
          }
        })
        // oxlint-disable-next-line no-await-in-loop -- as above
        await advance(FRAME)
      }

      // The second drag set the hour it pointed at, nine rather than a
      // minute at 45, and left the minutes.
      expect(textOf(boxOf('hour'))).toBe('09')
      expect(textOf(boxOf('minute'))).toBe('30')
    })

    it('runs its callbacks on the UI thread', async () => {
      await renderPicker()
      await open()

      expect(getByGestureTestId('picker-dial-pan').config.runOnJS).not.toBe(
        true,
      )
      expect(getByGestureTestId('picker-dial-tap').config.runOnJS).not.toBe(
        true,
      )
    })

    it('turns the hand to the part a box press picks', async () => {
      await renderPicker()
      await open()

      expect(handle()).toEqual([27, 128])

      await fireEvent.press(boxOf('minute'))
      await advance(FRAME)

      expect(handle()).toEqual([128, 229])
    })

    it('draws the hand in primary, 2dp wide, shortened for the inner ring', async () => {
      await renderPicker({ defaultValue: new Time(15), hourCycle: 24 })
      await open()

      const { knob, line } = hand()
      expect(styleOf(line)).toMatchObject({
        backgroundColor: colors.primary,
        height: OUTER_RING,
        transformOrigin: 'bottom',
        width: 2,
      })
      expect(styleOf(knob)).toMatchObject({
        backgroundColor: colors.primary,
        height: 48,
        width: 48,
      })
      expect(transformOf(line).scaleY).toBeCloseTo(64 / OUTER_RING)
    })
  })

  describe('the dial', () => {
    // The dial is drawn in dp, and at 200% the 24-hour dial's inner ring
    // ran into itself and the outer one.
    it('grows its labels with the OS text size no further than 130%', async () => {
      await renderPicker({ hourCycle: 24 })
      await open()

      for (const label of ['00', '12', '13', '23']) {
        expect(
          screen.getByText(label, { includeHiddenElements: true }).props
            .maxFontSizeMultiplier,
        ).toBe(1.3)
      }
    })

    it('sets the hour where a drag lets go, then moves on to the minutes', async () => {
      await renderPicker()
      await open()
      await drag(OUTER_TWELVE, OUTER_SIX, OUTER_THREE)

      expect(textOf(boxOf('hour'))).toBe('03')
      expect(styleOf(boxOf('minute')).backgroundColor).toBe(
        colors.primaryContainer,
      )
      expect(dialLabels()).toEqual([
        '00',
        '05',
        '10',
        '15',
        '20',
        '25',
        '30',
        '35',
        '40',
        '45',
        '50',
        '55',
      ])
    })

    it('sets the minute where a tap lands, to the minute', async () => {
      await renderPicker()
      await open()
      await fireEvent.press(boxOf('minute'))
      await tap(OUTER_THREE)

      expect(textOf(boxOf('minute'))).toBe('15')

      await tap(SEVEN_PAST)

      expect(textOf(boxOf('minute'))).toBe('07')
    })

    it('draws the label under the handle in on primary, and a dot on the handle between labels', async () => {
      await renderPicker()
      await open()

      expect(colourOf('9')).toBe(colors.onPrimary)
      expect(colourOf('10')).toBe(colors.onSurface)

      await fireEvent.press(boxOf('minute'))
      await advance(FRAME)

      expect(colourOf('30')).toBe(colors.onPrimary)

      // The dot on the handle, in on primary, shown only between labels.
      const dot = () => getAnimatedStyle(hand().between).opacity

      expect(styleOf(hand().between)).toMatchObject({
        backgroundColor: colors.onPrimary,
        height: 4,
        width: 4,
      })
      expect(dot()).toBe(0)

      await tap(SEVEN_PAST)

      // Between labels, no label is drawn as selected.
      expect(dot()).toBe(1)
      expect(colourOf('05')).toBe(colors.onSurface)
      expect(colourOf('10')).toBe(colors.onSurface)
      expect(colourOf('30')).toBe(colors.onSurface)
    })

    it('keeps the half of the day on a twelve-hour clock', async () => {
      await renderPicker({ defaultValue: new Time(21, 30) })
      await open()
      await tap(OUTER_THREE)

      expect(textOf(boxOf('hour'))).toBe('03')
      expect(
        within(container()).getByRole('radio', { name: 'PM' }),
      ).toBeChecked()
    })

    it("puts a twenty-four hour clock's second half on an inner ring", async () => {
      await renderPicker({ hourCycle: 24 })
      await open()

      expect(dialLabels()).toHaveLength(24)
      expect(dialLabels().slice(12, 14)).toEqual(['12', '13'])

      await tap(INNER_THREE)

      expect(textOf(boxOf('hour'))).toBe('15')

      await fireEvent.press(boxOf('hour'))
      await tap(OUTER_TWELVE)

      expect(textOf(boxOf('hour'))).toBe('00')

      await fireEvent.press(boxOf('hour'))
      await tap(INNER_TWELVE)

      expect(textOf(boxOf('hour'))).toBe('12')
    })

    it("draws the handle on the ring of the hour's label", async () => {
      await renderPicker({ defaultValue: new Time(15), hourCycle: 24 })
      await open()

      expect(handle()).toEqual([192, 128])

      await renderPicker({ defaultValue: new Time(3), hourCycle: 24 })
      await open()

      expect(handle()).toEqual([229, 128])
    })

    it('stays on the hours when the field shows no minutes', async () => {
      await renderPicker({ granularity: 'hour' })
      await open()
      await tap(OUTER_THREE)

      expect(textOf(boxOf('hour'))).toBe('03')
      expect(within(container()).queryByLabelText('minute, Label')).toBeNull()
      expect(dialLabels()[0]).toBe('12')
    })

    it('follows the box pressed, without raising the keyboard', async () => {
      await renderPicker()
      await open()
      const focus = jest.spyOn(TextInput.prototype, 'focus').mockClear()

      await fireEvent.press(boxOf('minute'))

      expect(dialLabels()[0]).toBe('00')
      expect(focus).not.toHaveBeenCalled()

      await fireEvent.press(boxOf('hour'))

      expect(dialLabels()[0]).toBe('12')
    })
  })

  describe('the period selector', () => {
    it("offers the locale's two words as radios, the one the time is in checked", async () => {
      await renderPicker()
      await open()

      const group = within(container()).getByLabelText('AM/PM')

      expect(group).toHaveProp('role', 'radiogroup')

      expect(within(group).getByRole('radio', { name: 'AM' })).toBeChecked()
      expect(within(group).getByRole('radio', { name: 'PM' })).not.toBeChecked()
    })

    it('moves the time into the other half of the day, and leaves it on the same one', async () => {
      await renderPicker()
      await open()
      await fireEvent.press(
        within(container()).getByRole('radio', { name: 'PM' }),
      )

      expect(
        within(container()).getByRole('radio', { name: 'PM' }),
      ).toBeChecked()
      expect(dialLabels()[0]).toBe('12')

      await fireEvent.press(screen.getByRole('button', { name: 'OK' }))
      await advance(motion.durationShort2)

      expect(fieldShows()).toEqual(['9', '30', 'PM'])

      await open()
      await fireEvent.press(
        within(container()).getByRole('radio', { name: 'PM' }),
      )
      await fireEvent.press(screen.getByRole('button', { name: 'OK' }))

      expect(fieldShows()).toEqual(['9', '30', 'PM'])

      await advance(motion.durationShort2)
      await open()
      await fireEvent.press(
        within(container()).getByRole('radio', { name: 'AM' }),
      )
      await fireEvent.press(screen.getByRole('button', { name: 'OK' }))

      expect(fieldShows()).toEqual(['9', '30', 'AM'])
    })

    it('draws the chosen half on tertiary container, outlined in primary', async () => {
      await renderPicker()
      await open()

      expect(
        styleOf(within(container()).getByRole('radio', { name: 'AM' }))
          .backgroundColor,
      ).toBe(colors.tertiaryContainer)
      expect(
        styleOf(within(container()).getByRole('radio', { name: 'PM' }))
          .backgroundColor,
      ).toBeUndefined()
      expect(
        styleOf(
          within(container()).getByText('AM', { includeHiddenElements: true }),
        ).color,
      ).toBe(colors.onTertiaryContainer)
      expect(
        styleOf(
          within(container()).getByText('PM', { includeHiddenElements: true }),
        ).color,
      ).toBe(colors.onSurfaceVariant)
      expect(
        styleOf(within(container()).getByRole('radio', { name: 'AM' })),
      ).toMatchObject({ borderColor: colors.primary, borderWidth: 2 })
      expect(
        styleOf(within(container()).getByRole('radio', { name: 'PM' }))
          .borderColor,
      ).not.toBe(colors.primary)
    })

    it('is not drawn on a twenty-four hour clock', async () => {
      await renderPicker({ hourCycle: 24 })
      await open()

      expect(within(container()).queryByLabelText('AM/PM')).toBeNull()
    })
  })

  describe('the input variant', () => {
    it('swaps the dial for boxes to type into, each named under it', async () => {
      await renderPicker()
      await open()
      await fireEvent.press(screen.getByRole('button', { name: 'Enter time' }))

      expect(
        within(container()).getByRole('heading', { name: 'Enter time' }),
      ).toBeOnTheScreen()
      expect(
        screen.queryByTestId('picker-dial', { includeHiddenElements: true }),
      ).toBeNull()
      expect(
        within(container()).getByText('Hour', {
          includeHiddenElements: true,
        }),
      ).toBeOnTheScreen()
      expect(
        within(container()).getByText('Minute', {
          includeHiddenElements: true,
        }),
      ).toBeOnTheScreen()
    })

    it('names the boxes left to right, under the hour and the minute they name', async () => {
      await renderPicker()
      await open()
      await fireEvent.press(screen.getByRole('button', { name: 'Enter time' }))

      const hour = within(container()).getByText('Hour', {
        includeHiddenElements: true,
      })
      expect(styleOf(instanceOf(hour.parent)).direction).toBe('ltr')
    })

    // React Native Web knows no `direction` style: held in the stylesheet,
    // it logged "Invalid style property" in the console as the picker
    // opened, and was dropped.
    it('names the boxes left to right on the web through their `dir`', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      await renderPicker()
      await open()
      await fireEvent.press(screen.getByRole('button', { name: 'Enter time' }))

      const hour = within(container()).getByText('Hour', {
        includeHiddenElements: true,
      })
      const captions = instanceOf(hour.parent)
      expect(captions.props.dir).toBe('ltr')
      expect(styleOf(captions).direction).toBeUndefined()
    })

    it('raises the keyboard on the box the dial set, and takes the time typed', async () => {
      await renderPicker()
      await open()
      const focus = jest.spyOn(TextInput.prototype, 'focus').mockClear()

      await fireEvent.press(screen.getByRole('button', { name: 'Enter time' }))

      expect(focus).toHaveBeenCalled()

      await typeKeys('11')

      expect(textOf(boxOf('hour'))).toBe('11')
      expect(styleOf(boxOf('minute')).backgroundColor).toBe(
        colors.primaryContainer,
      )

      await typeKeys('45')

      expect(textOf(boxOf('minute'))).toBe('45')
      // Focus stays on the minute, passing the day period by.
      expect(styleOf(boxOf('minute')).borderWidth).toBe(2)
    })

    it('opens on the input variant where defaultMode says, and switches back to the dial', async () => {
      await renderPicker({ defaultMode: 'input', defaultOpen: true })

      expect(
        screen.queryByTestId('picker-dial', { includeHiddenElements: true }),
      ).toBeNull()

      const focus = jest.spyOn(TextInput.prototype, 'focus').mockClear()
      const blur = jest.spyOn(TextInput.prototype, 'blur').mockClear()

      await fireEvent.press(screen.getByRole('button', { name: 'Select time' }))

      expect(focus).not.toHaveBeenCalled()
      expect(blur).toHaveBeenCalled()

      expect(dial()).toBeOnTheScreen()
      expect(
        within(container()).queryByText('Hour', {
          includeHiddenElements: true,
        }),
      ).toBeNull()
    })

    it('outlines the box being typed into', async () => {
      await renderPicker({ defaultMode: 'input' })
      await open()
      await fireEvent.press(boxOf('minute'))

      expect(styleOf(boxOf('minute'))).toMatchObject({
        backgroundColor: colors.primaryContainer,
        borderColor: colors.primary,
        borderWidth: 2,
      })
      expect(styleOf(boxOf('hour')).borderWidth).toBeUndefined()
    })
  })

  describe('closing', () => {
    it('writes the picked time back on OK, and closes', async () => {
      const onChange = jest.fn()
      const onOpenChange = jest.fn()

      await renderPicker({ onChange, onOpenChange })
      await open()
      await tap(OUTER_THREE)
      await tap(OUTER_SIX)
      await fireEvent.press(screen.getByRole('button', { name: 'OK' }))

      expect(onChange).toHaveBeenLastCalledWith(new Time(3, 30))
      expect(onOpenChange).toHaveBeenLastCalledWith(false)
      expect(fieldShows()).toEqual(['3', '30', 'AM'])

      await advance(motion.durationShort2)

      expect(
        screen.queryByTestId('picker-modal', { includeHiddenElements: true }),
      ).toBeNull()
    })

    it("keeps a date and time's date", async () => {
      const onChange = jest.fn()

      await renderPicker({
        defaultValue: new CalendarDateTime(2026, 9, 15, 9, 30),
        onChange,
      })
      await open()
      await tap(OUTER_THREE)
      await fireEvent.press(screen.getByRole('button', { name: 'OK' }))

      expect(onChange).toHaveBeenLastCalledWith(
        new CalendarDateTime(2026, 9, 15, 3, 30),
      )
    })

    it('leaves the field as it was on Cancel, and opens again from its time', async () => {
      const onChange = jest.fn()

      await renderPicker({ onChange })
      await open()
      await tap(OUTER_THREE)
      await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }))

      expect(onChange).not.toHaveBeenCalled()
      expect(fieldShows()).toEqual(['9', '30', 'AM'])

      await advance(motion.durationShort2)
      await open()

      expect(textOf(boxOf('hour'))).toBe('09')
      expect(dialLabels()[0]).toBe('12')
    })

    it('scales up from 90% as it opens, and back down to it as it closes', async () => {
      await renderPicker()
      await open()
      await advance(0)

      expect(transformOf(container()).scale).toBe(0.9)

      await advance(motion.durationShort3)

      expect(transformOf(container()).scale).toBe(1)

      await fireEvent(container(), 'accessibilityEscape')
      await advance(motion.durationShort2 - 1)
      const { scale } = transformOf(
        screen.getByTestId('picker-modal', { includeHiddenElements: true }),
      )

      expect(scale).toBeGreaterThan(0.9)
      expect(scale).toBeLessThan(0.91)
    })

    it('starts again from the field when opened again while its exit runs', async () => {
      await renderPicker()
      await open()
      await tap(OUTER_THREE)
      await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }))
      await open()

      expect(textOf(boxOf('hour'))).toBe('09')
    })

    it('closes on a press on the scrim and on the back gesture, writing nothing', async () => {
      const onChange = jest.fn()
      await renderPicker({ onChange })
      await open()
      await fireEvent.press(scrim())
      await advance(motion.durationShort2)

      expect(
        screen.queryByTestId('picker-modal', { includeHiddenElements: true }),
      ).toBeNull()

      await open()
      await fireEvent(modal(), 'requestClose')

      expect(clockButton()).toBeCollapsed()
      expect(onChange).not.toHaveBeenCalled()
    })

    it('closes on VoiceOver’s escape gesture', async () => {
      await renderPicker()
      await open()
      await fireEvent(container(), 'accessibilityEscape')

      expect(clockButton()).toBeCollapsed()
    })

    it('reports and follows an open state the call site holds', async () => {
      const onOpenChange = jest.fn()

      await renderPicker({ isOpen: false, onOpenChange })
      await open()

      expect(onOpenChange).toHaveBeenLastCalledWith(true)
      expect(
        screen.queryByTestId('picker-modal', { includeHiddenElements: true }),
      ).toBeNull()

      await renderPicker({ isOpen: true })

      expect(container()).toBeOnTheScreen()
    })
  })

  describe('words', () => {
    it('says what the props say', async () => {
      await renderPicker({
        cancelLabel: 'Leave',
        confirmLabel: 'Keep',
        defaultOpen: true,
        enterTimeLabel: 'Type it',
        selectTimeLabel: 'Pick it',
      })

      expect(clockButton('Pick it Label')).toBeExpanded()
      expect(
        within(container()).getByRole('heading', { name: 'Pick it' }),
      ).toBeOnTheScreen()
      expect(screen.getByRole('button', { name: 'Type it' })).toBeEnabled()
      expect(screen.getByRole('button', { name: 'Leave' })).toBeEnabled()
      expect(screen.getByRole('button', { name: 'Keep' })).toBeEnabled()
    })

    it("speaks the locale's words, the prop's or the provider's", async () => {
      await renderPicker({ defaultOpen: true, locale: 'de-DE' })

      expect(clockButton('Uhrzeit auswählen Label')).toBeExpanded()
      expect(screen.getByRole('button', { name: 'Abbrechen' })).toBeEnabled()
      expect(within(container()).queryByLabelText('AM/PM')).toBeNull()

      await renderPicker({ defaultOpen: true, locale: undefined }, (picker) => (
        <I18nProvider locale="pt-BR">{picker}</I18nProvider>
      ))

      expect(clockButton('Selecione o horário Label')).toBeExpanded()

      await fireEvent.press(
        screen.getByRole('button', { name: 'Digite o horário' }),
      )

      expect(
        within(container()).getByText('Hora', {
          includeHiddenElements: true,
        }),
      ).toBeOnTheScreen()
    })
  })

  it('scrolls the container only when its content runs past the room it has', async () => {
    await renderPicker({ defaultOpen: true })

    const scroll = child(container().children[0])

    expect(scroll.props.scrollEnabled).toBe(false)

    await fireEvent(scroll, 'layout', {
      nativeEvent: { layout: { height: 300, width: 328, x: 0, y: 0 } },
    })
    await fireEvent(scroll, 'contentSizeChange', 328, 520)

    expect(scroll.props.scrollEnabled).toBe(true)

    await fireEvent(scroll, 'layout', {
      nativeEvent: { layout: { height: 520, width: 328, x: 0, y: 0 } },
    })

    expect(scroll.props.scrollEnabled).toBe(false)
  })
})
