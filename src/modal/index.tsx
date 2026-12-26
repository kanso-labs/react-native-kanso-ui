import type { ReactNode } from 'react'
import type {
  BlurEvent,
  FocusEvent,
  GestureResponderEvent,
  HostInstance,
  ModalProps,
  ViewProps,
  ViewStyle,
} from 'react-native'
import type { AnimatedStyle } from 'react-native-reanimated'
import type { EdgeInsets } from 'react-native-safe-area-context'
import type { OverlayTriggerState } from 'react-stately/useOverlayTriggerState'

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  I18nManager,
  Modal,
  Platform,
  StyleSheet,
  TextInput,
  View,
} from 'react-native'
import { SafeAreaListener } from 'react-native-safe-area-context'
import { useOverlayTriggerState } from 'react-stately/useOverlayTriggerState'

import type { ButtonSlots, CriticalActions } from '../button/slots'
import type { ResolvedTheme } from '../theme/scope'
import type { PanelFocusParts } from './initial-focus'

import { AnimatedPressable } from '../button'
import {
  ButtonSlotContext,
  ButtonTooltipContext,
  CriticalActionsContext,
} from '../button/slots'
import { StandardIconColorContext } from '../button/standard'
import { DividerOrientationContext } from '../divider'
import { OverlayHost } from '../overlay'
import { textOf } from '../plain-text'
import { focusVisibleOn } from '../press'
import { sendScreenReaderTo, useScreenReader } from '../screen-reader'
import { useTheme } from '../theme/scope'
import { composeStyles, themedStyles } from '../theme/styles'
import { TextLineContext, TextSizeContext } from '../typography/size'
import { BodyTextContext, SurfaceTextsContext, useBodyTexts } from './body-text'
import { placeInitialFocus } from './initial-focus'

// The window a modal surface is drawn in, and what a dialog and a sheet share
// around it: the trigger that opens it, the open state, the scrim, and where
// focus goes as it shows and once it has gone. Internal: nothing here is
// exported from the package.
//
// **The window measures its own safe area on iOS and Android**, for a
// surface that asks for it through `onInsetsChange`. The insets in context
// are those of the provider around the place the surface is declared, which
// are the window's only when that provider fills the screen: a dialog
// declared in a view below the status bar read a top inset of 0, and its
// full-screen header was drawn under the clock. The window fills the screen
// on both, so a listener inside it measures the system bars and the cutout
// where it meets them, edge to edge included. React Native Web draws the
// window in the page, and keeps the insets in context.
//
// **On Android a dialog's or a sheet's content shows to TalkBack only once
// TalkBack has placed its cursor.** TalkBack drops a focus event that comes
// within 200ms of a window appearing, and then puts its cursor on the
// window's first element itself, passing over one whose text is the window's
// title, which for a dialog is the first text in it. So the headline of an
// alert dialog, or the only text of one with no headline, was passed over
// for the next element, Delete among them, and the focus event that should
// have put the cursor on the headline was dropped about half the time. So
// for `TALKBACK_SETTLES` after the window shows its content is hidden from
// TalkBack, which then finds nothing to put its cursor on, and once it shows
// the screen reader is sent to the headline, which TalkBack takes. Only
// while a screen reader is running, or until the platform has said whether
// one is: Switch Access, Voice Access and a test reading the accessibility
// tree have no cursor of their own to wait for, and reach the content as the
// window shows, where the focus is sent.
//
// **A surface that is leaving takes nothing.** From the moment it starts to
// close until its exit has been drawn, what the window holds takes no touch
// and is hidden from screen readers, as a leaving Snackbar is, so a second
// tap on an action, or one from a screen reader, does not run it again. On
// the web it is `inert` rather than `aria-hidden`, which a browser refuses
// over a control that still holds focus, so a key does not press it again
// either. Opened again while it leaves, the window is the same one, which shows
// no second time, so the screen reader is sent into it as it was when it
// showed, and on the web focus goes back to what held it.
//
// **It is a React Native `Modal`**, which keeps React context, so the surface
// keeps the `ThemeScope` around it, and which is a window of its own on iOS
// and Android, above the screen and its overlays. The window therefore hosts
// overlays of its own, so a snackbar or a popover raised from inside it draws
// above it rather than under it.

