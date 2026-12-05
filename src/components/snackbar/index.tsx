import type { ComponentRef, Ref } from 'react'
import type {
  HostInstance,
  Insets,
  StyleProp,
  TextStyle,
  ViewProps,
  ViewStyle,
} from 'react-native'
import type { AnimatedStyle } from 'react-native-reanimated'

import {
  use,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import {
  AccessibilityInfo,
  I18nManager,
  Text as NativeText,
  Platform,
  StyleSheet,
  View,
} from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { SafeAreaInsetsContext } from 'react-native-safe-area-context'

import type { ButtonStyles } from '../../button/slots'
import type { IconStep } from '../../glyphs/icon-style'
import type { ResolvedTheme } from '../../theme/scope'

import { ButtonStylesContext } from '../../button/slots'
import { useForcedColors } from '../../field/contrast'
import { CloseGlyph, ErrorGlyph } from '../../glyphs'
import { useWindowSizeClass } from '../../hooks/useWindowSizeClass'
import { useMessages } from '../../i18n/provider'
import { Overlay } from '../../overlay'
import { TARGET_SIZE } from '../../press'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { useTypeRole } from '../../typography/roles'
import { Button } from '../button'
import { IconButton } from '../icon-button'

// Kanso's snackbar, as kanso-ui's Snackbar draws it: a brief message near the
// bottom of the screen that confirms what the person just did and, at most,
// offers one way to undo it. The strip is `ink`, with Kanso's 12dp corner and
// `shadow-2`, at least 48dp tall and at most 560dp wide from the 600dp
// breakpoint up, the width of the window less its 8dp margins below it. Its
// message is `t-body-small` in `on-ink`. Kanso pads the strip 6dp top, bottom
// and at the end and 16dp at the start, with 12dp between its parts. The
// margin is counted from the safe area, so a message clears the home
// indicator and the gesture bar.
//
// Its action is the library's Button and its close button the library's
// IconButton, drawn in the strip's colours through `ButtonStylesContext`, as
// kanso-ui draws them: the action a `text` button in `accent-on-ink` and
// Close an icon button in `on-ink`, both 36dp tall, with their focus ring in
// `accent-on-ink`, since the theme's `focus-ring` falls to about 2:1 on ink.
// Their state layers are the library's, over the colour each is drawn in.
// Each keeps a 48dp target, as Kanso asks on phones, inside the strip's own
// height: the 6dp the strip pads above and below a 36dp control is the
// target's reach, laid out rather than reaching past the strip.
//
// One at a time, as on web. A message added while another is up closes that
// one, whose `onClose` runs, and takes its place. Nothing waits behind it, so
// an Undo never comes back long after the thing it undid, and a message that
// stays until it is closed never holds up the next one.
//
// The queue is web's API: `add` a message with its options from anywhere, and
// mount one `Snackbar` with the queue near the root. It draws in the overlay
// host of the outermost `ThemeScope`, so it floats above every screen in the
// theme around it.
//
// **A message is read out politely as it arrives**, as Kanso asks, and focus
// never moves to the strip. Each platform has its own way:
//
// - On iOS, which has no live regions, it is announced through
//   `AccessibilityInfo`, after whatever VoiceOver is already saying.
// - On Android the region the strip appears in is a polite live region,
//   mounted with `Snackbar` and so on the screen before any message arrives,
//   and TalkBack reads a message as it appears in it. The region is kept a
//   native view of its own with `collapsable={false}`: it has layout props
//   alone, so Fabric would otherwise flatten it into its parent, and the live
//   region with it. Nothing announces a message there as well: a pass with
//   TalkBack on a device heard the region read each message, and an
//   announcement beside it read a message with an action twice, the words
//   alone and then the words with the button, since the two differ and
//   TalkBack drops only a repeat of what it has just said.
// - Under React Native Web the region is a polite live region too, as web's
//   is, and the browser's screen reader reads it as it changes.
//
// **A message is a string, where web takes a node.** The announcement is the
// message's words, and a node has none to hand VoiceOver.
//
// **A failure leads with a glyph**, an exclamation mark in a filled circle in
// `on-ink`, so a failure differs from a confirmation by its shape rather than
// by a colour, which the ink strip has no room to vary. It sits beside the
// message's first line, and is decorative, since the message's words say
// what failed.
//
// **A message leaves with a fade**, Kanso's exit: the strip fades out over
// `duration-short2` on the emphasized-accelerate curve, kanso-ui's
// `--k-ease-exit`, letting a touch through to what is under it meanwhile.
// Its `onClose` runs as the fade starts, so for the fade the strip is hidden
// from screen readers and its controls are disabled: neither a reader nor the
// keyboard can reach Undo after `onClose` has run. On the web the strip is
// `inert` rather than `aria-hidden`, which a browser refuses over a control
// that still holds focus, so focus leaves Undo as the fade starts. The
// controls keep the strip's colours, and their state layer and ring drop as
// the fade starts. A message added during the fade takes the strip's place
// at once, and under reduced motion a message goes at once.
//
// **Under forced colours on the web** the ink fill is painted over, so the
// strip keeps a 1dp border in its place, which the mode recolours, as Dialog's
// panel does, and its controls' ring is the mode's `Highlight`, as web's is.

// How long a message is shown, from Kanso's page: at least six seconds, and
// at least ten with an action.
//
// A message alone leaves after six seconds, which Android lengthens from the
// reader's own "Time to take action" setting, as its own snackbar does. A
// call site's own `timeout` is held to six seconds, and a development build
// says so once.
//
// A message with an action stays until it is closed while VoiceOver or
// TalkBack is running, which is Kanso's rule: a screen reader user hears the
// message first and has to reach the action before it is any use, and no
// timer knows how long that takes. Otherwise it leaves after ten seconds,
// and a call site's `timeout` is held to ten. This is where the library
// differs from kanso-ui: the web cannot tell whether a screen reader is
// running, so web's action snackbar always stays until it is closed, and
// React Native Web's does the same here.
//
// `0`, or anything below it, is no timer at all: the message stays until
// something closes it.
const MESSAGE_MS = 6000
const ACTION_MS = 10_000
const UNTIL_CLOSED = 0

// Kanso's 560dp at most from the 600dp breakpoint up. A literal, as on web:
// it bounds the strip rather than measures anything a theme would resize.
const MAX_WIDE = 560

// Kanso's 6dp of padding on the strip's top, bottom and end, which with a
// 36dp control makes a strip 48dp tall, and the 36dp the controls are drawn
// at. Literals, as on web, since neither is a spacing or sizing step.
const STRIP_PADDING = 6
const CONTROL_HEIGHT = 36

// The failure glyph and the close glyph, 20dp, the icon scale's medium step,
// which fills the message's 20dp line.
const GLYPH_SIZE = 'iconMd' satisfies IconStep

// Outside a SafeAreaProvider the insets are unknown, and the window's own edge
// is the best bound there is.
const NO_INSETS = { bottom: 0, left: 0, right: 0, top: 0 }

const stylesOf = themedStyles(({ colors, radii, shadows, spacing }) =>
  StyleSheet.create({
    // The action and the close button, kept together after the message.
    // They share its row while that leaves the message half the strip, and
    // drop onto a line of their own beneath it, at the trailing edge, once
    // they take more. The auto margin puts them at the trailing edge: on the
    // message's row the message takes all the room first, and on a row of
    // their own it is all the room there is.
    controls: {
      alignItems: 'center',
      flexDirection: 'row',
      flexShrink: 0,
      gap: spacing.kansoXs,
      marginStart: 'auto',
    },
    // The strip's edge under forced colours on the web; see the header.
    forcedEdge: {
      borderColor: colors.ink,
      borderWidth: 1,
    },
    // The failure glyph, in `on-ink`, beside the message's first line: 8dp
    // under the strip's 6dp puts it 14dp down, centred on a 48dp strip.
    glyph: {
      alignSelf: 'flex-start',
      marginTop: spacing.kansoSm,
    },
    // The message: `t-body-small` in `on-ink`, 8dp above and below, which
    // with the strip's 6dp makes a single line 48dp tall. Its basis is half
    // the strip, which is what decides when the controls drop beneath it. A
    // word longer than the line holds breaks inside itself rather than
    // running under the controls, which the least width of 0 allows on the
    // web, where a flex item otherwise keeps the width of its longest word.
    message: {
      flexBasis: '50%',
      flexGrow: 1,
      minWidth: 0,
      paddingVertical: spacing.kansoSm,
    },
    messageText: {
      color: colors.onInk,
    },
    // A strip along the bottom of the overlay layer, with Kanso's 8dp above
    // it. It passes a touch through wherever no strip is drawn, so the
    // screen under it stays usable.
    region: {
      alignItems: 'center',
      bottom: 0,
      left: 0,
      paddingTop: spacing.kansoSm,
      pointerEvents: 'box-none',
      position: 'absolute',
      right: 0,
    },
    // The strip; see the header. It wraps, so controls too long to leave the
    // message half the strip drop onto a line of their own beneath it.
    strip: {
      alignItems: 'center',
      backgroundColor: colors.ink,
      borderRadius: radii.kansoMd,
      boxShadow: shadows.kanso2,
      columnGap: spacing.kansoMd,
      flexDirection: 'row',
      flexWrap: 'wrap',
      minHeight: TARGET_SIZE,
      paddingBottom: STRIP_PADDING,
      paddingEnd: STRIP_PADDING,
      paddingStart: spacing.kansoLg,
      paddingTop: STRIP_PADDING,
      width: '100%',
    },
  }),
)

const styles = StyleSheet.create({
  // A strip fading out takes no touch; see the header.
  leaving: {
    pointerEvents: 'none',
  },
  wide: {
    maxWidth: MAX_WIDE,
  },
})

// A message on screen, with what it was added with.
type ShownMessage = {
  readonly action: SnackbarAction | undefined
  readonly key: string
  readonly message: string
  readonly onClose: (() => void) | undefined
  readonly showCloseButton: boolean
  /**
   * The call site's `timeout`, held to Kanso's least, `0` for until closed,
   * or `undefined` for the default, which waits on whether a screen reader
   * is running.
   */
  readonly timeout: number | undefined
  readonly tone: SnackbarTone | undefined
}

type SnackbarAction = {
  /** What the action says. The page gives it a single word where it can. */
  readonly label: string
  /** Run when the action is pressed, just before the snackbar closes. */
  readonly onPress: () => void
}

type SnackbarOptions = {
  /**
   * A single action shown after the message. Pressing it runs `onPress` and
   * closes the snackbar, which is what the page draws.
   */
  readonly action?: SnackbarAction
  /**
   * Run when the snackbar closes, however it was closed: by its timer, its
   * action or close button, `close`, `clear`, or a newer message added in its
   * place.
   */
  readonly onClose?: () => void
  /**
   * Whether a close button is shown at the end. The page draws one for a
   * message a reader may want out of the way before it expires.
   * @default false
   */
  readonly showCloseButton?: boolean
  /**
   * How long the snackbar is shown, in milliseconds. Defaults to six seconds
   * for a message alone, which Android lengthens from the reader's own
   * accessibility setting. A message with an action stays until the action
   * is taken or something closes it while VoiceOver or TalkBack is running,
   * and otherwise defaults to ten seconds; under React Native Web, which
   * cannot tell whether a screen reader is running, it always stays, as
   * kanso-ui's does. The timer is paused while a pointer is over the
   * snackbar or one of its controls has focus, so a message never expires
   * while it is being read.
   *
   * Kanso's least is six seconds for a message alone and ten for one with an
   * action. A shorter timer is lengthened to that, and a development build
   * says so once. `0`, or anything below it, is no timer: the snackbar stays
   * until something closes it. Give one of those an action or
   * `showCloseButton`, or there is no way to be rid of it.
   */
  readonly timeout?: number
  /**
   * `failure` leads the message with a glyph, an exclamation mark in a
   * filled circle in `on-ink`, so a failure does not look like a
   * confirmation. Left out, the message is drawn as a confirmation. The
   * glyph is not announced, so the message's words should say that
   * something failed.
   */
  readonly tone?: SnackbarTone
}

type SnackbarProps = Omit<ViewProps, 'children' | 'style'> & {
  /**
   * What a screen reader calls the button that dismisses a snackbar. It sits
   * here rather than on a message's own options because it does not vary by
   * message. Left out, it is the word React Aria gives web's in the
   * `I18nProvider`'s locale, or the device's outside one, "Close" in English.
   */
  readonly closeLabel?: string
  /** The queue the snackbar shows messages from. */
  readonly queue: SnackbarQueue
  readonly ref?: Ref<ComponentRef<typeof View>>
  readonly style?: StyleProp<ViewStyle>
}

/** What a message reports: `failure`, where something did not happen. */
type SnackbarTone = 'failure'

/**
 * The queue a snackbar is shown from. Make one where the app can reach it, a
 * module of its own being the usual place, mount `Snackbar` once with it, and
 * call `add` from anywhere.
 *
 * ```ts
 * const messages = new Snackbar.Queue()
 * messages.add('Label', { action: { label: 'Undo', onPress: undo } })
 * ```
 */
class SnackbarQueue {
  #added = 0
  readonly #listeners = new Set<() => void>()
  #shown: null | ShownMessage = null

  /**
   * Shows a message in place of the one on screen, and returns the key that
   * closes it. The message it replaces is closed, so its `onClose` runs, and
   * it does not come back.
   */
  add(message: string, options: SnackbarOptions = {}): string {
    const { action, onClose, showCloseButton = false, timeout, tone } = options

    this.clear()
    this.#added += 1

    const key = `snackbar-${String(this.#added)}`

    this.#shown = {
      action,
      key,
      message,
      onClose,
      showCloseButton,
      timeout: timeoutOf(timeout, action !== undefined),
      tone,
    }
    this.#changed()

    return key
  }

  /** Closes the snackbar on screen, running its `onClose`. */
  clear() {
    if (this.#shown !== null) {
      this.close(this.#shown.key)
    }
  }

  /** Closes one snackbar, by the key `add` returned. */
  close(key: string) {
    const shown = this.#shown

    if (shown?.key !== key) {
      return
    }

    // Off the screen before `onClose` runs, so one that adds the next message
    // adds it to an empty queue.
    this.#shown = null
    this.#changed()
    shown.onClose?.()
  }

  /**
   * Calls `listener` whenever the message on screen changes, and returns what
   * stops it. `Snackbar` reads the queue through this and `visible`, and
   * neither is meant for a call site.
   */
  readonly subscribe = (listener: () => void) => {
    this.#listeners.add(listener)

    return () => {
      this.#listeners.delete(listener)
    }
  }

  /** The message on screen, or `null`. */
  readonly visible = () => this.#shown

  #changed() {
    for (const listener of this.#listeners) {
      listener()
    }
  }
}

