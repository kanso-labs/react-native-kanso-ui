import type { ComponentRef, ReactNode, Ref } from 'react'
import type {
  GestureResponderEvent,
  HostInstance,
  StyleProp,
  TextStyle,
  ViewStyle,
} from 'react-native'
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
import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
  within,
} from '@testing-library/react-native'
import { createRef, useCallback, useEffect, useState } from 'react'
import {
  AccessibilityInfo,
  DeviceEventEmitter,
  Dimensions,
  I18nManager,
  Platform,
  StyleSheet,
  Text,
  TextInput,
} from 'react-native'
import { getAnimatedStyle } from 'react-native-reanimated'
import { SafeAreaInsetsContext } from 'react-native-safe-area-context'

import type { DialogContentProps } from '.'

import { Dialog } from '.'
import { CloseGlyph } from '../../glyphs'
import { Overlay } from '../../overlay'
import { holdFrames } from '../../testing/frames'
import { scopeFor } from '../../theme/scope'
import { Button } from '../button'
import { IconButton } from '../icon-button'
import { Text as KuiText } from '../text'

// What the next dialog the device draws is told about reduced motion.
let mockReducedMotion = false

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual<object>('react-native-reanimated'),
  useReducedMotion: () => mockReducedMotion,
}))

const { theme } = scopeFor('light', {})
const { colors, motion, radii, shadows, sizing, spacing, typography } = theme

const INITIAL = {
  screen: Dimensions.get('screen'),
  window: Dimensions.get('window'),
}

// A phone held upright, below the medium bound, and a tablet, above it.
const COMPACT = 412
const MEDIUM = 800

const INSETS: EdgeInsets = { bottom: 34, left: 12, right: 8, top: 47 }

const NO_INSETS: EdgeInsets = { bottom: 0, left: 0, right: 0, top: 0 }

// The window's frame, which the listener reports beside its insets.
const FRAME = { height: 800, width: 360, x: 0, y: 0 }

// How much of the screen the software keyboard covers once it is up, taller
// than the home indicator's inset.
const KEYBOARD = 300

const NO_GAP = { gap: 0 }

const OFFSET = { marginTop: 4 }

// How long the dialog takes to leave, the longer of the panel's exit and the
// scrim's fade.
const EXIT = Math.max(motion.durationShort2, motion.durationShort3)

async function advance(milliseconds: number) {
  await act(() => {
    jest.advanceTimersByTime(milliseconds)
  })
}

function held() {
  let node = screen.getByTestId('panel', { includeHiddenElements: true }).parent
  while (node !== null && node.props.importantForAccessibility === undefined) {
    node = node.parent
  }
  const said: unknown = node?.props.importantForAccessibility
  return said
}

// What the view holding a surface's content says to TalkBack about it: the
// nearest view above the panel that says anything.
// Whether TalkBack is running, as the platform answers a surface that asks.
function talkBack(running: boolean) {
  jest
    .spyOn(AccessibilityInfo, 'isScreenReaderEnabled')
    .mockResolvedValue(running)
}

// The view inside the Modal measuring the window's safe area.
function window() {
  let node = screen.getByTestId('panel', { includeHiddenElements: true }).parent
  while (node !== null && node.type !== 'RNCSafeAreaProvider') {
    node = node.parent
  }
  return child(node ?? undefined)
}

// The padding the body hands its scroll view's content.
// The room the body keeps for a focus ring at an end another part carries:
// Kanso's widest ring, 2dp wide at an offset of 2dp.
const RING_ROOM = 4

// The body's own style, its margins, around its scrolling content.
function bodyOuterStyle(): ViewStyle {
  const body: { props: { style?: StyleProp<ViewStyle> } } =
    screen.getByTestId('body')

  return StyleSheet.flatten([body.props.style]) ?? {}
}

function bodyStyle(): ViewStyle {
  const body: {
    props: { contentContainerStyle?: StyleProp<ViewStyle> }
  } = screen.getByTestId('body')

  return StyleSheet.flatten([body.props.contentContainerStyle]) ?? {}
}

function child(node: TestNode | undefined): TestInstance {
  if (node === undefined || typeof node === 'string') {
    throw new TypeError('expected a view')
  }
  return node
}

// The panel wherever it is drawn, a leaving one included, which is hidden
// from screen readers and so from the plain queries.
function drawn() {
  return screen.queryByTestId('panel', { includeHiddenElements: true })
}

// The headline laid out in these lines, as iOS and Android report them.
async function headlineLaidOut(lines: readonly string[]) {
  await fireEvent(screen.getByText('Headline'), 'textLayout', {
    nativeEvent: {
      lines: lines.map((text) => ({
        ascender: 0,
        capHeight: 0,
        descender: 0,
        height: 28,
        text,
        width: 0,
        x: 0,
        xHeight: 0,
        y: 0,
      })),
    },
  })
}

// A dialog whose open state the call site holds, opened from elsewhere on
// the screen.
function Held({
  onOpenChange,
}: {
  readonly onOpenChange: (isOpen: boolean) => void
}) {
  const [isOpen, setOpen] = useState(false)
  const open = useCallback(() => {
    setOpen(true)
  }, [])
  const change = useCallback(
    (next: boolean) => {
      onOpenChange(next)
      setOpen(next)
    },
    [onOpenChange],
  )

  return (
    <>
      <Text onPress={open}>Elsewhere</Text>
      <Dialog isOpen={isOpen} onOpenChange={change}>
        <Button>Open</Button>
        <Dialog.Content testID="panel">
          <Dialog.Footer>
            <Button slot="close">Cancel</Button>
          </Dialog.Footer>
        </Dialog.Content>
      </Dialog>
    </>
  )
}

// Whether the full-screen header holds the actions.
function inHeader() {
  return within(screen.getByTestId('header')).queryByTestId('footer') !== null
}

// The keyboard as iOS reports it starting to move: up, covering `KEYBOARD`
// of the screen, and then gone.
async function keyboardGone() {
  await act(() => {
    DeviceEventEmitter.emit('keyboardWillHide', {
      duration: 0,
      easing: 'keyboard',
      endCoordinates: {
        height: 0,
        screenX: 0,
        screenY: INITIAL.screen.height,
        width: COMPACT,
      },
    })
  })
}

async function keyboardUp() {
  await act(() => {
    DeviceEventEmitter.emit('keyboardWillChangeFrame', {
      duration: 0,
      easing: 'keyboard',
      endCoordinates: {
        height: KEYBOARD,
        screenX: 0,
        screenY: INITIAL.screen.height - KEYBOARD,
        width: COMPACT,
      },
    })
  })
}

// The same, for a case that reads it.
function leaving() {
  return screen.getByTestId('panel', { includeHiddenElements: true })
}

// The `Modal` the dialog is drawn in, which carries the back gesture and the
// moment the dialog shows.
// The Modal, around the view its overlay host keeps the window's content in.
// The `Modal` the surface is drawn in: the nearest one above the panel.
function modal() {
  let node = screen.getByTestId('panel', { includeHiddenElements: true }).parent
  while (node !== null && node.type !== 'Modal') {
    node = node.parent
  }
  return child(node ?? undefined)
}

// Where in a row of parts one of them is drawn: the index of the row's child
// that is or holds it.
function placeIn(row: TestInstance, part: TestInstance) {
  let node = part
  while (node.parent !== row) {
    node = child(node.parent ?? undefined)
  }
  return row.children.indexOf(node)
}

// Counts its mounts, so a case can tell a dialog kept on screen from one
// drawn again.
function Probe({ onMount }: { readonly onMount: () => void }) {
  useEffect(() => {
    onMount()
  }, [onMount])

  return null
}

// A dialog the call site holds open or closed, with a probe in its body.
function probed(isOpen: boolean, onMount: () => void) {
  return (
    <Dialog.Content isOpen={isOpen} testID="panel">
      <Dialog.Body>
        <Probe onMount={onMount} />
      </Dialog.Body>
    </Dialog.Content>
  )
}

// Renders a dialog with a trigger, a header, a body and two actions, the
// shape a call site draws.
async function renderDialog(
  props: Partial<DialogContentProps> = {},
  {
    defaultOpen = false,
    insets,
  }: { defaultOpen?: boolean; insets?: EdgeInsets } = {},
) {
  const dialog = (
    <Dialog defaultOpen={defaultOpen}>
      <Button variant="outlined">Open</Button>
      <Dialog.Content testID="panel" {...props}>
        <Dialog.Header testID="header">
          <Dialog.Title>Headline</Dialog.Title>
          <IconButton aria-label="Close" slot="close">
            <CloseGlyph />
          </IconButton>
        </Dialog.Header>
        <Dialog.Body testID="body">Supporting text</Dialog.Body>
        <Dialog.Footer testID="footer">
          <Button slot="close" variant="text">
            Cancel
          </Button>
          <Button slot="close" variant="text">
            Confirm
          </Button>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog>
  )

  return render(insets === undefined ? dialog : withInsets(insets, dialog))
}