// Outside a SafeAreaProvider the insets are unknown, and the window's own edge
// is the best bound there is.
const NO_INSETS: EdgeInsets = { bottom: 0, left: 0, right: 0, top: 0 }

// How long after the window shows its content is hidden from TalkBack on
// Android. TalkBack places its own cursor once the windows have held still
// for 550ms of its own reckoning, which it counts in steps that run long on
// a busy device: on an emulator it placed it 930 to 1040ms after the window
// appeared, and ignored a focus event sent at 960ms. See the header.
const TALKBACK_SETTLES = 1500

// iOS presents a `Modal` in portrait alone unless told otherwise, which would
// turn an app held sideways round as the surface opened.
const ORIENTATIONS: ModalProps['supportedOrientations'] = [
  'portrait',
  'portrait-upside-down',
  'landscape',
  'landscape-left',
  'landscape-right',
]

const stylesOf = themedStyles(({ colors }: ResolvedTheme) =>
  StyleSheet.create({
    // A scrolling body's ring while a keyboard has focused it: Kanso's
    // `focus-ring`, 2dp wide as every ring is, and drawn inside the body's
    // edge rather than outside it, since a full-screen dialog's body meets
    // the hairline under its header.
    bodyRing: {
      outlineColor: colors.focusRing,
      outlineOffset: -2,
      outlineStyle: 'solid',
      outlineWidth: 2,
    },
    // No ring: React Native Web's focusable view keeps the browser's own
    // otherwise.
    bodyRingOff: {
      outlineStyle: 'solid',
      outlineWidth: 0,
    },
    // The surface's content, and the listener measuring the window's safe
    // area around it, which take no touches themselves.
    content: {
      ...StyleSheet.absoluteFill,
      pointerEvents: 'box-none',
    },
    // The content while the surface leaves; see the header.
    leaving: {
      pointerEvents: 'none',
    },
    // The scrim role at full strength. The token is a black that carries its
    // own opacity, 40% in light and 60% in dark, so it is drawn as it is
    // rather than dimmed to the 32% Material Design lays an opaque scrim at,
    // which would leave a modal over 13% and 19% black.
    scrim: {
      backgroundColor: colors.scrim,
      bottom: 0,
      left: 0,
      position: 'absolute',
      right: 0,
      top: 0,
    },
  }),
)

/** Whether a modal surface is open, and who holds that state. */
type ModalOpenProps = {
  readonly defaultOpen?: boolean
  readonly isOpen?: boolean
  readonly onOpenChange?: (isOpen: boolean) => void
}

/**
 * What a surface's trigger part hands its content: the open state, and the
 * button that last opened it, for focus to return to.
 */
type ModalTrigger = {
  readonly state: OverlayTriggerState
  readonly trigger: HostInstance | null
}

type ModalWindowProps = {
  readonly children?: ReactNode
  /**
   * The surface's parts that decide where keyboard focus goes as it opens on
   * the web, and whether they are laid out yet; see src/modal's
   * initial-focus.ts.
   */
  readonly focus?: PanelFocusParts & { readonly ready: boolean }
  /** Whether Android's back gesture and Escape on web leave it open. */
  readonly isKeyboardDismissDisabled: boolean
  /**
   * Whether the surface is open. The window outlasts it by the exit, through
   * which its content takes nothing; see the header.
   */
  readonly isOpen: boolean
  /**
   * The window's name on web, for a surface with no headline to be
   * labelled by.
   */
  readonly label?: string
  /** The headline's id, which names the window on web. */
  readonly labelledBy: string | undefined
  /** What the back gesture and Escape call. */
  readonly onClose: () => void
  /**
   * Takes the window's own safe area on iOS and Android, as it is measured
   * and each time it changes; see the header.
   */
  readonly onInsetsChange?: (insets: EdgeInsets) => void
  /** What a press on the scrim calls, or nothing where it closes nothing. */
  readonly onScrimPress: (() => void) | undefined
  /**
   * The surface's panel, which a screen reader is sent to once the window
   * shows where it has no headline, no text in its body and no action that
   * is not destructive.
   */
  readonly panel?: HostInstance | null
  /**
   * The part that draws a dialog or a sheet, which a development warning
   * names when it opens with no headline.
   */
  readonly part?: 'Dialog.Content' | 'Sheet.Content'
  /** The scrim's motion. */
  readonly scrim: AnimatedStyle<ViewStyle>
  /** The headline, which a screen reader is sent to once the window shows. */
  readonly title: HostInstance | null
}

