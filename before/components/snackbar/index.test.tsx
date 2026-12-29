import type { ComponentRef, ReactNode } from 'react'
import type { StyleProp, TextStyle, ViewStyle } from 'react-native'
import type { EdgeInsets } from 'react-native-safe-area-context'
import type { TestInstance, TestNode } from 'test-renderer'

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals'
import { errorPath } from '@kanso-labs/kanso-ui-core/glyphs'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { createRef } from 'react'
import {
  AccessibilityInfo,
  Dimensions,
  I18nManager,
  Platform,
  StyleSheet,
  View,
} from 'react-native'
import { getAnimatedStyle } from 'react-native-reanimated'
import { SafeAreaInsetsContext } from 'react-native-safe-area-context'

import type { SnackbarOptions, SnackbarProps, SnackbarQueue } from '.'

import { Snackbar } from '.'
import { holdFrames } from '../../testing/frames'
import { ThemeScope } from '../../theme-scope'
import { scopeFor } from '../../theme/scope'

// What the next snackbar the device draws is told about reduced motion.
let mockReducedMotion = false

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual<object>('react-native-reanimated'),
  useReducedMotion: () => mockReducedMotion,
}))

const { theme } = scopeFor('light', {})
const { colors, motion, spacing } = theme

const INITIAL = {
  screen: Dimensions.get('screen'),
  window: Dimensions.get('window'),
}

const INSETS: EdgeInsets = { bottom: 34, left: 12, right: 8, top: 47 }

const OFFSET = { marginBottom: 4 }

async function advance(milliseconds: number) {
  await act(() => {
    jest.advanceTimersByTime(milliseconds)
  })
}

// Shows a message, as a call site anywhere in the app would.
async function announce(
  queue: SnackbarQueue,
  message = 'Label',
  options: SnackbarOptions = {},
) {
  let key = ''
  await act(() => {
    key = queue.add(message, options)
  })
  return key
}

function child(node: TestNode | undefined): TestInstance {
  if (node === undefined || typeof node === 'string') {
    throw new TypeError('expected a view')
  }
  return node
}

function colorOf(element: { props: { style?: StyleProp<TextStyle> } }) {
  return StyleSheet.flatten([element.props.style])?.color
}

// Says a closed message has gone once its exit fade has run, and not
// before: a message closed late is still on screen then.
async function expectGone(message: string) {
  await advance(motion.durationShort2)
  expect(screen.queryByText(message)).toBeNull()
}

// Has the browser report forced colours, as Windows High Contrast does,
// until the test ends.
function forceColors() {
  const query = {
    addEventListener() {},
    matches: true,
    removeEventListener() {},
  }
  Object.defineProperty(globalThis, 'matchMedia', {
    configurable: true,
    value: () => query,
  })
}

// The paths drawn anywhere under a view, which is how a glyph is told apart.
function pathsIn(node: TestInstance): unknown[] {
  return [
    ...(node.type === 'RNSVGPath' ? [node.props.d as unknown] : []),
    ...node.children.flatMap((item) =>
      typeof item === 'string' ? [] : pathsIn(item),
    ),
  ]
}

// How far past each edge a control takes a press.
function reachOf(control: TestInstance) {
  const slop: unknown = control.props.hitSlop
  const edge = (name: string) =>
    typeof slop === 'object' && slop !== null
      ? Number(Object.entries(slop).find(([key]) => key === name)?.[1] ?? 0)
      : 0

  return {
    bottom: edge('bottom'),
    left: edge('left'),
    right: edge('right'),
    top: edge('top'),
  }
}

// The region the snackbar draws its messages in.
function region() {
  return screen.getByTestId('region')
}

async function renderSnackbar(
  queue: SnackbarQueue,
  props: Partial<SnackbarProps> = {},
  insets?: EdgeInsets,
) {
  const snackbar = <Snackbar queue={queue} testID="region" {...props} />

  return render(
    <ThemeScope>
      {insets === undefined ? snackbar : withInsets(insets, snackbar)}
    </ThemeScope>,
  )
}

// The window as the platform reports it when it changes, which is what the
// size class follows.
function resize(width: number) {
  Dimensions.set({ ...INITIAL, window: { ...INITIAL.window, width } })
}

// Spies on what is said to VoiceOver and TalkBack.
function spyOnAnnouncements() {
  return jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
}

// The strip a message is drawn on, which is the region's one child while a
// message is up.
function strip() {
  return child(region().children[0])
}