// The window as the platform reports it when it changes, which is what the
// size class follows.
function resize(width: number) {
  Dimensions.set({ ...INITIAL, window: { ...INITIAL.window, width } })
}

// The scrim, the first thing the `Modal` draws.
function scrim() {
  return child(child(modal().children[0]).children[0])
}

// A user whose presses advance the fake clock.
function setUpUser() {
  return userEvent.setup({
    advanceTimers: (delay) => {
      jest.advanceTimersByTime(delay)
    },
  })
}

function styleOf(element: {
  props: { style?: StyleProp<ViewStyle> }
}): ViewStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

// A compact window at another text size, as the platform reports it.
// The words a text a ref was handed holds, through the context providers
// React Native's Text wraps them in.
function textOfNode(node: unknown): unknown {
  if (typeof node !== 'object' || node === null || !('props' in node)) {
    return node
  }
  const { props } = node
  return typeof props === 'object' && props !== null && 'children' in props
    ? textOfNode(props.children)
    : undefined
}

function textScaled(fontScale: number) {
  Dimensions.set({
    ...INITIAL,
    window: { ...INITIAL.window, fontScale, width: COMPACT },
  })
}

function textStyleOf(element: {
  props: { style?: StyleProp<TextStyle> }
}): TextStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

// A dialog the call site holds open or closed, with a headline.
function titled(isOpen: boolean, ref?: Ref<ComponentRef<typeof Text>>) {
  return (
    <Dialog.Content isOpen={isOpen} testID="panel">
      <Dialog.Header>
        <Dialog.Title ref={ref}>Headline</Dialog.Title>
      </Dialog.Header>
    </Dialog.Content>
  )
}

// A body with actions under it, or without.
function withFooter(footer: boolean) {
  return (
    <Dialog.Content defaultOpen>
      <Dialog.Body testID="body">Supporting text</Dialog.Body>
      {footer ? (
        <Dialog.Footer>
          <Button slot="close">Cancel</Button>
        </Dialog.Footer>
      ) : null}
    </Dialog.Content>
  )
}

function withInsets(insets: EdgeInsets, children: ReactNode) {
  return (
    <SafeAreaInsetsContext value={insets}>{children}</SafeAreaInsetsContext>
  )
}

beforeEach(() => {
  jest.useFakeTimers()
  resize(MEDIUM)
})