/**
 * Places keyboard focus in the surface once it is laid out on the web, two
 * frames after its parts are ready: one for React Native Web's `Modal` to
 * show what it mounted hidden, and one for the browser to lay it out. Once
 * per opening, since the window mounts with the surface and goes with it.
 */
// The panel's place and size as a key two frames can compare, or nothing
// where the panel is no DOM element.
function boxKeyOf(panel: unknown) {
  if (typeof HTMLElement === 'undefined' || !(panel instanceof HTMLElement)) {
    return ''
  }
  const { height, left, top, width } = panel.getBoundingClientRect()
  return `${left},${top},${width},${height}`
}

// Sends the screen reader to the headline once the window has shown, which
// is the start of the question and never an action. A dialog or a sheet,
// which hands over its panel, sends it with no headline to the first text in
// its body, where Kanso puts the question when there is no headline, or else
// to its first action that is not destructive, so it never opens on a
// destructive action written first, as the system's own placement, the first
// element it can read, would. The text comes before a safe action because a
// screen reader's focus is a reading cursor: one that lands on Cancel reads
// "Cancel" alone, and never what it cancels. The panel is last: it is no
// element a screen reader lands on, so VoiceOver moves on from it to the
// first one inside, which may be that action. On the web, keyboard focus is
// placed by `useInitialFocus` instead, on the safe action the alert dialog
// pattern asks for.
//
// A field the surface focused as it opened, through its own `autoFocus`,
// keeps the screen reader instead, as it keeps keyboard focus on the web: the
// keyboard is up on it, and its own focus event, which a screen reader would
// have followed, may have come while TalkBack was held off. A field focused
// once the window was open is one in it, since the window covers the screen;
// one focused before, `before`, is behind it.
function focusOf(
  title: HostInstance | null,
  panel: HostInstance | null,
  actions: ReadonlyMap<HostInstance, boolean>,
  bodyText: () => HostInstance | null,
  before: HostInstance | null,
) {
  return () => {
    if (Platform.OS === 'web') {
      return
    }

    const field = TextInput.State.currentlyFocusedInput() ?? null
    const action = [...actions].find(([, critical]) => !critical)?.[0]
    const target =
      (field === before ? null : field) ??
      title ??
      (panel === null ? null : (bodyText() ?? action ?? panel))
    if (target !== null) {
      sendScreenReaderTo(target)
    }
  }
}

// What the back gesture does on a surface it may not close: nothing, rather
// than leaving the handler out, which Android warns about.
function ignore() {}

// The safe area as padding. The insets are physical edges, and React Native
// swaps a left and a right style under a right-to-left layout, so they are
// handed over as the start and end they are in the direction the layout runs.
function insetsOf(insets: EdgeInsets): ViewStyle {
  const rtl = I18nManager.isRTL

  return {
    paddingBottom: insets.bottom,
    paddingEnd: rtl ? insets.left : insets.right,
    paddingStart: rtl ? insets.right : insets.left,
    paddingTop: insets.top,
  }
}

/**
 * The window a modal surface is drawn in: the `Modal`, the overlays it hosts,
 * and the scrim, with the surface itself as its children.
 */