// The handlers the strip hands its views, each built by a call rather than
// declared in the component, which is what react-perf's
// jsx-no-new-function-as-prop is after; the React Compiler memoises the result
// on its inputs.
function actionOf(action: SnackbarAction, close: () => void) {
  return () => {
    action.onPress()
    close()
  }
}

// What the strip lays over its action: `accent-on-ink`, 36dp tall, with its
// ring in the same colour, or `Highlight` under forced colours; see the
// header.
function actionStylesOf(
  colors: ResolvedTheme['colors'],
  forced: boolean,
): ButtonStyles {
  return {
    color: colors.accentOnInk,
    height: CONTROL_HEIGHT,
    ring: ringOf(colors, forced),
  }
}

function closeOf(queue: SnackbarQueue, key: string) {
  return () => {
    queue.close(key)
  }
}

// The close button's 48dp-tall target: the strip's 6dp above and below it.
// Across, it takes half the 4dp before it, which the action's own target
// leaves, and the strip's 6dp after it, so no target overlaps another's or
// reaches past the strip, and it is 44dp wide. Physical edges, which
// right-to-left swaps.
function closeReachOf(spacing: ResolvedTheme['spacing']): Insets {
  const before = spacing.kansoXs / 2
  const [left, right] = I18nManager.isRTL
    ? [STRIP_PADDING, before]
    : [before, STRIP_PADDING]

  return { bottom: STRIP_PADDING, left, right, top: STRIP_PADDING }
}