afterEach(() => {
  mockReducedMotion = false
  Dimensions.set(INITIAL)
  // The preset's AccessibilityInfo is a mock already, which a spy hands
  // back as it is, so its calls are cleared rather than restored.
  jest.clearAllMocks()
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe('Dialog', () => {
  describe('semantics', () => {
    it('is a modal dialog named by its title', async () => {
      await renderDialog({}, { defaultOpen: true })

      const panel = screen.getByTestId('panel')
      const title = screen.getByText('Headline')

      expect(panel.props.role).toBe('dialog')
      expect(panel.props['aria-modal']).toBe(true)
      expect(panel.props['aria-labelledby']).toBe(title.props.nativeID)
      expect(title.props.nativeID).toEqual(expect.any(String))
      expect(panel.props['aria-label']).toBe('Headline')
    })

    it('draws its title as a heading', async () => {
      await renderDialog({}, { defaultOpen: true })

      expect(screen.getByRole('heading', { name: 'Headline' })).toBe(
        screen.getByText('Headline'),
      )
    })

    it('is an alert dialog given role="alertdialog"', async () => {
      await renderDialog({ role: 'alertdialog' }, { defaultOpen: true })

      expect(screen.getByTestId('panel').props.role).toBe('alertdialog')
    })

    it('names nothing when it has no title', async () => {
      await render(
        <Dialog.Content defaultOpen testID="panel">
          <Dialog.Body>Supporting text</Dialog.Body>
        </Dialog.Content>,
      )

      expect(screen.getByTestId('panel').props['aria-labelledby']).toBe(
        undefined,
      )
    })

    it('keeps the scrim from screen readers and the keyboard', async () => {
      await renderDialog({}, { defaultOpen: true })

      expect(scrim().props).toMatchObject({
        accessible: false,
        'aria-hidden': true,
        focusable: false,
        tabIndex: -1,
      })
    })

    it("names the Modal on web, and leaves the panel React Native Web's", async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      await renderDialog({}, { defaultOpen: true })

      const panel = screen.getByTestId('panel')

      expect(modal().props['aria-labelledby']).toBe(
        screen.getByText('Headline').props.nativeID,
      )
      expect(panel.props.role).toBe(undefined)
      expect(panel.props['aria-modal']).toBe(undefined)
    })

    it('leaves the Modal unnamed on iOS and Android', async () => {
      await renderDialog({}, { defaultOpen: true })

      expect(modal().props['aria-labelledby']).toBe(undefined)
    })

    it('throws for a part drawn outside Dialog.Content', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => undefined)

      await expect(
        render(<Dialog.Title>Headline</Dialog.Title>),
      ).rejects.toThrow('Dialog.Title is drawn inside Dialog.Content.')
    })
  })

  describe('opening and closing', () => {
    it('is closed until its trigger is pressed', async () => {
      const user = setUpUser()
      await renderDialog()

      expect(drawn()).toBe(null)

      await user.press(screen.getByRole('button', { name: 'Open' }))

      expect(screen.getByTestId('panel')).toBeTruthy()
    })

    it('opens from a button anywhere in Dialog outside its content', async () => {
      const user = setUpUser()
      await render(
        <Dialog>
          <Text>Label</Text>
          <IconButton aria-label="Open">
            <CloseGlyph />
          </IconButton>
          <Dialog.Content testID="panel">
            <Dialog.Body>Supporting text</Dialog.Body>
          </Dialog.Content>
        </Dialog>,
      )

      await user.press(screen.getByRole('button', { name: 'Open' }))

      expect(screen.getByTestId('panel')).toBeTruthy()
    })

    it("calls the trigger's own onPress before it opens", async () => {
      const user = setUpUser()
      const seen: boolean[] = []
      const onPress = jest.fn(() => {
        seen.push(drawn() !== null)
      })
      await render(
        <Dialog>
          <Button onPress={onPress}>Open</Button>
          <Dialog.Content testID="panel">
            <Dialog.Body>Supporting text</Dialog.Body>
          </Dialog.Content>
        </Dialog>,
      )

      await user.press(screen.getByRole('button', { name: 'Open' }))

      expect(seen).toEqual([false])
      expect(screen.getByTestId('panel')).toBeTruthy()
    })

    it('closes from a button given slot="close"', async () => {
      const user = setUpUser()
      const onOpenChange = jest.fn()
      await render(
        <Dialog defaultOpen onOpenChange={onOpenChange}>
          <Button>Open</Button>
          <Dialog.Content testID="panel">
            <Dialog.Footer>
              <Button slot="close">Cancel</Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog>,
      )

      await user.press(screen.getByRole('button', { name: 'Cancel' }))

      expect(onOpenChange).toHaveBeenLastCalledWith(false)
    })

    it('closes from an icon button given slot="close"', async () => {
      const user = setUpUser()
      const onOpenChange = jest.fn()
      await render(
        <Dialog defaultOpen onOpenChange={onOpenChange}>
          <Button>Open</Button>
          <Dialog.Content testID="panel">
            <Dialog.Header>
              <Dialog.Title>Headline</Dialog.Title>
              <IconButton aria-label="Close" slot="close">
                <CloseGlyph />
              </IconButton>
            </Dialog.Header>
          </Dialog.Content>
        </Dialog>,
      )

      await user.press(screen.getByRole('button', { name: 'Close' }))

      expect(onOpenChange).toHaveBeenLastCalledWith(false)
    })

    it("calls a close button's own onPress before it closes", async () => {
      const user = setUpUser()
      const onPress = jest.fn()
      const onOpenChange = jest.fn()
      await render(
        <Dialog defaultOpen onOpenChange={onOpenChange}>
          <Button>Open</Button>
          <Dialog.Content>
            <Dialog.Footer>
              <Button onPress={onPress} slot="close">
                Confirm
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog>,
      )

      await user.press(screen.getByRole('button', { name: 'Confirm' }))

      expect(onPress).toHaveBeenCalledTimes(1)
      expect(onPress.mock.invocationCallOrder[0]).toBeLessThan(
        onOpenChange.mock.invocationCallOrder[0],
      )
    })

    it('leaves it open from a button inside its content with no slot', async () => {
      const user = setUpUser()
      const onPress = jest.fn()
      const onOpenChange = jest.fn()
      await render(
        <Dialog defaultOpen onOpenChange={onOpenChange}>
          <Button>Open</Button>
          <Dialog.Content testID="panel">
            <Dialog.Body>
              <Button onPress={onPress}>Label</Button>
            </Dialog.Body>
          </Dialog.Content>
        </Dialog>,
      )

      await user.press(screen.getByRole('button', { name: 'Label' }))

      expect(onPress).toHaveBeenCalledTimes(1)
      expect(onOpenChange).not.toHaveBeenCalled()
      expect(screen.getByTestId('panel')).toBeTruthy()
    })

    it('leaves the trigger alone from a button in an overlay it hosts', async () => {
      const user = setUpUser()
      const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      const onOpen = jest.fn<(event: GestureResponderEvent) => void>()
      await render(
        <Dialog>
          <Button onPress={onOpen}>Open</Button>
          <Dialog.Content testID="panel">
            <Dialog.Footer>
              <Button slot="close">Cancel</Button>
            </Dialog.Footer>
            <Overlay>
              <Button>Label</Button>
            </Overlay>
          </Dialog.Content>
        </Dialog>,
      )

      await user.press(screen.getByRole('button', { name: 'Open' }))
      await user.press(screen.getByRole('button', { name: 'Label' }))

      expect(screen.getByTestId('panel')).toBeTruthy()

      await user.press(screen.getByRole('button', { name: 'Cancel' }))
      await advance(EXIT)

      expect(send).toHaveBeenCalledTimes(1)
      expect(send.mock.calls[0]?.[0]).toBe(
        onOpen.mock.calls[0]?.[0].currentTarget,
      )
    })

    it('closes from a press on the scrim', async () => {
      await renderDialog({}, { defaultOpen: true })

      await fireEvent.press(scrim())
      await advance(EXIT)

      expect(drawn()).toBe(null)
    })

    it('stays open on a press on the scrim when isDismissable is false', async () => {
      await renderDialog({ isDismissable: false }, { defaultOpen: true })

      await fireEvent.press(scrim())
      await advance(EXIT)

      expect(screen.getByTestId('panel')).toBeTruthy()
    })

    it('closes from the back gesture', async () => {
      await renderDialog({}, { defaultOpen: true })

      await fireEvent(modal(), 'requestClose')
      await advance(EXIT)

      expect(drawn()).toBe(null)
    })

    it('closes from the escape gesture', async () => {
      await renderDialog({}, { defaultOpen: true })

      await fireEvent(screen.getByTestId('panel'), 'accessibilityEscape')
      await advance(EXIT)

      expect(drawn()).toBe(null)
    })

    it('stays open on either gesture given isKeyboardDismissDisabled', async () => {
      await renderDialog(
        { isKeyboardDismissDisabled: true },
        { defaultOpen: true },
      )

      await fireEvent(modal(), 'requestClose')
      await advance(EXIT)

      expect(screen.getByTestId('panel').props.onAccessibilityEscape).toBe(
        undefined,
      )
      // Android warns about a `Modal` with no handler, so it is handed one
      // that does nothing.
      expect(modal().props.onRequestClose).toEqual(expect.any(Function))
    })

    it('keeps isDismissable and isKeyboardDismissDisabled apart', async () => {
      await renderDialog({ isDismissable: false }, { defaultOpen: true })

      await fireEvent(modal(), 'requestClose')
      await advance(EXIT)

      expect(drawn()).toBe(null)
    })

    it('follows isOpen when the call site holds the state', async () => {
      const user = setUpUser()
      const onOpenChange = jest.fn()

      await render(<Held onOpenChange={onOpenChange} />)
      await fireEvent.press(screen.getByText('Elsewhere'))

      expect(screen.getByTestId('panel')).toBeTruthy()

      await user.press(screen.getByRole('button', { name: 'Cancel' }))
      await advance(EXIT)

      expect(onOpenChange).toHaveBeenCalledWith(false)
      expect(drawn()).toBe(null)
    })
  })

  describe('Dialog.Content on its own', () => {
    it('opens and closes on isOpen, reporting through onOpenChange', async () => {
      const onOpenChange = jest.fn()
      const content = (isOpen: boolean) => (
        <Dialog.Content
          isOpen={isOpen}
          onOpenChange={onOpenChange}
          testID="panel"
        >
          <Dialog.Footer>
            <Button slot="close">Cancel</Button>
          </Dialog.Footer>
        </Dialog.Content>
      )
      await render(content(false))

      expect(drawn()).toBe(null)

      await screen.rerender(content(true))
      await fireEvent.press(scrim())

      expect(onOpenChange).toHaveBeenLastCalledWith(false)
      expect(screen.getByTestId('panel')).toBeTruthy()

      await screen.rerender(content(false))
      await advance(EXIT)

      expect(drawn()).toBe(null)
    })

    it('keeps its own state given defaultOpen', async () => {
      const user = setUpUser()
      await render(
        <Dialog.Content defaultOpen testID="panel">
          <Dialog.Footer>
            <Button slot="close">Cancel</Button>
          </Dialog.Footer>
        </Dialog.Content>,
      )

      await user.press(screen.getByRole('button', { name: 'Cancel' }))
      await advance(EXIT)

      expect(drawn()).toBe(null)
    })
  })

  describe('the basic dialog', () => {
    it('is drawn on Kanso’s surface with its 28dp corner and shadow-3, 280 to 400dp wide', async () => {
      await renderDialog({}, { defaultOpen: true })

      expect(styleOf(screen.getByTestId('panel'))).toMatchObject({
        backgroundColor: colors.kansoSurface,
        borderRadius: radii.kanso3xl,
        boxShadow: shadows.kanso3,
        maxWidth: 400,
        minWidth: 280,
        overflow: 'hidden',
      })
    })

    it('is centred over the scrim, 16dp from its edges', async () => {
      await renderDialog({}, { defaultOpen: true })

      expect(
        styleOf(child(screen.getByTestId('panel').parent ?? undefined)),
      ).toMatchObject({
        alignItems: 'center',
        justifyContent: 'center',
        paddingBottom: spacing.kansoLg,
        paddingEnd: spacing.kansoLg,
        paddingStart: spacing.kansoLg,
        paddingTop: spacing.kansoLg,
      })
    })

    it('keeps its 16dp inside the safe area, clear of the system bars', async () => {
      await renderDialog({}, { defaultOpen: true, insets: INSETS })

      expect(
        styleOf(child(screen.getByTestId('panel').parent ?? undefined)),
      ).toMatchObject({
        paddingBottom: INSETS.bottom + spacing.kansoLg,
        paddingEnd: INSETS.right + spacing.kansoLg,
        paddingStart: INSETS.left + spacing.kansoLg,
        paddingTop: INSETS.top + spacing.kansoLg,
      })
    })

    it('keeps its 16dp above the keyboard rather than above the inset under it', async () => {
      jest.replaceProperty(Platform, 'OS', 'ios')
      await renderDialog({}, { defaultOpen: true, insets: INSETS })
      await keyboardUp()

      expect(
        styleOf(child(screen.getByTestId('panel').parent ?? undefined))
          .paddingBottom,
      ).toBe(KEYBOARD + spacing.kansoLg)

      await keyboardGone()
    })

    it('is centred in the room above the keyboard while one is up', async () => {
      jest.replaceProperty(Platform, 'OS', 'ios')
      await renderDialog({}, { defaultOpen: true })
      await keyboardUp()

      expect(
        styleOf(child(screen.getByTestId('panel').parent ?? undefined))
          .paddingBottom,
      ).toBe(spacing.kansoLg + KEYBOARD)

      await keyboardGone()

      expect(
        styleOf(child(screen.getByTestId('panel').parent ?? undefined))
          .paddingBottom,
      ).toBe(spacing.kansoLg)
    })

    // The role carries its own opacity, so the scrim draws it as it is.
    it('draws the scrim in the scrim role at full strength', async () => {
      await renderDialog({}, { defaultOpen: true })

      expect(styleOf(scrim()).backgroundColor).toBe(colors.scrim)
    })

    it('draws its title in ink, in the voice face at 26/32', async () => {
      await renderDialog({}, { defaultOpen: true })

      expect(textStyleOf(screen.getByText('Headline'))).toMatchObject({
        color: colors.ink,
        fontSize: 26,
        lineHeight: 32,
      })
    })

    // The headline reaches 4dp past its 32dp line either side, to a
    // standard control's 40, and the header takes the same off its padding,
    // so the line sits Kanso's 24dp under the top and 16dp over the body.
    it('pads the header 24dp above and 16dp below its line, and the actions 16dp above and 24dp below', async () => {
      await renderDialog({}, { defaultOpen: true })

      expect(styleOf(screen.getByTestId('header'))).toMatchObject({
        gap: spacing.kansoSm,
        paddingBottom: spacing.kansoLg - 4,
        paddingHorizontal: spacing.kanso2xl,
        paddingTop: spacing.kanso2xl - 4,
      })
      expect(textStyleOf(screen.getByText('Headline')).paddingVertical).toBe(4)
      expect(styleOf(screen.getByTestId('footer'))).toMatchObject({
        gap: spacing.kansoSm,
        justifyContent: 'flex-end',
        paddingBottom: spacing.kanso2xl,
        paddingHorizontal: spacing.kanso2xl,
        paddingTop: spacing.kansoLg,
      })
      expect(styleOf(screen.getByTestId('header')).borderBottomWidth).toBe(
        undefined,
      )
      expect(styleOf(screen.getByTestId('footer')).borderTopWidth).toBe(
        undefined,
      )
    })

    it('leaves the safe area to the scrim', async () => {
      await renderDialog({}, { defaultOpen: true, insets: INSETS })

      expect(styleOf(screen.getByTestId('panel')).paddingTop).toBe(undefined)
    })

    it('stays basic below 600dp as an alert dialog', async () => {
      resize(COMPACT)
      await renderDialog({ role: 'alertdialog' }, { defaultOpen: true })

      expect(styleOf(screen.getByTestId('panel'))).toMatchObject({
        borderRadius: radii.kanso3xl,
        maxWidth: 400,
      })
      expect(textStyleOf(screen.getByText('Headline')).fontSize).toBe(26)
    })
  })

  describe('the full-screen dialog', () => {
    beforeEach(() => {
      resize(COMPACT)
    })

    it('fills the window with square corners below 600dp', async () => {
      await renderDialog({}, { defaultOpen: true })

      const style = styleOf(screen.getByTestId('panel'))

      expect(style).toMatchObject({
        backgroundColor: colors.kansoSurface,
        flex: 1,
      })
      expect(style.borderRadius).toBe(undefined)
      expect(style.maxWidth).toBe(undefined)
      expect(style.minWidth).toBe(undefined)
      expect(
        styleOf(child(screen.getByTestId('panel').parent ?? undefined)),
      ).toMatchObject({ alignItems: 'stretch', padding: 0 })
    })

    it('draws its title in t-section', async () => {
      await renderDialog({}, { defaultOpen: true })

      expect(textStyleOf(screen.getByText('Headline')).fontSize).toBe(
        typography.tSectionSize,
      )
    })

    // The header is the page's 56dp bar over a divider, and the actions are
    // drawn in it rather than in a bar of their own.
    it('draws a 56dp header holding the actions', async () => {
      await renderDialog({}, { defaultOpen: true })

      const header = screen.getByTestId('header')
      const footer = styleOf(screen.getByTestId('footer'))

      expect(styleOf(header)).toMatchObject({
        borderBottomColor: colors.divider,
        borderBottomWidth: 1,
        minHeight: sizing.rowSm,
      })
      expect(sizing.rowSm).toBe(56)
      expect(within(header).getByTestId('footer')).toBeTruthy()
      expect(footer.borderTopWidth).toBe(undefined)
      expect(footer.minHeight).toBe(undefined)
    })

    it('keeps its content inside the safe area', async () => {
      await renderDialog({}, { defaultOpen: true, insets: INSETS })

      expect(styleOf(screen.getByTestId('panel'))).toMatchObject({
        paddingBottom: INSETS.bottom,
        paddingEnd: INSETS.right,
        paddingStart: INSETS.left,
        paddingTop: INSETS.top,
      })
    })

    it('keeps its content above the keyboard while one is up', async () => {
      jest.replaceProperty(Platform, 'OS', 'ios')
      await renderDialog({}, { defaultOpen: true, insets: INSETS })

      await keyboardUp()

      expect(styleOf(screen.getByTestId('panel')).paddingBottom).toBe(KEYBOARD)

      await keyboardGone()

      expect(styleOf(screen.getByTestId('panel')).paddingBottom).toBe(
        INSETS.bottom,
      )
    })

    // React Native swaps a left and a right style under a right-to-left
    // layout, and the insets are physical edges, so each lands on the start
    // or the end it is there.
    it('keeps each side inset on its own edge under right-to-left', async () => {
      jest.replaceProperty(I18nManager, 'isRTL', true)
      await renderDialog({}, { defaultOpen: true, insets: INSETS })

      expect(styleOf(screen.getByTestId('panel'))).toMatchObject({
        paddingEnd: INSETS.left,
        paddingStart: INSETS.right,
      })
    })

    // The provider around the place a dialog is declared may sit below the
    // status bar, and read a top inset of 0 there, while the window it is
    // drawn in fills the screen.
    it('keeps its content inside the safe area of the window it is drawn in', async () => {
      await renderDialog({}, { defaultOpen: true, insets: NO_INSETS })

      await fireEvent(window(), 'insetsChange', {
        nativeEvent: { frame: FRAME, insets: INSETS },
      })

      expect(styleOf(screen.getByTestId('panel'))).toMatchObject({
        paddingBottom: INSETS.bottom,
        paddingEnd: INSETS.right,
        paddingStart: INSETS.left,
        paddingTop: INSETS.top,
      })
    })

    it('reads the safe area in context under React Native Web', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      await renderDialog({}, { defaultOpen: true, insets: INSETS })

      let node = screen.getByTestId('panel').parent
      const between: string[] = []
      while (node !== null && node.type !== 'Modal') {
        between.push(node.type)
        node = node.parent
      }

      expect(between).not.toContain('RNCSafeAreaProvider')
      expect(styleOf(screen.getByTestId('panel')).paddingTop).toBe(INSETS.top)
    })

    it('turns into the basic dialog as the window widens', async () => {
      await renderDialog({}, { defaultOpen: true })

      await act(() => {
        resize(MEDIUM)
      })

      expect(styleOf(screen.getByTestId('panel')).borderRadius).toBe(
        radii.kanso3xl,
      )
    })
  })

  // The page's full-screen dialog has no action bar: its header leads with
  // the close button, follows it with the headline, and ends in the
  // confirming action as a text button. Every case here writes the close
  // button after the headline, as a call site writes it for the basic
  // dialog, where it trails.
  describe('the full-screen header', () => {
    beforeEach(() => {
      resize(COMPACT)
    })

    it('leads with the close button and ends in the actions', async () => {
      await renderDialog({}, { defaultOpen: true })

      const header = screen.getByTestId('header')

      expect([
        placeIn(header, screen.getByRole('button', { name: 'Close' })),
        placeIn(header, screen.getByText('Headline')),
        placeIn(header, screen.getByTestId('footer')),
      ]).toEqual([0, 1, 2])
    })

    // The headline is the part of the row that grows and gives way, so the
    // actions keep their width at the trailing end, inside the header's
    // 24dp, and 8dp apart.
    it('gives the headline the room between them', async () => {
      await renderDialog({}, { defaultOpen: true })

      const footer = styleOf(screen.getByTestId('footer'))

      expect(textStyleOf(screen.getByText('Headline'))).toMatchObject({
        flexGrow: 1,
        flexShrink: 1,
      })
      expect(footer).toMatchObject({
        flexDirection: 'row',
        flexShrink: 0,
        gap: spacing.kansoSm,
      })
      expect(footer.padding).toBe(undefined)
      expect(styleOf(screen.getByTestId('header')).paddingHorizontal).toBe(
        spacing.kanso2xl,
      )
    })

    // No bar below: the body is the container's last part.
    it('draws nothing below the body', async () => {
      await renderDialog({}, { defaultOpen: true })

      const panel = screen.getByTestId('panel')

      expect(placeIn(panel, screen.getByTestId('body'))).toBe(
        panel.children.length - 1,
      )
    })

    it('closes from an action drawn in it', async () => {
      const user = setUpUser()
      const onOpenChange = jest.fn()
      await render(
        <Dialog defaultOpen onOpenChange={onOpenChange}>
          <Button>Open</Button>
          <Dialog.Content>
            <Dialog.Header>
              <Dialog.Title>Headline</Dialog.Title>
            </Dialog.Header>
            <Dialog.Footer>
              <Button slot="close">Confirm</Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog>,
      )

      await user.press(screen.getByRole('button', { name: 'Confirm' }))

      expect(onOpenChange).toHaveBeenLastCalledWith(false)
    })

    // Above the breakpoint the dialog is the basic one, and an alert dialog
    // is the basic one at every width: the close button trails the headline
    // and the actions are below the body, where the call site wrote them.
    it.each([
      {
        dialog: 'a dialog above the breakpoint',
        role: 'dialog',
        width: MEDIUM,
      },
      {
        dialog: 'an alert dialog in a compact window',
        role: 'alertdialog',
        width: COMPACT,
      },
    ] as const)('leaves $dialog as written', async ({ role, width }) => {
      resize(width)
      await renderDialog({ role }, { defaultOpen: true })

      const header = screen.getByTestId('header')
      const panel = screen.getByTestId('panel')

      expect(within(header).queryByTestId('footer')).toBe(null)
      expect([
        placeIn(header, screen.getByText('Headline')),
        placeIn(header, screen.getByRole('button', { name: 'Close' })),
      ]).toEqual([0, 1])
      expect(placeIn(panel, screen.getByTestId('footer'))).toBe(
        placeIn(panel, screen.getByTestId('body')) + 1,
      )
    })

    // With no header to take them, the actions keep their 56dp bar over a
    // divider, below the body.
    it('keeps the action bar in a dialog with no header', async () => {
      await render(
        <Dialog.Content defaultOpen testID="panel">
          <Dialog.Body testID="body">Supporting text</Dialog.Body>
          <Dialog.Footer testID="footer">
            <Button slot="close">Cancel</Button>
          </Dialog.Footer>
        </Dialog.Content>,
      )

      const panel = screen.getByTestId('panel')

      expect(styleOf(screen.getByTestId('footer'))).toMatchObject({
        borderTopColor: colors.divider,
        borderTopWidth: 1,
        minHeight: sizing.rowSm,
      })
      expect(placeIn(panel, screen.getByTestId('footer'))).toBe(
        panel.children.length - 1,
      )
      // Room for a ring above the bar, taken back at rest, where nothing is
      // scrolled under the bar, as web's is.
      expect(bodyStyle().paddingBottom).toBe(RING_ROOM)
      expect(bodyOuterStyle().marginBottom).toBe(-RING_ROOM)
    })

    // At a large text size the actions would squeeze the headline to a few
    // letters a line, so where it would break inside a word beside them on
    // iOS and Android, they go to the bottom bar.
    describe('beside a headline it would break', () => {
      it('keeps Cancel and Confirm in the header at 100%', async () => {
        textScaled(1)
        await renderDialog({}, { defaultOpen: true })

        await headlineLaidOut(['Headline'])

        expect(inHeader()).toBe(true)
        expect(styleOf(screen.getByTestId('header')).opacity).toBe(undefined)
      })

      it('keeps a lone Confirm in the header at 100%', async () => {
        textScaled(1)
        await render(
          <Dialog.Content defaultOpen testID="panel">
            <Dialog.Header testID="header">
              <Dialog.Title>Headline</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body testID="body">Supporting text</Dialog.Body>
            <Dialog.Footer testID="footer">
              <Button slot="close" variant="text">
                Confirm
              </Button>
            </Dialog.Footer>
          </Dialog.Content>,
        )

        await headlineLaidOut(['Headline'])

        expect(inHeader()).toBe(true)
      })

      it('moves Cancel and Confirm to the bottom bar at 200%', async () => {
        textScaled(2)
        await renderDialog({}, { defaultOpen: true })

        await headlineLaidOut(['He', 'ad', 'lin', 'e'])

        const panel = screen.getByTestId('panel')

        expect(inHeader()).toBe(false)
        expect(placeIn(panel, screen.getByTestId('footer'))).toBe(
          panel.children.length - 1,
        )
        expect(styleOf(screen.getByTestId('footer'))).toMatchObject({
          borderTopColor: colors.divider,
          borderTopWidth: 1,
          minHeight: sizing.rowSm,
        })
        expect(bodyStyle().paddingBottom).toBe(RING_ROOM)
      })

      it('keeps them in the header where the headline breaks between words', async () => {
        textScaled(2)
        await renderDialog({}, { defaultOpen: true })

        await headlineLaidOut(['Head ', 'line'])

        expect(inHeader()).toBe(true)
      })

      // So a headline broken inside a word is never drawn.
      it('lays the header out unseen until the headline is measured', async () => {
        textScaled(2)
        await renderDialog({}, { defaultOpen: true })

        expect(styleOf(screen.getByTestId('header')).opacity).toBe(0)

        await headlineLaidOut(['He', 'ad', 'lin', 'e'])

        expect(styleOf(screen.getByTestId('header')).opacity).toBe(undefined)
      })

      // The headline grows into the room the actions leave, which says
      // nothing about whether it would fit beside them.
      it('keeps them in the bar as the headline grows into the room', async () => {
        textScaled(2)
        await renderDialog({}, { defaultOpen: true })
        await headlineLaidOut(['He', 'ad', 'lin', 'e'])

        await headlineLaidOut(['Headline'])

        expect(inHeader()).toBe(false)
      })

      it('measures again at another text size', async () => {
        textScaled(2)
        await renderDialog({}, { defaultOpen: true })
        await headlineLaidOut(['He', 'ad', 'lin', 'e'])

        await act(() => {
          textScaled(1)
        })

        expect(inHeader()).toBe(true)
        expect(styleOf(screen.getByTestId('header')).opacity).toBe(0)

        await headlineLaidOut(['Headline'])

        expect(inHeader()).toBe(true)
        expect(styleOf(screen.getByTestId('header')).opacity).toBe(undefined)
      })

      // React Native Web reports no lines, and the web has no system text
      // size to grow the actions.
      it('leaves the web header as it is', async () => {
        jest.replaceProperty(Platform, 'OS', 'web')
        textScaled(2)
        await renderDialog({}, { defaultOpen: true })

        await headlineLaidOut(['He', 'ad', 'lin', 'e'])

        expect(inHeader()).toBe(true)
        expect(styleOf(screen.getByTestId('header')).opacity).toBe(undefined)
      })
    })

    // Crossing the breakpoint moves the actions between the two places.
    it('moves the actions back below the body as the window widens', async () => {
      await renderDialog({}, { defaultOpen: true })

      expect(
        within(screen.getByTestId('header')).queryByTestId('footer'),
      ).not.toBe(null)

      await act(() => {
        resize(MEDIUM)
      })

      const panel = screen.getByTestId('panel')

      expect(within(screen.getByTestId('header')).queryByTestId('footer')).toBe(
        null,
      )
      expect(placeIn(panel, screen.getByTestId('footer'))).toBe(
        panel.children.length - 1,
      )
    })
  })

  describe('the body', () => {
    it('draws a string in t-body on ink-muted, on a 22dp line', async () => {
      await renderDialog({}, { defaultOpen: true })

      expect(textStyleOf(screen.getByText('Supporting text'))).toMatchObject({
        color: colors.inkMuted,
        fontSize: typography.tBodySize,
        lineHeight: 22,
      })
    })

    it('draws anything else as it is', async () => {
      await render(
        <Dialog.Content defaultOpen>
          <Dialog.Body testID="body">
            <Text testID="text">Supporting text</Text>
          </Dialog.Body>
        </Dialog.Content>,
      )

      expect(screen.getByTestId('text').props.style).toBe(undefined)
    })

    // A focused field first or last in the body keeps its whole ring: the
    // body scrolls, so it clips what reaches past its padding. It pulls the
    // room back into the header's and the actions' padding, so nothing moves.
    it('leaves the ends to the header and the actions, with room for a ring', async () => {
      await renderDialog({}, { defaultOpen: true })

      expect(bodyStyle()).toMatchObject({
        gap: spacing.kansoLg,
        paddingBottom: RING_ROOM,
        paddingHorizontal: spacing.kanso2xl,
        paddingTop: RING_ROOM,
      })
      expect(bodyOuterStyle()).toMatchObject({
        marginBottom: -RING_ROOM,
        marginTop: -RING_ROOM,
      })
    })

    it('pads both ends 24dp on its own', async () => {
      await render(
        <Dialog.Content defaultOpen>
          <Dialog.Body testID="body">Supporting text</Dialog.Body>
        </Dialog.Content>,
      )

      expect(bodyStyle()).toMatchObject({
        paddingBottom: spacing.kanso2xl,
        paddingTop: spacing.kanso2xl,
      })
    })

    // Full screen the actions are drawn in the header, so the body is the
    // part at the bottom end, and takes its 24dp.
    it('keeps 24dp under the header and at its end full screen', async () => {
      resize(COMPACT)
      await renderDialog({}, { defaultOpen: true })

      expect(bodyStyle()).toMatchObject({
        paddingBottom: spacing.kanso2xl,
        paddingTop: spacing.kanso2xl,
      })
    })

    it('takes the end back when a part leaves', async () => {
      await render(withFooter(true))
      await screen.rerender(withFooter(false))

      expect(bodyStyle().paddingBottom).toBe(spacing.kanso2xl)
    })

    it('takes focus while unmeasured, and once its content runs past its room', async () => {
      await renderDialog({}, { defaultOpen: true })

      const body = screen.getByTestId('body')

      expect(body.props.focusable).toBe(true)

      await fireEvent(body, 'layout', {
        nativeEvent: { layout: { height: 200, width: 320, x: 0, y: 0 } },
      })
      await fireEvent(body, 'contentSizeChange', 320, 200)

      expect(screen.getByTestId('body').props.focusable).toBe(false)

      await fireEvent(body, 'contentSizeChange', 320, 201)

      expect(screen.getByTestId('body').props.focusable).toBe(true)
    })

    it('hands its measurements on, and takes a focusable of its own', async () => {
      const onContentSizeChange = jest.fn()
      const onLayout = jest.fn()
      const layout = {
        nativeEvent: { layout: { height: 200, width: 320, x: 0, y: 0 } },
      }
      await render(
        <Dialog.Content defaultOpen>
          <Dialog.Body
            focusable={false}
            onContentSizeChange={onContentSizeChange}
            onLayout={onLayout}
            testID="body"
          >
            Supporting text
          </Dialog.Body>
        </Dialog.Content>,
      )

      await fireEvent(screen.getByTestId('body'), 'layout', layout)
      await fireEvent(screen.getByTestId('body'), 'contentSizeChange', 320, 900)

      expect(onLayout).toHaveBeenCalledWith(layout)
      expect(onContentSizeChange).toHaveBeenCalledWith(320, 900)
      expect(screen.getByTestId('body').props.focusable).toBe(false)
    })

    it("takes the call site's contentContainerStyle over its own", async () => {
      await render(
        <Dialog.Content defaultOpen>
          <Dialog.Body contentContainerStyle={NO_GAP} testID="body">
            Supporting text
          </Dialog.Body>
        </Dialog.Content>,
      )

      expect(bodyStyle().gap).toBe(0)
    })
  })

  describe('motion', () => {
    it('rises 16dp as it fades in over Kanso’s medium duration, and fades the scrim in', async () => {
      await renderDialog({}, { defaultOpen: true })

      expect(getAnimatedStyle(screen.getByTestId('panel'))).toMatchObject({
        opacity: 0,
        transform: [{ translateY: spacing.kansoLg }],
      })
      expect(getAnimatedStyle(scrim())).toMatchObject({ opacity: 0 })

      await advance(motion.durationMedium2 - 50)

      expect(
        getAnimatedStyle(screen.getByTestId('panel')).opacity,
      ).toBeLessThan(1)

      await advance(50)

      expect(getAnimatedStyle(screen.getByTestId('panel'))).toMatchObject({
        opacity: 1,
        transform: [{ translateY: 0 }],
      })
      expect(getAnimatedStyle(scrim())).toMatchObject({ opacity: 1 })
    })

    it('rises 16dp full screen too', async () => {
      resize(COMPACT)
      await renderDialog({}, { defaultOpen: true })

      expect(getAnimatedStyle(screen.getByTestId('panel'))).toMatchObject({
        opacity: 0,
        transform: [{ translateY: spacing.kansoLg }],
      })

      await advance(motion.durationMedium2)

      expect(getAnimatedStyle(screen.getByTestId('panel'))).toMatchObject({
        opacity: 1,
        transform: [{ translateY: 0 }],
      })
    })

    it('stays drawn until its exit has run', async () => {
      await renderDialog({}, { defaultOpen: true })
      await advance(motion.durationMedium2)

      await fireEvent.press(scrim())
      await advance(EXIT - 1)

      expect(drawn()).not.toBe(null)

      await advance(1)

      expect(drawn()).toBe(null)
    })

    it('stays drawn until its exit has been drawn, however late its frames run', async () => {
      await renderDialog({}, { defaultOpen: true })
      await advance(motion.durationMedium2)

      const frames = holdFrames()
      await fireEvent.press(scrim())
      await advance(EXIT * 2)
      const during = drawn()
      frames.release()

      expect(during).not.toBe(null)

      await advance(0)

      expect(drawn()).toBe(null)
    })

    it('runs an action once however often it is pressed as the dialog leaves', async () => {
      const onPress = jest.fn()
      await render(
        <Dialog.Content defaultOpen testID="panel">
          <Dialog.Footer>
            <Button onPress={onPress} slot="close">
              Confirm
            </Button>
          </Dialog.Footer>
        </Dialog.Content>,
      )
      await advance(motion.durationMedium2)
      const action = screen.getByRole('button', { name: 'Confirm' })

      await fireEvent.press(action)
      await fireEvent.press(action)

      expect(onPress).toHaveBeenCalledTimes(1)
      // Drawn still, and out of a screen reader's reach.
      expect(drawn()).not.toBe(null)
      expect(screen.queryByTestId('panel')).toBe(null)
    })

    it('takes presses again when it opens again before it has left', async () => {
      const onPress = jest.fn()
      const dialog = (isOpen: boolean) => (
        <Dialog.Content isOpen={isOpen} testID="panel">
          <Dialog.Footer>
            <Button onPress={onPress}>Confirm</Button>
          </Dialog.Footer>
        </Dialog.Content>
      )
      await render(dialog(true))
      await advance(motion.durationMedium2)
      await screen.rerender(dialog(false))
      await advance(EXIT / 2)
      await screen.rerender(dialog(true))

      await fireEvent.press(screen.getByRole('button', { name: 'Confirm' }))

      expect(onPress).toHaveBeenCalledTimes(1)
    })

    it('runs the panel out on the short duration', async () => {
      await renderDialog({}, { defaultOpen: true })
      await advance(motion.durationMedium2)

      await fireEvent.press(scrim())
      await advance(motion.durationShort3 - 1)

      expect(getAnimatedStyle(leaving()).opacity).toBeGreaterThan(0)
    })

    it('stays open, and mounted, when it is opened again while it leaves', async () => {
      const onMount = jest.fn()

      await render(probed(true, onMount))
      await advance(motion.durationMedium2)
      await screen.rerender(probed(false, onMount))
      await advance(EXIT / 2)
      await screen.rerender(probed(true, onMount))
      await advance(EXIT)

      expect(screen.getByTestId('panel')).toBeTruthy()

      await advance(motion.durationMedium2)

      expect(getAnimatedStyle(screen.getByTestId('panel'))).toMatchObject({
        opacity: 1,
      })
      expect(onMount).toHaveBeenCalledTimes(1)
    })

    describe('under reduced motion', () => {
      beforeEach(() => {
        mockReducedMotion = true
      })

      // Kanso's page: under reduced motion the dialog only fades.
      it('fades the panel in without moving it, with the scrim', async () => {
        await renderDialog({}, { defaultOpen: true })
        await advance(0)

        expect(getAnimatedStyle(screen.getByTestId('panel'))).toMatchObject({
          opacity: 0,
          transform: [{ translateY: 0 }],
        })
        expect(getAnimatedStyle(scrim()).opacity).toBe(0)

        await advance(motion.durationMedium2)

        expect(getAnimatedStyle(screen.getByTestId('panel'))).toMatchObject({
          opacity: 1,
          transform: [{ translateY: 0 }],
        })
      })

      it('fades the panel out without moving it, and leaves once it has', async () => {
        await renderDialog({}, { defaultOpen: true })
        await advance(motion.durationMedium2)

        await fireEvent.press(scrim())
        await advance(motion.durationShort3 / 2)

        expect(getAnimatedStyle(leaving())).toMatchObject({
          transform: [{ translateY: 0 }],
        })
        expect(getAnimatedStyle(leaving()).opacity).toBeGreaterThan(0)

        await advance(EXIT)

        expect(drawn()).toBe(null)
      })
    })
  })

  describe('focus', () => {
    it('sends the screen reader to the title once it shows', async () => {
      const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      const ref = createRef<ComponentRef<typeof Text>>()
      await render(
        <Dialog.Content defaultOpen testID="panel">
          <Dialog.Header>
            <Dialog.Title ref={ref}>Headline</Dialog.Title>
          </Dialog.Header>
        </Dialog.Content>,
      )

      expect(send).not.toHaveBeenCalled()

      await fireEvent(modal(), 'show')

      expect(ref.current).not.toBe(null)
      expect(send).toHaveBeenCalledWith(ref.current, 'focus')
    })

    // TalkBack drops a focus event within 200ms of a window appearing, then
    // places its own cursor, passing over the window's title, which is the
    // first text in it. With nothing to place it on, it waits for this.
    it('keeps its content from TalkBack until TalkBack has settled, then sends it to the title', async () => {
      jest.replaceProperty(Platform, 'OS', 'android')
      talkBack(true)
      const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      const ref = createRef<ComponentRef<typeof Text>>()
      await render(
        <Dialog.Content defaultOpen testID="panel">
          <Dialog.Header>
            <Dialog.Title ref={ref}>Headline</Dialog.Title>
          </Dialog.Header>
        </Dialog.Content>,
      )

      expect(held()).toBe('no-hide-descendants')

      await fireEvent(modal(), 'show')
      await advance(1499)

      expect(held()).toBe('no-hide-descendants')
      expect(send).not.toHaveBeenCalled()

      await advance(1)

      expect(held()).toBe('auto')
      expect(send).toHaveBeenCalledTimes(1)
      expect(send).toHaveBeenCalledWith(ref.current, 'focus')

      await advance(1000)

      expect(send).toHaveBeenCalledTimes(1)
    })

    // The headline in place when the hold began has gone, and React Native's
    // renderer would log that it isn't a native component.
    it('sends TalkBack to the headline drawn once it has settled, when it was replaced mid-hold', async () => {
      jest.replaceProperty(Platform, 'OS', 'android')
      talkBack(true)
      const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      const first = createRef<ComponentRef<typeof Text>>()
      const second = createRef<ComponentRef<typeof Text>>()
      const headline = (key: string, ref: typeof first) => (
        <Dialog.Content defaultOpen testID="panel">
          <Dialog.Header>
            <Dialog.Title key={key} ref={ref}>
              Headline
            </Dialog.Title>
          </Dialog.Header>
        </Dialog.Content>
      )
      await render(headline('first', first))
      const gone = first.current

      await fireEvent(modal(), 'show')
      await advance(500)
      await screen.rerender(headline('second', second))
      await advance(1000)

      expect(gone).not.toBe(null)
      expect(second.current).not.toBe(null)
      expect(send).toHaveBeenCalledTimes(1)
      // Compared by identity, since a failure would print the whole tree.
      expect(send.mock.calls[0][0] === second.current).toBe(true)
    })

    it('sends TalkBack to the body’s text once it has settled, when it has no title and only a destructive action', async () => {
      jest.replaceProperty(Platform, 'OS', 'android')
      talkBack(true)
      jest.spyOn(console, 'warn').mockImplementation(() => undefined)
      const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      await render(
        <Dialog.Content defaultOpen role="alertdialog" testID="panel">
          <Dialog.Body>It can’t be undone.</Dialog.Body>
          <Dialog.Footer>
            <Button variant="critical">Delete</Button>
          </Dialog.Footer>
        </Dialog.Content>,
      )

      await fireEvent(modal(), 'show')

      expect(send).not.toHaveBeenCalled()

      await advance(1500)

      expect(send).toHaveBeenCalledTimes(1)
      expect(String(textOfNode(send.mock.calls[0][0]))).toBe(
        'It can’t be undone.',
      )
    })

    it('sends TalkBack nowhere when it settles as the dialog leaves, and to the title if it opens again', async () => {
      jest.replaceProperty(Platform, 'OS', 'android')
      talkBack(true)
      const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      const ref = createRef<ComponentRef<typeof Text>>()
      await render(titled(true, ref))
      await fireEvent(modal(), 'show')
      await advance(1450)
      await screen.rerender(titled(false, ref))
      await advance(100)

      expect(drawn()).not.toBe(null)
      expect(held()).toBe('no-hide-descendants')
      expect(send).not.toHaveBeenCalled()

      await screen.rerender(titled(true, ref))

      expect(held()).toBe('auto')
      expect(send).toHaveBeenCalledTimes(1)
      expect(send).toHaveBeenCalledWith(ref.current, 'focus')
    })

    it('waits for TalkBack to settle when it opens again before that', async () => {
      jest.replaceProperty(Platform, 'OS', 'android')
      talkBack(true)
      const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      await render(titled(true))
      await fireEvent(modal(), 'show')
      await advance(500)
      await screen.rerender(titled(false))
      await advance(50)
      await screen.rerender(titled(true))

      expect(send).not.toHaveBeenCalled()

      await advance(950)

      expect(send).toHaveBeenCalledTimes(1)
    })

    it('sends it nowhere when the window shows after the dialog has closed', async () => {
      const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      await render(titled(true))
      await screen.rerender(titled(false))
      await fireEvent(modal(), 'show')

      expect(send).not.toHaveBeenCalled()
    })

    // Switch Access, Voice Access and a test reading the accessibility tree
    // have no cursor to wait for, and would find an empty dialog.
    it('hides nothing on Android while no screen reader is running, and sends focus to the title as it shows', async () => {
      jest.replaceProperty(Platform, 'OS', 'android')
      talkBack(false)
      const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      const ref = createRef<ComponentRef<typeof Text>>()
      await render(
        <Dialog.Content defaultOpen testID="panel">
          <Dialog.Header>
            <Dialog.Title ref={ref}>Headline</Dialog.Title>
          </Dialog.Header>
        </Dialog.Content>,
      )

      expect(held()).toBe('auto')

      await fireEvent(modal(), 'show')

      expect(held()).toBe('auto')
      expect(send).toHaveBeenCalledTimes(1)
      expect(send).toHaveBeenCalledWith(ref.current, 'focus')
    })

    it('shows its content at once when TalkBack turns off mid-hold', async () => {
      jest.replaceProperty(Platform, 'OS', 'android')
      talkBack(true)
      const listeners: ((running: boolean) => void)[] = []
      jest
        .spyOn(AccessibilityInfo, 'addEventListener')
        .mockImplementation((_event, listener) => {
          listeners.push(listener)

          return { remove: () => undefined }
        })
      const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      await renderDialog({}, { defaultOpen: true })

      await fireEvent(modal(), 'show')
      await advance(500)

      expect(held()).toBe('no-hide-descendants')
      expect(send).not.toHaveBeenCalled()

      await act(() => {
        for (const listener of listeners) {
          listener(false)
        }
      })

      expect(held()).toBe('auto')
      expect(send).toHaveBeenCalledTimes(1)
    })

    // The keyboard is up on the field, and its own focus event, which
    // TalkBack would have followed, came while the content was held.
    it('sends TalkBack to a field the dialog focused as it opened, not the title', async () => {
      jest.replaceProperty(Platform, 'OS', 'android')
      talkBack(true)
      const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      const field = createRef<ComponentRef<typeof TextInput>>()
      jest
        .spyOn(TextInput.State, 'currentlyFocusedInput')
        .mockImplementation(() => field.current ?? undefined)
      await render(
        <Dialog.Content defaultOpen testID="panel">
          <Dialog.Header>
            <Dialog.Title>Headline</Dialog.Title>
          </Dialog.Header>
          <Dialog.Body>
            <TextInput accessibilityLabel="Label" autoFocus ref={field} />
          </Dialog.Body>
        </Dialog.Content>,
      )

      await fireEvent(modal(), 'show')
      await advance(1500)

      expect(field.current).not.toBe(null)
      expect(send).toHaveBeenCalledTimes(1)
      // Compared by identity, since a failure would print the whole tree.
      expect(send.mock.calls[0][0] === field.current).toBe(true)
    })

    it('sends it to the title past a field focused before it opened', async () => {
      const user = setUpUser()
      const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      // A field on the screen behind, focused all along.
      const behind = createRef<ComponentRef<typeof TextInput>>()
      const ref = createRef<ComponentRef<typeof Text>>()
      jest
        .spyOn(TextInput.State, 'currentlyFocusedInput')
        .mockImplementation(() => behind.current ?? undefined)
      await render(
        <>
          <TextInput accessibilityLabel="Behind" ref={behind} />
          <Dialog>
            <Button>Open</Button>
            <Dialog.Content testID="panel">
              <Dialog.Header>
                <Dialog.Title ref={ref}>Headline</Dialog.Title>
              </Dialog.Header>
            </Dialog.Content>
          </Dialog>
        </>,
      )

      await user.press(screen.getByRole('button', { name: 'Open' }))
      await fireEvent(modal(), 'show')

      expect(send).toHaveBeenCalledTimes(1)
      // Compared by identity, since a failure would print the whole tree.
      expect(send.mock.calls[0][0] === ref.current).toBe(true)
    })

    it('hides nothing from VoiceOver, and sends it to the title as it shows', async () => {
      jest.replaceProperty(Platform, 'OS', 'ios')
      const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      await renderDialog({}, { defaultOpen: true })

      expect(held()).toBe('auto')

      await fireEvent(modal(), 'show')

      expect(send).toHaveBeenCalledTimes(1)
    })

    // A screen reader that lands on Cancel reads "Cancel" alone, and never
    // what it cancels.
    it('sends it to the body’s text, not a safe action, when it has no title', async () => {
      jest.spyOn(console, 'warn').mockImplementation(() => undefined)
      const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      await render(
        <Dialog.Content defaultOpen role="alertdialog" testID="panel">
          <Dialog.Body>It can’t be undone.</Dialog.Body>
          <Dialog.Footer>
            <Button variant="text">Cancel</Button>
            <Button variant="critical">Delete</Button>
          </Dialog.Footer>
        </Dialog.Content>,
      )

      await fireEvent(modal(), 'show')

      expect(send).toHaveBeenCalledTimes(1)
      expect(String(textOfNode(send.mock.calls[0][0]))).toBe(
        'It can’t be undone.',
      )
    })

    it('sends it to the first action that is not destructive when it has no title and no text', async () => {
      jest.spyOn(console, 'warn').mockImplementation(() => undefined)
      const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      const cancel = createRef<HostInstance>()
      await render(
        <Dialog.Content defaultOpen role="alertdialog" testID="panel">
          <Dialog.Footer>
            <Button variant="critical">Delete</Button>
            <Button ref={cancel} variant="text">
              Cancel
            </Button>
          </Dialog.Footer>
        </Dialog.Content>,
      )

      await fireEvent(modal(), 'show')

      expect(cancel.current).not.toBe(null)
      expect(send).toHaveBeenCalledTimes(1)
      expect(send).toHaveBeenCalledWith(cancel.current, 'focus')
    })

    // A panel is no element a screen reader lands on, so VoiceOver would
    // move on from it to the first one inside, which may be Delete.
    it('sends it to the body’s text when it has no title and only a destructive action', async () => {
      jest.spyOn(console, 'warn').mockImplementation(() => undefined)
      const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      await render(
        <Dialog.Content defaultOpen role="alertdialog" testID="panel">
          <Dialog.Body>It can’t be undone.</Dialog.Body>
          <Dialog.Footer>
            <Button variant="critical">Delete</Button>
          </Dialog.Footer>
        </Dialog.Content>,
      )

      await fireEvent(modal(), 'show')

      expect(send).toHaveBeenCalledTimes(1)
      expect(String(textOfNode(send.mock.calls[0][0]))).toBe(
        'It can’t be undone.',
      )
    })

    it('sends it to the first text in a body it draws itself', async () => {
      jest.spyOn(console, 'warn').mockImplementation(() => undefined)
      const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      const first = createRef<ComponentRef<typeof Text>>()
      await render(
        <Dialog.Content defaultOpen role="alertdialog" testID="panel">
          <Dialog.Body>
            <KuiText ref={first}>Supporting line</KuiText>
            <KuiText>It can’t be undone.</KuiText>
          </Dialog.Body>
          <Dialog.Footer>
            <Button variant="critical">Delete</Button>
          </Dialog.Footer>
        </Dialog.Content>,
      )

      await fireEvent(modal(), 'show')

      expect(first.current).not.toBe(null)
      expect(send).toHaveBeenCalledTimes(1)
      // Compared by identity, since a failure would print the whole tree.
      expect(send.mock.calls[0][0] === first.current).toBe(true)
    })

    // Layout effects run child first, so the inner run would register before
    // the sentence around it, and it has no element of its own on a device.
    it('sends it to the outer text, not a run nested in it', async () => {
      jest.spyOn(console, 'warn').mockImplementation(() => undefined)
      const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      const outer = createRef<ComponentRef<typeof Text>>()
      await render(
        <Dialog.Content defaultOpen role="alertdialog" testID="panel">
          <Dialog.Body>
            <KuiText ref={outer}>
              It can’t be <KuiText variant="labelLarge">undone</KuiText>.
            </KuiText>
          </Dialog.Body>
          <Dialog.Footer>
            <Button variant="critical">Delete</Button>
          </Dialog.Footer>
        </Dialog.Content>,
      )

      await fireEvent(modal(), 'show')

      expect(outer.current).not.toBe(null)
      expect(send).toHaveBeenCalledTimes(1)
      // Compared by identity, since a failure would print the whole tree.
      expect(send.mock.calls[0][0] === outer.current).toBe(true)
    })

    // A dialog written inside a sentence is still a window of its own, so the
    // sentence around its declaration makes none of its text a nested run.
    it('sends it to the body’s text when the dialog is declared inside a text', async () => {
      jest.spyOn(console, 'warn').mockImplementation(() => undefined)
      const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      const first = createRef<ComponentRef<typeof Text>>()
      await render(
        <KuiText>
          Read the{' '}
          <Dialog.Content defaultOpen role="alertdialog" testID="panel">
            <Dialog.Body>
              <KuiText ref={first}>It can’t be undone.</KuiText>
            </Dialog.Body>
            <Dialog.Footer>
              <Button variant="critical">Delete</Button>
            </Dialog.Footer>
          </Dialog.Content>
          .
        </KuiText>,
      )

      await fireEvent(modal(), 'show')

      expect(first.current).not.toBe(null)
      expect(send).toHaveBeenCalledTimes(1)
      // Compared by identity, since a failure would print the whole tree.
      expect(send.mock.calls[0][0] === first.current).toBe(true)
    })

    it('sends it to its panel when it has no title, no text and only a destructive action', async () => {
      jest.spyOn(console, 'warn').mockImplementation(() => undefined)
      const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      const panel = createRef<HostInstance>()
      await render(
        <Dialog.Content
          defaultOpen
          ref={panel}
          role="alertdialog"
          testID="panel"
        >
          <Dialog.Footer>
            <Button variant="critical">Delete</Button>
          </Dialog.Footer>
        </Dialog.Content>,
      )

      await fireEvent(modal(), 'show')

      expect(panel.current).not.toBe(null)
      expect(send).toHaveBeenCalledWith(panel.current, 'focus')
    })

    it('warns in development when it opens with no title', async () => {
      const warn = jest
        .spyOn(console, 'warn')
        .mockImplementation(() => undefined)
      await render(
        <Dialog.Content defaultOpen>
          <Dialog.Body>Supporting line</Dialog.Body>
        </Dialog.Content>,
      )

      expect(warn).toHaveBeenCalledTimes(1)
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('Dialog.Content opened with no title'),
      )
    })

    it('warns of nothing when it has a title', async () => {
      const warn = jest.spyOn(console, 'warn')
      await renderDialog({}, { defaultOpen: true })

      expect(warn).not.toHaveBeenCalled()
    })

    it('sends it back to the button that opened it once it has gone', async () => {
      const user = setUpUser()
      const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      await renderDialog()

      await user.press(screen.getByRole('button', { name: 'Open' }))
      await user.press(screen.getByRole('button', { name: 'Cancel' }))

      expect(send).not.toHaveBeenCalledWith(expect.anything(), 'focus')

      await advance(EXIT)

      expect(send).toHaveBeenCalledTimes(1)
      expect(send).toHaveBeenCalledWith(expect.anything(), 'focus')
    })

    it('sends it nowhere when nothing opened it', async () => {
      const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      await renderDialog({}, { defaultOpen: true })

      await fireEvent.press(scrim())
      await advance(EXIT)

      expect(send).not.toHaveBeenCalled()
    })

    it('sends it nowhere when the press named its button by view tag alone', async () => {
      const user = setUpUser()
      const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      await renderDialog()

      await fireEvent.press(screen.getByRole('button', { name: 'Open' }), {
        currentTarget: 7,
        nativeEvent: {},
      })

      expect(modal().props.visible).toBe(true)

      await user.press(screen.getByRole('button', { name: 'Cancel' }))
      await advance(EXIT)

      expect(send).not.toHaveBeenCalled()
    })

    it("leaves focus to React Native Web's Modal on web", async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      const user = setUpUser()
      const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      await renderDialog()

      await user.press(screen.getByRole('button', { name: 'Open' }))
      await fireEvent(modal(), 'show')
      await user.press(screen.getByRole('button', { name: 'Cancel' }))
      await advance(EXIT)

      expect(send).not.toHaveBeenCalled()
    })
  })

  describe('the Modal', () => {
    it('is transparent, draws no animation of its own, and turns with the device', async () => {
      await renderDialog({}, { defaultOpen: true })

      expect(modal().props).toMatchObject({
        animationType: 'none',
        navigationBarTranslucent: true,
        statusBarTranslucent: true,
        supportedOrientations: [
          'portrait',
          'portrait-upside-down',
          'landscape',
          'landscape-left',
          'landscape-right',
        ],
        transparent: true,
        visible: true,
      })
    })
  })

  it('puts the style, ref and testID on the container', async () => {
    const ref = createRef<ComponentRef<typeof Text>>()
    await render(
      <Dialog.Content defaultOpen ref={ref} style={OFFSET} testID="panel">
        <Dialog.Body>Supporting text</Dialog.Body>
      </Dialog.Content>,
    )

    const panel = screen.getByTestId('panel')

    expect(styleOf(panel)).toMatchObject(OFFSET)
    expect(ref.current).not.toBe(null)
  })
})