function ModalWindow({
  children,
  focus,
  isKeyboardDismissDisabled,
  isOpen,
  label,
  labelledBy,
  onClose,
  onInsetsChange,
  onScrimPress,
  panel = null,
  part,
  scrim,
  title,
}: ModalWindowProps) {
  const styles = stylesOf(useTheme())
  const critical = useCriticalActions()
  const texts = useBodyTexts()
  const ready = focus?.ready === true
  // The field focused as the window opened, which is not one in it.
  const [before] = useState(() =>
    Platform.OS === 'web'
      ? null
      : (TextInput.State.currentlyFocusedInput() ?? null),
  )
  const sendTo = focusOf(title, panel, critical.drawn, texts.first, before)
  // Nowhere while the surface leaves, since its content is hidden by then: a
  // window can show, or TalkBack settle, after the surface has closed.
  const sendFocus = () => {
    if (isOpen) {
      sendTo()
    }
  }
  // On Android a dialog's and a sheet's content, which name their part, is
  // held from TalkBack while it settles, unless no screen reader is running;
  // see the header.
  const settles = Platform.OS === 'android' && part !== undefined
  const talkBack = useTalkBackSettling(
    sendFocus,
    settles,
    useScreenReader() !== false,
  )
  const measures =
    settles || (Platform.OS !== 'web' && onInsetsChange !== undefined)
  const content = useRef<HostInstance | null>(null)

  // On the web a leaving surface is `inert`, which React Native Web hands no
  // element, so it is set on the element the ref holds, and what it takes the
  // focus from has it again if the surface opens again; see the header.
  const held = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    const node: unknown = content.current
    if (typeof HTMLElement !== 'undefined' && node instanceof HTMLElement) {
      const { activeElement, body: page } = node.ownerDocument
      if (!isOpen) {
        held.current =
          activeElement instanceof HTMLElement && node.contains(activeElement)
            ? activeElement
            : null
      }
      node.inert = !isOpen
      if (isOpen && (activeElement === null || activeElement === page)) {
        held.current?.focus()
      }
    }
  }, [isOpen])

  // Until TalkBack has settled the content is still held from it, and the
  // reader is sent once it shows.
  const sendAgain = useEffectEvent(() => {
    if (!talkBack.settling) {
      sendFocus()
    }
  })
  const wasOpen = useRef(isOpen)
  useEffect(() => {
    if (isOpen && !wasOpen.current) {
      sendAgain()
    }
    wasOpen.current = isOpen
  }, [isOpen])

  useInitialFocus(focus, critical.marked)

  // A surface with no headline has no name to open on, so a screen reader
  // starts at the first text in its body rather than at the question's name.
  useEffect(() => {
    if (__DEV__ && part !== undefined && ready && title === null) {
      warnUntitled(part)
    }
  }, [part, ready, title])

  const body = (
    <View
      aria-hidden={!isOpen && Platform.OS !== 'web' ? true : undefined}
      collapsable={false}
      importantForAccessibility={
        talkBack.settling || !isOpen ? 'no-hide-descendants' : 'auto'
      }
      ref={content}
      style={composeStyles<ViewStyle>(
        styles.content,
        isOpen ? undefined : styles.leaving,
      )}
    >
      {children}
    </View>
  )

  return (
    <Modal
      animationType="none"
      aria-label={Platform.OS === 'web' ? label : undefined}
      aria-labelledby={Platform.OS === 'web' ? labelledBy : undefined}
      navigationBarTranslucent
      onRequestClose={isKeyboardDismissDisabled ? ignore : onClose}
      onShow={talkBack.onShow ?? sendFocus}
      statusBarTranslucent
      supportedOrientations={ORIENTATIONS}
      transparent
      visible
    >
      {/* Nothing in the window takes the trigger's slot, the overlays it
          hosts included, so a button in a snackbar raised from the surface
          opens nothing; only the surface's buttons take the close slot. Nor
          does a button in it take the tooltip of the one that opened it, nor
          a rule in it run the way the toolbar that opened it set, or an
          icon button in it take the colour that toolbar gives its own. A
          surface declared inside a text is a window of its own, so neither
          that text's line nor its size reaches it: its body's text is never
          a nested run, a link in it never inline, and a keycap in it never
          the sentence's size. */}
      <ButtonSlotContext value={null}>
        <SurfaceTextsContext value={texts.register}>
          <BodyTextContext value={null}>
            <TextLineContext value={undefined}>
              <TextSizeContext value={undefined}>
                <CriticalActionsContext value={critical.actions}>
                  <ButtonTooltipContext value={null}>
                    <DividerOrientationContext value={null}>
                      <StandardIconColorContext value={null}>
                        <OverlayHost isLeaving={!isOpen}>
                          {/* A screen reader and a keyboard skip the scrim: the first
              closes the surface with the back or escape gesture, the second
              with Escape. React Native Web's Pressable is a tab stop unless
              told otherwise, whatever `focusable` says. */}
                          <AnimatedPressable
                            accessible={false}
                            aria-hidden
                            focusable={false}
                            onPress={onScrimPress}
                            style={composeStyles<AnimatedStyle<ViewStyle>>(
                              styles.scrim,
                              scrim,
                            )}
                            tabIndex={-1}
                          />
                          {measures ? (
                            <SafeAreaListener
                              onChange={reportOf(onInsetsChange)}
                              style={styles.content}
                            >
                              {body}
                            </SafeAreaListener>
                          ) : (
                            body
                          )}
                        </OverlayHost>
                      </StandardIconColorContext>
                    </DividerOrientationContext>
                  </ButtonTooltipContext>
                </CriticalActionsContext>
              </TextSizeContext>
            </TextLineContext>
          </BodyTextContext>
        </SurfaceTextsContext>
      </ButtonSlotContext>
    </Modal>
  )
}