// What the strip lays over its close button: `on-ink`, 36dp square, with its
// ring in `accent-on-ink`, or `Highlight` under forced colours; see the
// header.
function closeStylesOf(
  colors: ResolvedTheme['colors'],
  forced: boolean,
): ButtonStyles {
  return {
    color: colors.onInk,
    height: CONTROL_HEIGHT,
    ring: ringOf(colors, forced),
  }
}

// How long a message is shown, from what it was added with and whether a
// screen reader is running: until closed for a message with an action while
// one is, and on the web, which cannot tell; `null` while the platform has
// not said; otherwise its own timeout or Kanso's least. See the header.
function durationOf(
  shown: ShownMessage,
  screenReader: boolean | null,
): null | number {
  if (shown.timeout === UNTIL_CLOSED) {
    return UNTIL_CLOSED
  }
  if (shown.action !== undefined) {
    if (Platform.OS === 'web' || screenReader === true) {
      return UNTIL_CLOSED
    }
    if (screenReader === null) {
      return null
    }
  }
  return shown.timeout ?? (shown.action === undefined ? MESSAGE_MS : ACTION_MS)
}

function flagOf(set: (value: boolean) => void, value: boolean) {
  return () => {
    set(value)
  }
}

// Forgets the message fading out, once its fade has run.
function forgetOf(set: (message: null | ShownMessage) => void) {
  return () => {
    set(null)
  }
}