function styleOf(element: {
  props: { style?: StyleProp<ViewStyle> }
}): ViewStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

// How far below its place an animated style puts the strip.
function translationOf(style: { transform?: unknown }) {
  const steps: readonly unknown[] = Array.isArray(style.transform)
    ? style.transform
    : []
  const [step] = steps

  return step !== null &&
    typeof step === 'object' &&
    'translateY' in step &&
    typeof step.translateY === 'number'
    ? step.translateY
    : undefined
}

function withInsets(insets: EdgeInsets, children: ReactNode) {
  return (
    <SafeAreaInsetsContext value={insets}>{children}</SafeAreaInsetsContext>
  )
}

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  Reflect.deleteProperty(globalThis, 'matchMedia')
  mockReducedMotion = false
  Dimensions.set(INITIAL)
  jest.restoreAllMocks()
  jest.clearAllMocks()
  jest.useRealTimers()
})

describe('Snackbar', () => {
  describe('the queue', () => {
    it('draws nothing until a message is added', async () => {
      await renderSnackbar(new Snackbar.Queue())

      expect(region().children).toEqual([])
    })

    it('shows a message added once it is mounted', async () => {
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)

      await announce(queue, 'First item saved')

      expect(screen.getByText('First item saved')).toBeTruthy()
    })

    it('shows a message added before it was mounted', async () => {
      const queue = new Snackbar.Queue()
      queue.add('First item saved')

      await renderSnackbar(queue)

      expect(screen.getByText('First item saved')).toBeTruthy()
    })

    it('shows one message at a time, closing the one a newer replaces', async () => {
      const queue = new Snackbar.Queue()
      const first = jest.fn()
      await renderSnackbar(queue)

      await announce(queue, 'First item', { onClose: first })
      await announce(queue, 'Second item')

      expect(screen.queryByText('First item')).toBeNull()
      expect(screen.getByText('Second item')).toBeTruthy()
      expect(region().children).toHaveLength(1)
      expect(first).toHaveBeenCalledTimes(1)
    })

    it('never brings back a message a newer one replaced', async () => {
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)
      await announce(queue, 'First item')
      const second = await announce(queue, 'Second item')

      await act(() => {
        queue.close(second)
      })

      await advance(motion.durationShort2)
      expect(region().children).toEqual([])
    })

    it('shows the next message once the first has closed', async () => {
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)
      const first = await announce(queue, 'First item')
      await act(() => {
        queue.close(first)
      })

      await announce(queue, 'Second item')

      expect(screen.getByText('Second item')).toBeTruthy()
    })

    it('closes a message by its key, running its onClose', async () => {
      const queue = new Snackbar.Queue()
      const onClose = jest.fn()
      await renderSnackbar(queue)
      const key = await announce(queue, 'Label', { onClose })

      await act(() => {
        queue.close(key)
      })

      await expectGone('Label')
      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('stays drawn until its exit has been drawn, however late its frames run', async () => {
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)
      const key = await announce(queue, 'Label')

      const frames = holdFrames()
      await act(() => {
        queue.close(key)
      })
      await advance(motion.durationShort2 * 2)
      // A leaving message is hidden from assistive technology, though drawn.
      const during = screen.queryByText('Label', {
        includeHiddenElements: true,
      })
      frames.release()

      expect(during).not.toBeNull()

      await advance(0)

      expect(
        screen.queryByText('Label', { includeHiddenElements: true }),
      ).toBeNull()
    })

    it('ignores the key of a message already gone', async () => {
      const queue = new Snackbar.Queue()
      const onClose = jest.fn()
      await renderSnackbar(queue)
      const first = await announce(queue, 'First item', { onClose })
      await announce(queue, 'Second item')

      await act(() => {
        queue.close(first)
      })

      expect(screen.getByText('Second item')).toBeTruthy()
      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('clears the message on screen, running its onClose', async () => {
      const queue = new Snackbar.Queue()
      const onClose = jest.fn()
      await renderSnackbar(queue)
      await announce(queue, 'Label', { onClose })

      await act(() => {
        queue.clear()
      })

      await advance(motion.durationShort2)
      expect(region().children).toEqual([])
      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('is empty by the time onClose runs, so it can add the next', async () => {
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)
      const key = await announce(queue, 'First item', {
        onClose: () => {
          queue.add('Second item')
        },
      })

      await act(() => {
        queue.close(key)
      })

      expect(screen.getByText('Second item')).toBeTruthy()
    })
  })

  describe('the announcement', () => {
    it('says each message on iOS, after what is being said', async () => {
      jest.replaceProperty(Platform, 'OS', 'ios')
      const said = spyOnAnnouncements()
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)

      await announce(queue, 'First item')
      await announce(queue, 'Second item')

      expect(said.mock.calls).toEqual([
        ['First item', { queue: true }],
        ['Second item', { queue: true }],
      ])
      expect(region().props.accessibilityLiveRegion).toBeUndefined()
      expect(region().props['aria-live']).toBeUndefined()
    })

    // Fabric flattens a view with layout props alone into its parent, and
    // the live region with it, so the region is kept a native view.
    it('is a polite live region on Android, mounted before any message and kept a view of its own', async () => {
      jest.replaceProperty(Platform, 'OS', 'android')
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)

      expect(region().props.accessibilityLiveRegion).toBe('polite')
      expect(region().props.collapsable).toBe(false)

      await announce(queue, 'First item')

      expect(screen.getByText('First item')).toBeTruthy()
    })

    // TalkBack reads the region, so an announcement beside it read a message
    // with an action twice: the words, then the words with the button.
    it('announces nothing on Android, where the region reads each message', async () => {
      jest.replaceProperty(Platform, 'OS', 'android')
      const said = spyOnAnnouncements()
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)

      await announce(queue, 'First item')
      await announce(queue, 'Second item', {
        action: { label: 'Undo', onPress() {} },
      })

      expect(screen.getByText('Second item')).toBeTruthy()
      expect(said).not.toHaveBeenCalled()
    })

    it('is a polite live region under React Native Web', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      const said = spyOnAnnouncements()
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)

      await announce(queue, 'First item')

      expect(region().props['aria-live']).toBe('polite')
      expect(region().props.accessibilityLiveRegion).toBeUndefined()
      expect(said).not.toHaveBeenCalled()
    })

    it('says nothing while the queue is empty', async () => {
      jest.replaceProperty(Platform, 'OS', 'ios')
      const said = spyOnAnnouncements()
      await renderSnackbar(new Snackbar.Queue())

      expect(said).not.toHaveBeenCalled()
    })

    it('never moves focus to the strip', async () => {
      const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)

      await announce(queue, 'Label', {
        action: { label: 'Undo', onPress() {} },
      })

      expect(send).not.toHaveBeenCalled()
    })
  })

  describe('how long a message stays', () => {
    it('closes a message alone after six seconds', async () => {
      const queue = new Snackbar.Queue()
      const onClose = jest.fn()
      await renderSnackbar(queue)
      await announce(queue, 'Label', { onClose })

      await advance(5999)
      expect(screen.getByText('Label')).toBeTruthy()

      await advance(1)
      await expectGone('Label')
      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('closes a message after a longer timeout it was given', async () => {
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)
      await announce(queue, 'Label', { timeout: 8000 })

      await advance(7999)
      expect(screen.getByText('Label')).toBeTruthy()

      await advance(1)
      await expectGone('Label')
    })

    it('holds a shorter timeout to six seconds, and says so in development', async () => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)
      await announce(queue, 'Label', { timeout: 2000 })

      await advance(5999)
      expect(screen.getByText('Label')).toBeTruthy()

      await advance(1)
      await expectGone('Label')
      expect(warn.mock.calls.join(' ')).toMatch(/6000ms/)
    })

    it('keeps a message with a timeout of 0 until it is closed', async () => {
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)
      await announce(queue, 'Label', { timeout: 0 })

      await advance(60_000)

      expect(screen.getByText('Label')).toBeTruthy()
    })

    it('times a newer message from when it arrived', async () => {
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)
      await announce(queue, 'First item')
      await advance(4000)

      await announce(queue, 'Second item')
      await advance(4000)

      expect(screen.getByText('Second item')).toBeTruthy()
    })

    it('closes a message with an action after ten seconds while no screen reader runs', async () => {
      jest.replaceProperty(Platform, 'OS', 'ios')
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)
      await announce(queue, 'Label', {
        action: { label: 'Undo', onPress() {} },
      })

      await advance(9999)
      expect(screen.getByText('Label')).toBeTruthy()

      await advance(1)
      await expectGone('Label')
    })

    it('holds a shorter timeout with an action to ten seconds', async () => {
      jest.spyOn(console, 'warn').mockImplementation(() => {})
      jest.replaceProperty(Platform, 'OS', 'ios')
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)
      await announce(queue, 'Label', {
        action: { label: 'Undo', onPress() {} },
        timeout: 7000,
      })

      await advance(9999)
      expect(screen.getByText('Label')).toBeTruthy()

      await advance(1)
      await expectGone('Label')
    })

    it.each(['ios', 'android'] as const)(
      'keeps a message with an action until it is closed while a screen reader runs on %s',
      async (os) => {
        jest.replaceProperty(Platform, 'OS', os)
        jest
          .spyOn(AccessibilityInfo, 'isScreenReaderEnabled')
          .mockResolvedValue(true)
        const recommended = jest.spyOn(
          AccessibilityInfo,
          'getRecommendedTimeoutMillis',
        )
        const queue = new Snackbar.Queue()
        const onClose = jest.fn()
        const onPress = jest.fn()
        await renderSnackbar(queue)
        await announce(queue, 'Label', {
          action: { label: 'Undo', onPress },
          onClose,
          timeout: 12_000,
        })

        await advance(60_000)
        expect(screen.getByText('Label')).toBeTruthy()
        expect(recommended).not.toHaveBeenCalled()

        await fireEvent.press(screen.getByRole('button', { name: 'Undo' }))

        expect(onPress).toHaveBeenCalledTimes(1)
        expect(onClose).toHaveBeenCalledTimes(1)
        expect(onPress.mock.invocationCallOrder[0]).toBeLessThan(
          onClose.mock.invocationCallOrder[0],
        )
        await expectGone('Label')
      },
    )

    it('keeps a message with an action until it is closed once a screen reader starts', async () => {
      jest.replaceProperty(Platform, 'OS', 'ios')
      let changed: ((running: boolean) => void) | undefined
      jest
        .spyOn(AccessibilityInfo, 'addEventListener')
        .mockImplementation((name, handler) => {
          if (name === 'screenReaderChanged') {
            changed = handler
          }
          return { remove() {} }
        })
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)
      await announce(queue, 'Label', {
        action: { label: 'Undo', onPress() {} },
      })
      await advance(5000)

      await act(() => {
        changed?.(true)
      })
      await advance(60_000)

      expect(screen.getByText('Label')).toBeTruthy()
    })

    // The web cannot tell whether a screen reader is running, so it keeps
    // every action, as kanso-ui's does.
    it('keeps a message with an action until it is closed under React Native Web', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      const asked = jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled')
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)
      await announce(queue, 'Label', {
        action: { label: 'Undo', onPress() {} },
      })

      await advance(60_000)

      expect(screen.getByText('Label')).toBeTruthy()
      expect(asked).not.toHaveBeenCalled()
    })

    // A message that stays never stalls the queue: the next replaces it.
    it('lets a newer message replace one that stays until it is closed', async () => {
      jest
        .spyOn(AccessibilityInfo, 'isScreenReaderEnabled')
        .mockResolvedValue(true)
      const queue = new Snackbar.Queue()
      const onClose = jest.fn()
      await renderSnackbar(queue)
      await announce(queue, 'First item', {
        action: { label: 'Undo', onPress() {} },
        onClose,
      })
      await advance(30_000)

      await announce(queue, 'Second item')

      expect(onClose).toHaveBeenCalledTimes(1)
      expect(screen.queryByText('First item')).toBeNull()
      expect(screen.getByText('Second item')).toBeTruthy()
    })

    it('holds the timer while a pointer is over the strip', async () => {
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)
      await announce(queue, 'Label')
      await advance(3000)

      await fireEvent(strip(), 'pointerEnter')
      await advance(10_000)
      expect(screen.getByText('Label')).toBeTruthy()

      await fireEvent(strip(), 'pointerLeave')
      await advance(2999)
      expect(screen.getByText('Label')).toBeTruthy()

      await advance(1)
      await expectGone('Label')
    })

    it('holds the timer while one of its controls has focus', async () => {
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)
      await announce(queue, 'Label', { showCloseButton: true })
      const close = screen.getByRole('button', { name: 'Close' })
      await advance(3000)

      await fireEvent(close, 'focus', {})
      await advance(10_000)
      expect(screen.getByText('Label')).toBeTruthy()

      await fireEvent(close, 'blur', {})
      await advance(2999)
      expect(screen.getByText('Label')).toBeTruthy()

      await advance(1)
      await expectGone('Label')
    })

    it("takes Android's recommended timeout for the reader", async () => {
      jest.replaceProperty(Platform, 'OS', 'android')
      const recommended = jest
        .spyOn(AccessibilityInfo, 'getRecommendedTimeoutMillis')
        .mockResolvedValueOnce(20_000)
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)
      await announce(queue, 'Label')

      await advance(19_999)
      expect(screen.getByText('Label')).toBeTruthy()

      await advance(1)
      await expectGone('Label')
      expect(recommended.mock.calls).toEqual([[6000]])
    })

    it('asks Android nothing for a message shown until closed', async () => {
      jest.replaceProperty(Platform, 'OS', 'android')
      const recommended = jest.spyOn(
        AccessibilityInfo,
        'getRecommendedTimeoutMillis',
      )
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)

      await announce(queue, 'Label', { timeout: 0 })
      await advance(60_000)

      expect(recommended).not.toHaveBeenCalled()
      expect(screen.getByText('Label')).toBeTruthy()
    })
  })

  describe('the close button', () => {
    it('is drawn only when asked for', async () => {
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)

      await announce(queue, 'Label')

      expect(screen.queryByRole('button')).toBeNull()
    })

    it('is named Close by default', async () => {
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)

      await announce(queue, 'Label', { showCloseButton: true })

      expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy()
    })

    it('closes the message, named by closeLabel, running onClose', async () => {
      const queue = new Snackbar.Queue()
      const onClose = jest.fn()
      await renderSnackbar(queue, { closeLabel: 'Dismiss' })
      await announce(queue, 'Label', { onClose, showCloseButton: true })

      await fireEvent.press(screen.getByRole('button', { name: 'Dismiss' }))

      await expectGone('Label')
      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('sits after the action', async () => {
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)

      await announce(queue, 'Label', {
        action: { label: 'Undo', onPress() {} },
        showCloseButton: true,
      })

      expect(screen.getAllByRole('button')).toEqual([
        screen.getByRole('button', { name: 'Undo' }),
        screen.getByRole('button', { name: 'Close' }),
      ])
    })
  })

  describe('placement', () => {
    it('sits on the bottom edge, 8dp in, outside a SafeAreaProvider', async () => {
      await renderSnackbar(new Snackbar.Queue())

      expect(styleOf(region())).toMatchObject({
        bottom: 0,
        left: 0,
        paddingBottom: spacing.kansoSm,
        paddingLeft: spacing.kansoSm,
        paddingRight: spacing.kansoSm,
        paddingTop: spacing.kansoSm,
        position: 'absolute',
        right: 0,
      })
    })

    it('keeps its margin clear of the safe area', async () => {
      await renderSnackbar(new Snackbar.Queue(), {}, INSETS)

      expect(styleOf(region())).toMatchObject({
        paddingBottom: spacing.kansoSm + INSETS.bottom,
        paddingLeft: spacing.kansoSm + INSETS.left,
        paddingRight: spacing.kansoSm + INSETS.right,
        paddingTop: spacing.kansoSm,
      })
    })

    it('passes a touch through wherever no message is drawn', async () => {
      await renderSnackbar(new Snackbar.Queue())

      expect(styleOf(region()).pointerEvents).toBe('box-none')
    })

    it('spans the window less its margins below 600dp', async () => {
      resize(599)
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)

      await announce(queue)

      expect(styleOf(strip())).toMatchObject({ width: '100%' })
      expect(styleOf(strip()).maxWidth).toBeUndefined()
    })

    it("takes at most Kanso's 560dp, centred, from 600dp", async () => {
      resize(600)
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)

      await announce(queue)

      expect(styleOf(region()).alignItems).toBe('center')
      expect(styleOf(strip())).toMatchObject({ maxWidth: 560, width: '100%' })
    })
  })

  describe('drawing', () => {
    it("draws the message in on-ink on Kanso's ink strip", async () => {
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)

      await announce(queue, 'Label')

      expect(styleOf(strip())).toMatchObject({
        backgroundColor: colors.ink,
        borderRadius: theme.radii.kansoMd,
        boxShadow: theme.shadows.kanso2,
        columnGap: 12,
        minHeight: 48,
        paddingBottom: 6,
        paddingEnd: 6,
        paddingStart: 16,
        paddingTop: 6,
      })
      expect(colorOf(screen.getByText('Label'))).toBe(colors.onInk)
      expect(
        StyleSheet.flatten(screen.getByText('Label').props.style),
      ).toMatchObject({
        fontSize: theme.typography.tBodySmallSize,
      })
    })

    it.each(['dark', 'light'] as const)(
      'leads a failure in %s with a 20dp warning glyph in on-ink',
      async (scheme) => {
        const queue = new Snackbar.Queue()
        await render(
          <ThemeScope scheme={scheme}>
            <Snackbar queue={queue} testID="region" />
          </ThemeScope>,
        )

        await announce(queue, 'Label', {
          action: { label: 'Try again', onPress() {} },
          tone: 'failure',
        })
        const [glyph, message] = strip().children.map(child)
        const { colors: own } = scopeFor(scheme, {}).theme

        expect(pathsIn(glyph)).toEqual([errorPath])
        expect(glyph.props.color).toBe(own.onInk)
        expect(styleOf(glyph)).toMatchObject({
          alignSelf: 'flex-start',
          marginTop: 8,
        })
        expect([glyph.props.width, glyph.props.height]).toEqual([20, 20])
        expect(message.children.map(child)[0]?.props.children).toBe('Label')
      },
    )

    it('leads a message without a tone with its words', async () => {
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)

      await announce(queue, 'Label', {
        action: { label: 'Undo', onPress() {} },
      })

      expect(pathsIn(child(strip().children[0]))).toEqual([])
      expect(styleOf(child(strip().children[0])).flexBasis).toBe('50%')
    })

    it('keeps the glyph from a screen reader, which hears the words alone', async () => {
      jest.replaceProperty(Platform, 'OS', 'ios')
      const queue = new Snackbar.Queue()
      const spy = spyOnAnnouncements()
      await renderSnackbar(queue)

      await announce(queue, 'Label', { tone: 'failure' })

      const glyph = child(strip().children[0])

      expect(pathsIn(glyph)).toEqual([errorPath])
      expect(glyph.props.accessibilityElementsHidden).toBe(true)
      expect(glyph.props.importantForAccessibility).toBe('no-hide-descendants')
      expect(spy.mock.calls.map(([words]) => words)).toEqual(['Label'])
    })

    it("draws the action as the library's text Button in accent-on-ink, 36dp tall", async () => {
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)

      await announce(queue, 'Label', {
        action: { label: 'Undo', onPress() {} },
      })
      const undo = screen.getByRole('button', { name: 'Undo' })

      expect(colorOf(screen.getByText('Undo'))).toBe(colors.accentOnInk)
      expect(styleOf(undo)).toMatchObject({ minHeight: 36, paddingVertical: 0 })
      expect(screen.getByText('Undo').props.textBreakStrategy).toBe('simple')
    })

    it("draws Close as the library's IconButton in on-ink, 36dp square", async () => {
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)

      await announce(queue, 'Label', { showCloseButton: true })
      const close = screen.getByRole('button', { name: 'Close' })

      expect(styleOf(close)).toMatchObject({ height: 36, width: 36 })
      expect(pathsIn(close)).toHaveLength(1)
    })

    // A 36dp control in a strip that pads it 6dp above and below reaches 48dp
    // tall inside the strip, and never past it.
    it('gives each control a 48dp-tall target inside the strip', async () => {
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)

      await announce(queue, 'Label', {
        action: { label: 'Undo', onPress() {} },
        showCloseButton: true,
      })
      const undo = screen.getByRole('button', { name: 'Undo' })
      const close = screen.getByRole('button', { name: 'Close' })

      expect(undo.props.hitSlop).toMatchObject({ bottom: 6, top: 6 })
      expect(close.props.hitSlop).toEqual({
        bottom: 6,
        left: 6,
        right: 6,
        top: 6,
      })
    })

    // Kanso lays the action and Close 12dp apart. Close takes half of that
    // and the strip's 6dp at its end, so its 36dp control takes a press
    // across 48 by 48, and its reach toward the action stops at half the
    // gap, short of the action's own.
    it.each([
      ['left to right', false],
      ['right to left', true],
    ])(
      "gives Close a 48 by 48 target, short of the action's, %s",
      async (_, rtl) => {
        jest.replaceProperty(I18nManager, 'isRTL', rtl)
        const queue = new Snackbar.Queue()
        await renderSnackbar(queue)

        await announce(queue, 'Label', {
          action: { label: 'Undo', onPress() {} },
          showCloseButton: true,
        })
        const close = screen.getByRole('button', { name: 'Close' })
        const undo = screen.getByRole('button', { name: 'Undo' })
        const { bottom, left, right, top } = reachOf(close)
        const drawn = styleOf(close)
        const width = Number(drawn.width ?? drawn.minWidth)
        const height = Number(drawn.height ?? drawn.minHeight)
        const gap = Number(styleOf(child(strip().children[1])).gap)
        const action = reachOf(undo)

        expect(gap).toBe(12)
        expect(width + left + right).toBe(48)
        expect(height + top + bottom).toBe(48)
        // The two reaches into the gap between them, Close's and the
        // action's, add up to no more than the gap, so neither target
        // overlaps the other.
        expect(
          (rtl ? right : left) + (rtl ? action.left : action.right),
        ).toBeLessThanOrEqual(gap)
        expect(rtl ? right : left).toBeLessThanOrEqual(gap / 2)
      },
    )

    it('rings a focused control in accent-on-ink', async () => {
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)
      await announce(queue, 'Label', {
        action: { label: 'Undo', onPress() {} },
      })
      const undo = screen.getByRole('button', { name: 'Undo' })

      await fireEvent(undo, 'focus', {})

      expect(
        styleOf(screen.getByRole('button', { name: 'Undo' })).outlineColor,
      ).toBe(colors.accentOnInk)
    })

    // Under forced colours the ink fill is painted over: the strip keeps a
    // border the mode recolours, and the ring is the mode's own Highlight.
    it('keeps an edge and rings its controls in Highlight under forced colours on the web', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      forceColors()
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)
      await announce(queue, 'Label', {
        action: { label: 'Undo', onPress() {} },
      })

      expect(styleOf(strip())).toMatchObject({
        borderColor: colors.ink,
        borderWidth: 1,
      })

      await fireEvent(screen.getByRole('button', { name: 'Undo' }), 'focus', {})

      expect(
        styleOf(screen.getByRole('button', { name: 'Undo' })).outlineColor,
      ).toBe('Highlight')
    })

    it('keeps no edge without forced colours', async () => {
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)
      await announce(queue)

      expect(styleOf(strip()).borderWidth).toBeUndefined()
    })

    it('lets the controls drop beneath a message that needs the room', async () => {
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)

      await announce(queue, 'Label', { showCloseButton: true })
      const [message, controls] = strip().children.map(child)

      expect(styleOf(strip()).flexWrap).toBe('wrap')
      expect(styleOf(message)).toMatchObject({
        flexBasis: '50%',
        flexGrow: 1,
        minWidth: 0,
      })
      expect(styleOf(controls)).toMatchObject({
        flexShrink: 0,
        gap: 12,
        marginStart: 'auto',
      })
    })

    it("rises Kanso's 16dp and fades in over duration-medium2", async () => {
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)
      await announce(queue)
      await advance(0)

      const start = getAnimatedStyle(strip())
      await advance(motion.durationMedium2 / 2)
      const midway = getAnimatedStyle(strip())
      await advance(motion.durationMedium2)
      const settled = getAnimatedStyle(strip())

      expect(start.opacity).toBeLessThan(0.1)
      expect(translationOf(start)).toBeGreaterThan(15)
      expect(midway.opacity).toBeGreaterThan(0)
      expect(midway.opacity).toBeLessThan(1)
      expect(translationOf(midway)).toBeGreaterThan(0)
      expect(translationOf(midway)).toBeLessThan(16)
      expect(settled).toMatchObject({
        opacity: 1,
        transform: [{ translateY: 0 }],
      })
    })

    it('puts a message that was up before it mounted in place at once', async () => {
      const queue = new Snackbar.Queue()
      queue.add('First item')
      await renderSnackbar(queue)
      await advance(0)

      expect(getAnimatedStyle(strip())).toMatchObject({
        opacity: 1,
        transform: [{ translateY: 0 }],
      })

      await announce(queue, 'Second item')
      await advance(0)

      expect(getAnimatedStyle(strip()).opacity).toBeLessThan(0.1)
    })

    // Under reduced motion it only fades, with no movement.
    it('fades in without rising under reduced motion', async () => {
      mockReducedMotion = true
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)
      await announce(queue)
      await advance(0)

      expect(translationOf(getAnimatedStyle(strip()))).toBe(0)
      await advance(motion.durationMedium2 / 2)
      expect(translationOf(getAnimatedStyle(strip()))).toBe(0)
      await advance(motion.durationMedium2)
      expect(getAnimatedStyle(strip()).opacity).toBe(1)
    })
  })

  describe('the exit', () => {
    it('fades out over duration-short2 before it goes, letting touches through', async () => {
      const queue = new Snackbar.Queue()
      const onClose = jest.fn()
      await renderSnackbar(queue)
      const key = await announce(queue, 'Label', { onClose })
      await advance(motion.durationMedium2)

      await act(() => {
        queue.close(key)
      })
      await advance(0)

      expect(onClose).toHaveBeenCalledTimes(1)
      expect(
        screen.getByText('Label', { includeHiddenElements: true }),
      ).toBeTruthy()
      expect(styleOf(strip()).pointerEvents).toBe('none')

      await advance(motion.durationShort2 / 2)
      const midway = getAnimatedStyle(strip()).opacity

      expect(midway).toBeGreaterThan(0)
      expect(midway).toBeLessThan(1)

      await advance(motion.durationShort2 / 2)

      expect(region().children).toEqual([])
    })

    // `onClose` has run as the fade starts, so nothing may reach Undo after
    // it: neither a screen reader nor the keyboard.
    it('hides a message fading out from screen readers and disables its controls', async () => {
      const queue = new Snackbar.Queue()
      const onClose = jest.fn()
      const onPress = jest.fn()
      await renderSnackbar(queue)
      const key = await announce(queue, 'Label', {
        action: { label: 'Undo', onPress },
        onClose,
        showCloseButton: true,
      })
      await advance(motion.durationMedium2)

      expect(strip().props['aria-hidden']).toBeUndefined()

      await act(() => {
        queue.close(key)
      })
      await advance(0)

      expect(strip().props['aria-hidden']).toBe(true)
      expect(strip().props.importantForAccessibility).toBe(
        'no-hide-descendants',
      )
      expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
      const controls = screen.getAllByRole('button', {
        includeHiddenElements: true,
      })

      expect(controls).toHaveLength(2)
      // What pins the keyboard's and a reader's path: the presses below go
      // nowhere without it too, since a leaving strip takes no pointer
      // events, which Testing Library honours.
      expect(controls[0]).toBeDisabled()
      expect(controls[1]).toBeDisabled()
      await fireEvent.press(controls[0])
      await fireEvent.press(controls[1])
      expect(onPress).not.toHaveBeenCalled()
      expect(onClose).toHaveBeenCalledTimes(1)
      await expectGone('Label')
    })

    // A browser refuses `aria-hidden` over a control that still holds focus,
    // and Chrome warns of it, so the web takes `inert` instead, set on the
    // element the strip's ref holds. Jest has no DOM, so whatever reaches the
    // check stands in for an element.
    // The stand-in `HTMLElement` takes any node, so this pins the effect and
    // not that the ref is the DOM node; that is pinned in Chromium, in
    // src/components/feedback-layout.browser.test.tsx.
    it('makes a message fading out inert on the web, rather than aria-hidden', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      const nodes = new Set<{ inert?: boolean }>()
      Object.defineProperty(globalThis, 'HTMLElement', {
        configurable: true,
        value: {
          [Symbol.hasInstance](node: unknown) {
            if (typeof node === 'object' && node !== null) {
              nodes.add(node)
            }
            return true
          },
        },
      })
      try {
        const queue = new Snackbar.Queue()
        await renderSnackbar(queue)
        const key = await announce(queue, 'Label', {
          action: { label: 'Undo', onPress: () => undefined },
        })
        await advance(motion.durationMedium2)

        // The one node `inert` was set on, among those other checks read.
        const inert = [...nodes].filter((node) => 'inert' in node)
        expect(inert).toHaveLength(1)
        const [node] = inert
        expect(node.inert).toBe(false)

        await act(() => {
          queue.close(key)
        })
        await advance(0)

        expect(node.inert).toBe(true)
        expect(strip().props['aria-hidden']).toBeUndefined()
      } finally {
        Reflect.deleteProperty(globalThis, 'HTMLElement')
      }
    })

    it('lets a newer message take the place of one fading out at once', async () => {
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)
      const key = await announce(queue, 'First item')
      await act(() => {
        queue.close(key)
      })

      await announce(queue, 'Second item')

      expect(screen.queryByText('First item')).toBeNull()
      expect(screen.getByText('Second item')).toBeTruthy()
      expect(region().children).toHaveLength(1)
    })

    it('goes at once under reduced motion', async () => {
      mockReducedMotion = true
      const queue = new Snackbar.Queue()
      await renderSnackbar(queue)
      const key = await announce(queue, 'Label')

      await act(() => {
        queue.close(key)
      })

      expect(region().children).toEqual([])
    })
  })

  it('lands style, ref and testID on the region', async () => {
    const ref = createRef<ComponentRef<typeof View>>()
    await renderSnackbar(new Snackbar.Queue(), { ref, style: OFFSET })

    expect(styleOf(region())).toMatchObject(OFFSET)
    expect(ref.current).not.toBeNull()
  })
})