// The surface's role and name on iOS and Android. On web React Native Web's
// `Modal` is the dialog element, so the surface takes neither there. Android
// only links the views `aria-labelledby` names, and fills the name of a view
// with a role and no label from the text of what it holds, so a sheet whose
// body could not scroll was named by every line in it. The headline's own
// text, `name`, is the surface's label where there is one.
function panelRoleOf(
  role: 'alertdialog' | 'dialog',
  labelledBy: string | undefined,
  name?: string,
): Pick<ViewProps, 'aria-label' | 'aria-labelledby' | 'aria-modal' | 'role'> {
  if (Platform.OS === 'web') {
    return {}
  }

  return {
    'aria-label': name,
    'aria-labelledby': labelledBy,
    'aria-modal': true,
    role,
  }
}

// Counts each part as it mounts and unmounts, so the parts around it know
// which of them are there.
function registerOf<Part extends string>(
  setParts: (
    update: (
      parts: Readonly<Record<Part, number>>,
    ) => Readonly<Record<Part, number>>,
  ) => void,
) {
  return (part: Part) => {
    setParts((parts) => ({ ...parts, [part]: parts[part] + 1 }))

    return () => {
      setParts((parts) => ({ ...parts, [part]: parts[part] - 1 }))
    }
  }
}

// What the listener measuring the window's safe area reports to: the
// surface's own handler, with the insets alone.
function reportOf(onInsetsChange: ModalWindowProps['onInsetsChange']) {
  return ({ insets }: { readonly insets: EdgeInsets }) => {
    onInsetsChange?.(insets)
  }
}

/**
 * The ring a surface's scrolling body draws on the web, where a keyboard can
 * focus it to scroll: Kanso's, shown by the browser's `:focus-visible` rule as
 * a control's is, and none otherwise. The call site's `onFocus` and `onBlur`
 * run after the body's own.
 */
function useBodyRing(
  onFocus: ((event: FocusEvent) => void) | null | undefined,
  onBlur: ((event: BlurEvent) => void) | null | undefined,
) {
  const styles = stylesOf(useTheme())
  const [shown, setShown] = useState(false)

  return {
    onBlur: (event: BlurEvent) => {
      setShown(false)
      onBlur?.(event)
    },
    onFocus: (event: FocusEvent) => {
      setShown(focusVisibleOn(event) === true)
      onFocus?.(event)
    },
    ring:
      Platform.OS === 'web'
        ? shown
          ? styles.bodyRing
          : styles.bodyRingOff
        : undefined,
  }
}