// The controls' ring: `accent-on-ink`, or under forced colours the mode's
// own `Highlight`, a system colour rather than a token, as web's ring is
// there; see the header.
function ringOf(colors: ResolvedTheme['colors'], forced: boolean) {
  return forced ? 'Highlight' : colors.accentOnInk
}

/**
 * A brief message at the bottom of the screen, with an optional action, with
 * web's props and values. Mount one of these with a `Snackbar.Queue`, and
 * call the queue's `add` to show a message from anywhere.
 *
 * ```tsx
 * const messages = new Snackbar.Queue()
 *
 * <Snackbar queue={messages} />
 * ```
 *
 * It draws in the overlay host of the app's outermost `ThemeScope`, above the
 * screen, and needs one around it. It is one region rather than one per
 * message, so mount it once, near the root, inside the `SafeAreaProvider`
 * whose insets it keeps clear of.
 *
 * `style`, `ref` and `testID` land on that region, a view along the bottom of
 * the screen that holds the message.
 */
function Snackbar({
  closeLabel: ownCloseLabel,
  queue,
  style,
  ...props
}: SnackbarProps) {
  const messages = useMessages()
  const closeLabel = ownCloseLabel ?? messages.close
  const theme = useTheme()
  const insets = use(SafeAreaInsetsContext) ?? NO_INSETS
  const wide = useWindowSizeClass() !== 'compact'
  const shown = useSyncExternalStore(queue.subscribe, queue.visible)
  const screenReader = useScreenReader()
  // The message up when the snackbar mounted, which was on screen before it
  // rather than arriving, so it is put in place rather than risen to it: on
  // a screen that remounts the snackbar, and on a story seeded with one.
  const [standing] = useState(() => queue.visible()?.key)
  const { spacing } = theme
  // The message fading out, kept on screen after the queue has closed it;
  // see the header. A newer message, or reduced motion, lets it go at once.
  const reduceMotion = useReducedMotion()
  const [last, setLast] = useState(shown)
  const [leaving, setLeaving] = useState<null | ShownMessage>(null)
  if (shown !== last) {
    setLast(shown)
    setLeaving(shown === null && !reduceMotion ? last : null)
  }
  const drawn = shown ?? leaving

  return (
    <Overlay>
      <View
        // The polite region a message appears in, on Android and the web;
        // see the header. It is mounted with the snackbar, before any
        // message, so the message is a change to it.
        accessibilityLiveRegion={
          Platform.OS === 'android' ? 'polite' : undefined
        }
        aria-live={Platform.OS === 'web' ? 'polite' : undefined}
        // Kept a native view, so the live region is not flattened away with
        // it; see the header.
        collapsable={false}
        {...props}
        style={composeStyles<ViewStyle>(
          stylesOf(theme).region,
          {
            paddingBottom: spacing.kansoSm + insets.bottom,
            paddingLeft: spacing.kansoSm + insets.left,
            paddingRight: spacing.kansoSm + insets.right,
          },
          style,
        )}
      >
        {drawn === null ? null : (
          <SnackbarStrip
            arrives={drawn.key !== standing}
            closeLabel={closeLabel}
            key={drawn.key}
            leaving={shown === null}
            onGone={forgetOf(setLeaving)}
            queue={queue}
            screenReader={screenReader}
            shown={drawn}
            wide={wide}
          />
        )}
      </View>
    </Overlay>
  )
}

/** One message: the words, then whatever sits after them. */
function SnackbarStrip({
  arrives,
  closeLabel,
  leaving,
  onGone,
  queue,
  screenReader,
  shown,
  wide,
}: {
  /** Whether the message rises into place, or is drawn there at once. */
  readonly arrives: boolean
  readonly closeLabel: string
  /** Whether the queue has closed the message, which is fading out. */
  readonly leaving: boolean
  /** Run once a message fading out has gone. */
  readonly onGone: () => void
  readonly queue: SnackbarQueue
  /** Whether a screen reader is running, `null` until the platform says. */
  readonly screenReader: boolean | null
  readonly shown: ShownMessage
  readonly wide: boolean
}) {
  const theme = useTheme()
  const themed = stylesOf(theme)
  const body = useTypeRole('tBodySmall')
  const reduceMotion = useReducedMotion()
  const forced = useForcedColors()
  const [focused, setFocused] = useState(false)
  const [hovered, setHovered] = useState(false)
  const { action, key, message, showCloseButton, tone } = shown
  const { colors, motion, sizing, spacing } = theme
  const strip = useRef<HostInstance | null>(null)

  // On the web a leaving strip is `inert`, which React Native Web hands no
  // element, so it is set on the element the ref holds; see the header.
  useLayoutEffect(() => {
    const node = strip.current
    if (typeof HTMLElement !== 'undefined' && node instanceof HTMLElement) {
      node.inert = leaving
    }
  }, [leaving])

  // Kanso's entry: the strip rises 16dp into place as it fades in, over
  // `duration-medium2` on the emphasized-decelerate curve. Under reduced
  // motion the rise is 0 and it only fades in. One that was on screen
  // before the snackbar mounted is drawn in place at once.
  const arrived = useSharedValue(arrives ? 0 : 1)
  // Kanso's exit, a fade alone; see the header.
  const remaining = useSharedValue(1)
  const rise = reduceMotion ? 0 : spacing.kansoLg
  const entrance = useAnimatedStyle(() => {
    'worklet'
    const progress = arrived.get()

    return {
      opacity: progress * remaining.get(),
      transform: [{ translateY: (1 - progress) * rise }],
    }
  })

  useEffect(() => {
    if (!leaving) {
      return undefined
    }
    remaining.set(
      withTiming(0, {
        duration: motion.durationShort2,
        easing: Easing.bezier(...motion.easingEmphasizedAccelerate),
      }),
    )
    const timer = setTimeout(onGone, motion.durationShort2)
    return () => {
      clearTimeout(timer)
    }
  }, [leaving, motion, onGone, remaining])

  useEffect(() => {
    if (arrives) {
      arrived.set(
        withTiming(1, {
          duration: motion.durationMedium2,
          easing: Easing.bezier(...motion.easingEmphasizedDecelerate),
        }),
      )
    }
  }, [arrived, arrives, motion])

  useEffect(() => {
    if (Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibilityWithOptions(message, {
        queue: true,
      })
    }
  }, [message])

  const close = closeOf(queue, key)

  useExpiry(
    useShownFor(durationOf(shown, screenReader)),
    focused || hovered || leaving,
    close,
  )

  return (
    <Animated.View
      aria-hidden={leaving && Platform.OS !== 'web' ? true : undefined}
      importantForAccessibility={leaving ? 'no-hide-descendants' : undefined}
      onPointerEnter={flagOf(setHovered, true)}
      onPointerLeave={flagOf(setHovered, false)}
      ref={strip}
      style={composeStyles<AnimatedStyle<ViewStyle>>(
        themed.strip,
        wide ? styles.wide : undefined,
        forced ? themed.forcedEdge : undefined,
        leaving ? styles.leaving : undefined,
        entrance,
      )}
    >
      {tone === 'failure' ? (
        <ErrorGlyph
          color={colors.onInk}
          size={sizing[GLYPH_SIZE]}
          style={themed.glyph}
        />
      ) : null}
      <View style={themed.message}>
        <NativeText style={composeStyles<TextStyle>(body, themed.messageText)}>
          {message}
        </NativeText>
      </View>
      {action === undefined && !showCloseButton ? null : (
        <View style={themed.controls}>
          {action === undefined ? null : (
            <ButtonStylesContext value={actionStylesOf(colors, forced)}>
              <Button
                isDisabled={leaving}
                onBlur={flagOf(setFocused, false)}
                onFocus={flagOf(setFocused, true)}
                onPress={actionOf(action, close)}
                variant="text"
              >
                {action.label}
              </Button>
            </ButtonStylesContext>
          )}
          {showCloseButton ? (
            <ButtonStylesContext value={closeStylesOf(colors, forced)}>
              <IconButton
                aria-label={closeLabel}
                hitSlop={closeReachOf(spacing)}
                isDisabled={leaving}
                onBlur={flagOf(setFocused, false)}
                onFocus={flagOf(setFocused, true)}
                onPress={close}
              >
                <CloseGlyph size={sizing[GLYPH_SIZE]} />
              </IconButton>
            </ButtonStylesContext>
          ) : null}
        </View>
      )}
    </Animated.View>
  )
}