/**
 * The actions drawn in a surface, which its Buttons mark as they are drawn,
 * in the order they are drawn: `drawn` holds each with whether it is
 * destructive, and `marked` the destructive ones, so it never opens with
 * focus on one.
 */
function useCriticalActions() {
  const [drawn] = useState(() => new Map<HostInstance, boolean>())
  const [marked] = useState(() => new Set<unknown>())
  const actions = useMemo<CriticalActions>(
    () => ({
      mark: (node, critical) => {
        drawn.set(node, critical)
        if (critical) {
          marked.add(node)
        }
        return () => {
          drawn.delete(node)
          marked.delete(node)
        }
      },
    }),
    [drawn, marked],
  )

  return { actions, drawn, marked }
}

function useInitialFocus(
  focus: (PanelFocusParts & { readonly ready: boolean }) | undefined,
  critical: ReadonlySet<unknown>,
) {
  // Where focus was placed, or undefined until it has been, and when; and
  // whether focus became the call site's or another surface's, which ends the
  // placing for this opening.
  const placed = useRef<Element | null | undefined>(undefined)
  const placedAt = useRef(0)
  const deferred = useRef(false)
  // The surface's parts as last rendered. A placement waits frames for the
  // panel to settle, and a part such as a sheet's handle can arrive in that
  // time, so it reads them here rather than as they were when it started.
  const latest = useRef(focus)
  const marked = useRef(critical)
  useLayoutEffect(() => {
    latest.current = focus
    marked.current = critical
  })

  useEffect(() => {
    if (
      focus === undefined ||
      Platform.OS !== 'web' ||
      !focus.ready ||
      deferred.current
    ) {
      return undefined
    }
    // For a second after it is first placed, a change in the surface's
    // layout places focus again: a bottom sheet settles at the height it
    // rests at once its body is measured, its handle mounts after its panel,
    // and a part that is drawn again drops focus to the page. Focus someone
    // else moved to a control inside the surface, or into another surface, is
    // theirs to keep, which `placeInitialFocus` says, and so is any focus once
    // that second is up.
    if (
      placed.current !== undefined &&
      performance.now() - placedAt.current > 1000
    ) {
      return undefined
    }

    // Placed once the panel has stopped moving: a bottom sheet is laid out
    // whole before it settles at the height it rests at, and a control that
    // shows for those frames may rest below its fold. Two frames with the
    // panel's box unchanged, or a second at most, is settled.
    let frame = 0
    let last = ''
    let still = 0
    const started = performance.now()
    const step = () => {
      const box = boxKeyOf(focus.panel)
      still = box === last ? still + 1 : 0
      last = box
      if (still >= 2 || performance.now() - started > 1000) {
        const own = placeInitialFocus(
          latest.current ?? focus,
          marked.current,
          placed.current ?? null,
        )
        if (own === null) {
          deferred.current = true
          return
        }
        if (placed.current === undefined) {
          placedAt.current = performance.now()
        }
        placed.current = own
        return
      }
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)

    return () => {
      cancelAnimationFrame(frame)
    }
  }, [focus])
}

/**
 * The open state a surface's content part reads: its trigger's, inside one,
 * and its own otherwise. `present` stays true from the moment it opens until
 * the call site's exit has run and set it false, and the close slot and the
 * scrim close it through `close`.
 */
function useModalState(outer: ModalTrigger | null, props: ModalOpenProps) {
  const own = useOverlayTriggerState(props)
  const state = outer?.state ?? own
  const [present, setPresent] = useState(state.isOpen)
  const close = useCallback(() => {
    state.close()
  }, [state])
  const slots = useMemo<ButtonSlots>(() => ({ close }), [close])

  // Mounted the moment it opens, and kept until its exit has run.
  if (state.isOpen && !present) {
    setPresent(true)
  }

  useReturnFocus(present, outer)

  return { close, present, setPresent, slots, state }
}