// A call site's `timeout`, held to Kanso's least, six seconds alone and ten
// with an action, with a development build saying so once; `0`, or anything
// below it, is until closed. See the header.
function timeoutOf(
  timeout: number | undefined,
  hasAction: boolean,
): number | undefined {
  if (timeout === undefined) {
    return undefined
  }
  if (timeout <= 0) {
    return UNTIL_CLOSED
  }
  const least = hasAction ? ACTION_MS : MESSAGE_MS
  if (timeout < least) {
    warnShortTimeout(least)
    return least
  }
  return timeout
}

const warnedTimeouts = new Set<number>()

// Closes a message once it has been shown for `duration` milliseconds,
// counting only the time it was not paused. Nothing for a `duration` of 0,
// which is until closed, or of `null`, which is not yet known.
function useExpiry(
  duration: null | number,
  paused: boolean,
  expire: () => void,
) {
  const left = useRef<null | number>(null)

  useEffect(() => {
    if (duration === null || duration === 0 || paused) {
      return undefined
    }

    const remaining = left.current ?? duration
    const started = Date.now()
    const timer = setTimeout(expire, remaining)

    return () => {
      clearTimeout(timer)
      left.current = remaining - (Date.now() - started)
    }
  }, [duration, expire, paused])
}

// Whether VoiceOver or TalkBack is running, `null` until the platform has
// said, following the setting as it changes. Never asked on the web, where
// the answer would not be true; see the header.
function useScreenReader(): boolean | null {
  const [running, setRunning] = useState<boolean | null>(null)

  useEffect(() => {
    if (Platform.OS === 'web') {
      return undefined
    }
    // An object, so the check after the await reads the cleanup's change.
    const mounted = { live: true }
    void (async () => {
      try {
        const value = await AccessibilityInfo.isScreenReaderEnabled()
        if (mounted.live) {
          setRunning(value)
        }
      } catch {
        // The platform's module is missing, so no screen reader is known.
        if (mounted.live) {
          setRunning(false)
        }
      }
    })()
    const subscription = AccessibilityInfo.addEventListener(
      'screenReaderChanged',
      setRunning,
    )

    return () => {
      mounted.live = false
      subscription.remove()
    }
  }, [])

  return running
}