/**
 * The open state a surface's trigger part holds, and the default slot a
 * button inside it fills: it records itself as the button focus returns to,
 * and opens the surface. React Native types the target as a bare view tag
 * too, which focus cannot be sent to, so such a press records nothing.
 */
function useModalTrigger(props: ModalOpenProps) {
  const state = useOverlayTriggerState(props)
  const [trigger, setTrigger] = useState<HostInstance | null>(null)
  const context = useMemo<ModalTrigger>(
    () => ({ state, trigger }),
    [state, trigger],
  )
  const slots = useMemo<ButtonSlots>(
    () => ({
      default: (event: GestureResponderEvent) => {
        const target = event.currentTarget

        setTrigger(typeof target === 'number' ? null : target)
        state.open()
      },
    }),
    [state],
  )

  return { context, slots }
}

// Sends the screen reader back to the button that opened the surface once it
// has gone. React Native Web's `Modal` restores focus itself.
function useReturnFocus(present: boolean, outer: ModalTrigger | null) {
  const shown = useRef(present)

  useEffect(() => {
    const trigger = outer?.trigger ?? null
    const gone = shown.current && !present

    shown.current = present
    if (gone && trigger !== null && Platform.OS !== 'web') {
      sendScreenReaderTo(trigger)
    }
  }, [outer, present])
}

/**
 * Keeps a window's content from TalkBack, where it `settles` and a screen
 * reader may be `reading`, until TalkBack has placed its own cursor, then
 * shows it and sends the screen reader where `send` does; see the header.
 * Where no screen reader is running the content is never hidden, and focus is
 * sent as the window shows. `settling` is whether the content is hidden, and
 * `onShow` the window's, or nothing where it does not settle and the window
 * sends focus as it shows.
 */
function useTalkBackSettling(
  send: () => void,
  settles: boolean,
  reading: boolean,
) {
  const [settled, setSettled] = useState(false)
  const [shown, setShown] = useState(false)
  const sent = useRef(false)
  const settling = settles && reading && !settled
  const show = useCallback(() => {
    setShown(true)
  }, [])

  useEffect(() => {
    if (!shown || !settling) {
      return undefined
    }
    const timer = setTimeout(() => {
      setSettled(true)
    }, TALKBACK_SETTLES)

    return () => {
      clearTimeout(timer)
    }
  }, [settling, shown])

  // Sent once the content shows, after the commit that shows it, so the
  // element it is sent to is one TalkBack can reach. Settled from then on, so
  // a screen reader turned on later hides nothing.
  useEffect(() => {
    if (settles && shown && !settling && !sent.current) {
      sent.current = true
      setSettled(true)
      send()
    }
  }, [send, settles, settling, shown])

  return { onShow: settles ? show : undefined, settling }
}

/**
 * The text a headline holds, which names the surface or panel it heads, kept
 * with `setName` while the headline is drawn: its children when they are
 * text, and nothing otherwise, which leaves the name to `aria-labelledby`.
 */
function useTitleName(
  setName: (name: string | undefined) => void,
  children: ReactNode,
) {
  const name = textOf(children)

  useLayoutEffect(() => {
    setName(name)

    return () => {
      setName(undefined)
    }
  }, [name, setName])
}

/**
 * Warns in a development build, each time it opens, that a dialog or a sheet
 * has no headline, which names it and is where a screen reader starts on iOS
 * and Android.
 */
function warnUntitled(part: string) {
  console.warn(
    `react-native-kanso-ui: ${part} opened with no title, so it has no name and a screen reader starts at the first text in its body. Give it a ${part.replace('.Content', '.Title')}.`,
  )
}

export {
  insetsOf,
  ModalWindow,
  NO_INSETS,
  panelRoleOf,
  registerOf,
  useBodyRing,
  useModalState,
  useModalTrigger,
  useTitleName,
}
export type { ModalOpenProps, ModalTrigger }