// How long a message is shown: the `duration` worked out for it, which
// Android lengthens from the reader's "Time to take action" setting, as its
// own snackbar does, and `null` until Android has answered or while the
// duration is not yet known. Nothing is asked for a message shown until
// closed.
function useShownFor(timeout: null | number): null | number {
  const [recommended, setRecommended] = useState<null | number>(null)
  const asks = Platform.OS === 'android' && timeout !== null && timeout > 0

  useEffect(() => {
    if (!asks) {
      return undefined
    }

    let current = true

    async function ask() {
      const milliseconds = await AccessibilityInfo.getRecommendedTimeoutMillis(
        timeout ?? 0,
      )

      if (current) {
        setRecommended(milliseconds)
      }
    }

    void ask()

    return () => {
      current = false
    }
  }, [asks, timeout])

  return asks ? recommended : timeout
}

function warnShortTimeout(least: number) {
  if (__DEV__ && !warnedTimeouts.has(least)) {
    warnedTimeouts.add(least)
    console.warn(
      `react-native-kanso-ui: Snackbar's timeout is held to ${String(least)}ms, Kanso's least for a message ${least === ACTION_MS ? 'with an action' : 'alone'}.`,
    )
  }
}

Snackbar.Queue = SnackbarQueue

// The queue is reached as `Snackbar.Queue` rather than exported beside the
// component, as on web: a module exporting something that is not a component
// is one fast refresh reloads whole.
export { Snackbar }
export type {
  SnackbarAction,
  SnackbarOptions,
  SnackbarProps,
  SnackbarQueue,
  SnackbarTone,
}
