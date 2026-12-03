import type { ComponentRef, ReactNode, Ref } from 'react'
import type {
  HostInstance,
  LayoutChangeEvent,
  ScrollViewProps,
  StyleProp,
  TextLayoutEvent,
  TextProps,
  TextStyle,
  ViewProps,
  ViewStyle,
} from 'react-native'
import type { AnimatedStyle } from 'react-native-reanimated'

import {
  Children,
  createContext,
  isValidElement,
  use,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react'
import {
  Text as NativeText,
  Platform,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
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

import type { ModalOpenProps, ModalTrigger } from '../../modal'
import type { ResolvedTheme } from '../../theme/scope'

import { ButtonSlotContext } from '../../button/slots'
import { useWindowSizeClass } from '../../hooks/useWindowSizeClass'
import {
  insetsOf,
  ModalWindow,
  NO_INSETS,
  panelRoleOf,
  registerOf,
  useModalState,
  useModalTrigger,
  useTitleName,
} from '../../modal'
import { useKeyboardInset } from '../../overlay/keyboard'
import { roomOf } from '../../picker'
import { refsOf } from '../../ref'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { useTypeRole } from '../../typography/roles'

// The dialogs spec page's two dialogs, as kanso-ui's Dialog draws them: one
// component, since the page pairs them by window size rather than offering a
// choice. In a medium window or wider it is the basic dialog, a container on
// surface container high with the 28dp corner, between 280 and 560dp wide,
// centred over the scrim 24dp inside the device's safe area, with 24dp of
// padding all round, 16dp between the headline and the body and 24dp between
// the body and the actions. In a compact window, below 600dp, the same dialog
// fills the window as the page's full-screen dialog: square corners and a
// 56dp header over a divider, inside the device's safe area, which leads with
// the close button, follows it with the headline in title large, and ends in
// the confirming action as a text button, with no action bar below the body.
//
// The full-screen header is drawn from the same parts as the basic dialog, so
// a call site writes the dialog once. Whatever the header holds besides its
// `Dialog.Title`, which is where a call site puts the close button, is drawn
// before the title there, though written after it for the basic dialog, where
// it trails. And `Dialog.Footer`'s actions are drawn at the header's trailing
// end rather than in a bar, inside the header's view, so a screen reader
// reaches them after the close button and the headline and before the body,
// in the order they are drawn. A dialog with no header keeps the footer as a
// 56dp action bar over a divider, since nothing above the body can take its
// actions.
//
// **The headline is never broken inside a word.** At a large text size the
// actions grow with their labels and would squeeze the headline beside them
// to a few letters a line. On iOS and Android, where the headline is laid
// out beside the actions and a line of it ends inside a word, the actions go
// to the bottom action bar a headerless dialog draws instead, and the
// headline takes the rest of the header. That is decided for the window
// width, the text size and the headline it was measured at, and measured
// again only when one of them changes, so the actions stay in the bar as
// the headline grows into the room they left. Until it has been measured
// the header is laid out unseen, so a headline broken inside a word is never
// drawn. React Native Web reports no lines of text, and the web has no
// system text size to grow the actions, so there the actions stay in the
// header.
//
// **It stays above the software keyboard.** While one is up the basic dialog
// is centred in the room above it, and the full-screen one pads its bottom by
// as much of the screen as the keyboard covers, so the end of its body, the
// actions of one with no header, and a field focused in it are not hidden
// behind the keyboard. On Android a `Modal` reports the keyboard to React
// Native only through react-native-keyboard-controller, which
// src/overlay/keyboard.ts reads where the app installs it.
//
// An alert dialog, `role="alertdialog"`, is a question with two or three
// answers rather than a task, and stays the basic dialog at every width, as
// on web, where a question filling a phone read as a headline at the top of
// the screen and its answers at the bottom with nothing between them.
//
// **It is drawn in a React Native `Modal`**, through src/modal, which keeps
// React context, so the dialog keeps the `ThemeScope` around it, and which is
// a window of its own on iOS and Android, above the screen and its overlays.
// The `Modal` therefore hosts overlays of its own, so a snackbar or a popover
// raised from inside the dialog draws above it rather than under it.
//
// **It animates out as well as in**, from the motion tokens: the panel scales
// up from 90% on the emphasised decelerating curve, or rises 3% of the window
// when it fills it, and leaves on the emphasised accelerating one, while the
// scrim fades on the standard curve. Web only animates in, since React Aria
// keeps a closing surface mounted only while a CSS animation runs; here the
// dialog stays mounted until its exit has run. Under reduced motion the
// panel appears and leaves at once, and the scrim still fades, which is what
// says the dialog came and went.
//
// **A press on the scrim closes it**, unless `isDismissable` is false, and
// Android's back gesture and VoiceOver's escape gesture close it, unless
// `isKeyboardDismissDisabled`, the prop that keeps Escape from closing it on
// web, which is the key React Native Web's `Modal` hands the same handler.
// A button inside `Dialog` and outside its content opens it, and one given
// `slot="close"` inside the content closes it, through src/button's
// slots.ts.
//
// **Focus moves into the dialog and back.** On iOS and Android the screen
// reader is sent to the headline once the dialog shows, and back to the
// button that opened it once it has gone. React Native Web's `Modal` traps
// focus and restores it itself, and is the dialog element there, so on web it
// takes the dialog's name and the panel takes no role of its own. That
// `Modal` sets its role itself, so an alert dialog is announced as a dialog
// in the web Storybook; kanso-ui, the library for web apps, keeps the role.

// The panel's width bounds, the page's, and how far it travels as it
// arrives: it scales up from 90% as the basic dialog, or rises 3% of the
// window as the full-screen one, as web's keyframes have it.
const MIN_WIDTH = 280
const MAX_WIDTH = 560
const SCALE_FROM = 0.9
const RISE_FROM = 0.03

const NO_PARTS: Readonly<Record<DialogPart, number>> = {
  footer: 0,
  header: 0,
  title: 0,
}

// A letter or a digit at the end of a line, and at the start of one.
const WORD_END = /[\p{L}\p{N}]$/u
const WORD_START = /^[\p{L}\p{N}]/u

const stylesOf = themedStyles(
  ({ colors, radii, shadows, sizing, spacing }: ResolvedTheme) =>
    StyleSheet.create({
      // The page's 24dp between the body and the actions, and 8dp between
      // the buttons. Actions that do not fit on one row wrap onto another,
      // still at the trailing edge.
      actions: {
        alignItems: 'center',
        flexDirection: 'row',
        flexShrink: 0,
        flexWrap: 'wrap',
        gap: spacing.sm,
        justifyContent: 'flex-end',
        padding: spacing.xl,
      },
      // Full screen, in a dialog with no header to take them, or whose header
      // would break the headline inside a word beside them, the actions are a
      // bottom action bar: 56dp at least, over a divider, so an action whose
      // label wraps grows the bar rather than meeting the divider.
      actionsFull: {
        borderTopColor: colors.outlineVariant,
        borderTopWidth: 1,
        minHeight: sizing.rowSm,
        paddingVertical: spacing.xs,
      },
      // The actions full screen, drawn at the header's trailing end after the
      // headline, 8dp apart as in the basic dialog, and never narrower than
      // they are, since the headline is the part of that row that gives way,
      // short of breaking inside a word, where the actions leave the header
      // for the bottom bar. The header's own padding is their inset from the
      // container's edge.
      actionsInHeader: {
        alignItems: 'center',
        flexDirection: 'row',
        flexShrink: 0,
        gap: spacing.sm,
      },
      // The text a body is handed as a string, in the page's body medium on
      // on-surface variant, which is what web's body sets for its text.
      bodyText: {
        color: colors.onSurfaceVariant,
      },
      // Both dialogs' container, whose corner, where it has one, clips the
      // body's scroll.
      container: {
        backgroundColor: colors.surfaceContainerHigh,
        overflow: 'hidden',
      },
      // The basic dialog's container, centred over the scrim and only as
      // tall as the room the scrim's padding leaves, so the body scrolls
      // rather than running off the screen.
      containerBasic: {
        borderRadius: radii.xl,
        boxShadow: shadows.elevation3,
        maxHeight: '100%',
        maxWidth: MAX_WIDTH,
        minWidth: MIN_WIDTH,
        width: '100%',
      },
      // Full screen, the container fills the window with square corners, and
      // its fill runs on under the safe area its content keeps out of.
      containerFull: {
        flex: 1,
      },
      // The page's 24dp above the headline and 16dp between it and the body,
      // with the headline beside whatever else the header holds, a close
      // button for one.
      header: {
        alignItems: 'center',
        flexDirection: 'row',
        flexShrink: 0,
        gap: spacing.md,
        justifyContent: 'space-between',
        paddingBottom: spacing.lg,
        paddingHorizontal: spacing.xl,
        paddingTop: spacing.xl,
      },
      // Full screen, the header is the page's own 56dp bar, at least, under
      // a divider.
      headerFull: {
        borderBottomColor: colors.outlineVariant,
        borderBottomWidth: 1,
        minHeight: sizing.rowSm,
        paddingBottom: spacing.xs,
        paddingTop: spacing.xs,
      },
      // The scrim centres the container, which is what makes the dialog a
      // dialog rather than a sheet, 24dp inside the safe area, or above the
      // keyboard while one is up. Full screen it has no room to give. It
      // takes no touches itself, so a press around the container reaches the
      // scrim under it.
      layout: {
        alignItems: 'center',
        bottom: 0,
        justifyContent: 'center',
        left: 0,
        pointerEvents: 'box-none',
        position: 'absolute',
        right: 0,
        top: 0,
      },
      layoutFull: {
        alignItems: 'stretch',
        padding: 0,
      },
      // The header while its headline is measured beside the actions: laid
      // out, and not yet drawn.
      measuring: {
        opacity: 0,
      },
      // The headline gives way to whatever shares its row.
      title: {
        color: colors.onSurface,
        flexShrink: 1,
      },
      // Full screen it takes the room between the close button and the
      // actions, so its text starts beside the close button and the actions
      // sit at the trailing end.
      titleFull: {
        flexGrow: 1,
      },
    }),
)

// What the content's parts read: which of the two dialogs is drawn, which
// parts are there, and the headline's name and node.
type DialogLayout = {
  readonly basic: boolean
  /**
   * Whether the full-screen header would break the headline inside a word
   * beside the actions, for the window, the text size and the headline it
   * was measured at.
   */
  readonly crowded: boolean
  /** Whether the header is laid out unseen while its headline is measured. */
  readonly measuring: boolean
  /** Takes the lines the headline was laid out in. */
  readonly onHeadlineLines: (event: TextLayoutEvent) => void
  readonly parts: Readonly<Record<DialogPart, number>>
  readonly register: (part: DialogPart) => () => void
  /** Hands the header the footer's actions, to draw full screen. */
  readonly setActions: (actions: ReactNode) => void
  /** Keeps the headline's text, which names the dialog. */
  readonly setName: (name: string | undefined) => void
  readonly setTitle: (node: HostInstance | null) => void
  readonly titleId: string
}

type DialogPart = 'footer' | 'header' | 'title'

/**
 * Whether the headline fits beside the actions without breaking inside a
 * word, and what it was measured at.
 */
type HeadlineFit = {
  readonly fits: boolean
  readonly fontScale: number
  readonly name: string | undefined
  readonly width: number
}

// The footer's actions, while the full-screen header draws them: apart from
// the layout, so the footer handing them over is not drawn again for it.
const DialogActionsContext = createContext<ReactNode>(null)
const DialogLayoutContext = createContext<DialogLayout | null>(null)
const DialogTriggerContext = createContext<ModalTrigger | null>(null)

type DialogBodyProps = ScrollViewProps & {
  readonly ref?: Ref<ComponentRef<typeof ScrollView>>
}

type DialogContentProps = DialogOpenProps &
  Omit<ViewProps, 'children' | 'role' | 'style'> & {
    readonly children?: ReactNode
    /**
     * Whether a press on the scrim, outside the container, closes the
     * dialog. Android's back gesture is `isKeyboardDismissDisabled`'s, and
     * this says nothing about it, so a dialog that has to be answered from
     * one of its actions turns off both.
     * @default true
     */
    readonly isDismissable?: boolean
    /**
     * Keeps Android's back gesture, VoiceOver's escape gesture, and Escape on
     * web, from closing the dialog.
     * @default false
     */
    readonly isKeyboardDismissDisabled?: boolean
    readonly ref?: Ref<ComponentRef<typeof View>>
    /**
     * `alertdialog` for a dialog interrupting with something that has to be
     * answered before the app carries on. It also keeps the dialog the basic
     * one in a compact window, centred and sized to its content, where a
     * dialog of the default role fills the window.
     * @default 'dialog'
     */
    readonly role?: 'alertdialog' | 'dialog'
    readonly style?: StyleProp<ViewStyle>
  }

type DialogOpenProps = ModalOpenProps & {
  /** Whether the dialog starts open, when it keeps its own state. */
  readonly defaultOpen?: boolean
  /** Whether the dialog is open, when the call site holds the state. */
  readonly isOpen?: boolean
  /** Called with the new state as the dialog opens or closes. */
  readonly onOpenChange?: (isOpen: boolean) => void
}

type DialogPartProps = ViewProps & {
  readonly ref?: Ref<ComponentRef<typeof View>>
}

type DialogProps = DialogOpenProps & {
  /** The button that opens the dialog, and `Dialog.Content`. */
  readonly children?: ReactNode
}

type DialogTitleProps = Omit<TextProps, 'role'> & {
  readonly ref?: Ref<HostInstance>
}

// Whether the footer's actions are drawn in the header: full screen, in a
// dialog with a header with room for them beside the headline.
function actionsInHeader({ basic, crowded, parts }: DialogLayout) {
  return !basic && parts.header > 0 && !crowded
}

// The room a focus ring needs outside its control: the widest one the
// library draws, Kanso's search pill's, is 2dp wide at an offset of 2dp. The
// body scrolls, so it clips whatever reaches past its padding, and a focused
// field first in a body under a header had the top of its ring cut off. The
// body keeps this much padding at an end another part carries, and in a
// basic dialog takes the same back as a negative margin, so nothing moves.
// Full screen, the header and the action bar are painted bars the body's
// scrolled content would run over, so there the body keeps the room inside
// its own height. A literal, since it is the ring's own geometry and no
// theme's.
const RING_ROOM = 4

// The body's margin: pulled into the header's and the footer's padding by
// `RING_ROOM` where those carry its end in a basic dialog.
function bodyMarginOf(layout: DialogLayout): ViewStyle {
  const { basic, parts } = layout

  return {
    marginBottom:
      basic && parts.footer > 0 && !actionsInHeader(layout) ? -RING_ROOM : 0,
    marginTop: basic && parts.header > 0 ? -RING_ROOM : 0,
  }
}

// The body's padding. The page's 24dp all round is spent by whichever part
// is at each end, so the body takes the top of it when no header is there
// and the bottom when no footer is below it. Full screen, it keeps 24dp
// under the header's divider as well, which is the content padding the page
// gives the full-screen dialog; and the footer is drawn in the header there,
// which leaves the body at the bottom end with the 24dp of it.
function bodyPaddingOf(
  layout: DialogLayout,
  spacing: ResolvedTheme['spacing'],
): ViewStyle {
  const { basic, parts } = layout

  return {
    gap: spacing.lg,
    paddingBottom:
      parts.footer > 0 && !actionsInHeader(layout) ? RING_ROOM : spacing.xl,
    paddingHorizontal: spacing.xl,
    paddingTop: basic && parts.header > 0 ? RING_ROOM : spacing.xl,
  }
}

/**
 * Whether a text was broken inside a word: a line ending in a letter or a
 * digit and the next one starting with one. A break at a space or after a
 * hyphen is between words.
 */
function breaksWord(lines: TextLayoutEvent['nativeEvent']['lines']) {
  return lines.some((line, index) => {
    const before = lines[index - 1]?.text ?? ''

    return WORD_END.test(before) && WORD_START.test(line.text)
  })
}

/**
 * A modal dialog centred over the screen, and the same dialog filling the
 * window in a compact window, the dialogs spec page's basic and full-screen
 * dialogs, paired by window size as the page pairs them. An alert dialog
 * stays the basic one at every width. Pass `isOpen` with `onOpenChange` to
 * hold the open state, or `defaultOpen` to let it keep its own.
 *
 * Full screen, the header leads with its close button and ends in the
 * footer's actions, and there is no action bar: the full-screen dialog's
 * dismissive action is its close button, and its confirming one a text
 * button at the header's trailing end. A dialog that fills a phone's window
 * therefore gives its footer the confirming action alone, as below; a Cancel
 * beside it would be drawn in the header too.
 *
 * ```tsx
 * <Dialog>
 *   <Button>Open</Button>
 *   <Dialog.Content>
 *     <Dialog.Header>
 *       <Dialog.Title>Headline</Dialog.Title>
 *       <IconButton aria-label="Close" slot="close">
 *         <CloseGlyph />
 *       </IconButton>
 *     </Dialog.Header>
 *     <Dialog.Body>Supporting text</Dialog.Body>
 *     <Dialog.Footer>
 *       <Button onPress={confirm} slot="close" variant="text">
 *         Confirm
 *       </Button>
 *     </Dialog.Footer>
 *   </Dialog.Content>
 * </Dialog>
 * ```
 *
 * Composed rather than configured by props, as web's is, since a dialog's
 * header, body and actions all take arbitrary content. A `Button`,
 * `IconButton` or `Chip` inside `Dialog` and outside its content opens it,
 * and a button given `slot="close"` anywhere inside the content closes it. A
 * dialog nothing on the screen opens leaves `Dialog` out and passes `isOpen`
 * and `onOpenChange` to `Dialog.Content` instead.
 */
function Dialog({ children, defaultOpen, isOpen, onOpenChange }: DialogProps) {
  const { context, slots } = useModalTrigger({
    defaultOpen,
    isOpen,
    onOpenChange,
  })

  return (
    <DialogTriggerContext value={context}>
      <ButtonSlotContext value={slots}>{children}</ButtonSlotContext>
    </DialogTriggerContext>
  )
}

/**
 * What the dialog shows, as a body that scrolls when its content runs past
 * the room it has. A string is drawn in the page's body medium on on-surface
 * variant; anything else draws itself. `style`, `ref` and `testID` land on
 * the `ScrollView`.
 *
 * A body its content runs past, or not yet measured, takes focus, as web's is
 * a tab stop, so a keyboard can scroll it when nothing inside it takes focus;
 * a call site's own `focusable` still wins.
 */
function DialogBody({
  children,
  contentContainerStyle,
  onContentSizeChange,
  onLayout,
  ...props
}: DialogBodyProps) {
  const layout = useLayout('Dialog.Body')
  const theme = useTheme()
  const styles = stylesOf(theme)
  const text = useTypeRole('bodyMedium')
  const { spacing } = theme
  const [content, setContent] = useState<null | number>(null)
  const [room, setRoom] = useState<null | number>(null)
  const measureContent = useCallback(
    (width: number, height: number) => {
      setContent(height)
      onContentSizeChange?.(width, height)
    },
    [onContentSizeChange],
  )
  const measureRoom = useCallback(
    (event: LayoutChangeEvent) => {
      setRoom(event.nativeEvent.layout.height)
      onLayout?.(event)
    },
    [onLayout],
  )
  // A body that has not measured both cannot tell whether its content runs
  // past its room, so it stays a keyboard stop until it can: React Native Web
  // draws the content before either measurement lands, and an overflowing
  // region that takes no focus is what axe's scrollable-region-focusable
  // fails.
  const reachable = content === null || room === null || content > room

  return (
    <ScrollView
      focusable={reachable}
      onContentSizeChange={measureContent}
      onLayout={measureRoom}
      {...props}
      contentContainerStyle={composeStyles<ViewStyle>(
        bodyPaddingOf(layout, spacing),
        contentContainerStyle,
      )}
      style={composeStyles<ViewStyle>(bodyMarginOf(layout), props.style)}
    >
      {typeof children === 'string' ? (
        <NativeText style={composeStyles<TextStyle>(text, styles.bodyText)}>
          {children}
        </NativeText>
      ) : (
        children
      )}
    </ScrollView>
  )
}

/**
 * The dialog itself, and the scrim behind it. Everything the dialog shows
 * goes in here; the button that opens it stays outside it.
 *
 * Inside `Dialog`, the open state is the trigger's. On its own it is this
 * part's: `isOpen` with `onOpenChange` holds it, and a `slot="close"`
 * button, the scrim and the back gesture all report through `onOpenChange`.
 * `style`, `ref` and `testID` land on the container.
 */
function DialogContent({
  children,
  defaultOpen,
  isDismissable = true,
  isKeyboardDismissDisabled = false,
  isOpen,
  onOpenChange,
  role = 'dialog',
  style,
  ...props
}: DialogContentProps) {
  const outer = use(DialogTriggerContext)
  const { close, present, setPresent, slots, state } = useModalState(outer, {
    defaultOpen,
    isOpen,
    onOpenChange,
  })
  const theme = useTheme()
  const styles = stylesOf(theme)
  const insets = use(SafeAreaInsetsContext) ?? NO_INSETS
  const sizeClass = useWindowSizeClass()
  const basic = role === 'alertdialog' || sizeClass !== 'compact'
  const titleId = useId()
  const [parts, setParts] = useState(NO_PARTS)
  const [register] = useState(() => registerOf(setParts))
  const [title, setTitle] = useState<HostInstance | null>(null)
  const [name, setName] = useState<string | undefined>(undefined)
  const [actions, setActions] = useState<ReactNode>(null)
  const { fontScale, width } = useWindowDimensions()
  const [fit, setFit] = useState<HeadlineFit | null>(null)
  const measured =
    fit?.fontScale === fontScale && fit.width === width && fit.name === name
  // Full screen on iOS and Android, a header holding the headline and the
  // actions is measured before it is drawn.
  const measures =
    !basic &&
    Platform.OS !== 'web' &&
    parts.footer > 0 &&
    parts.header > 0 &&
    parts.title > 0
  const crowded = measures && measured && !fit.fits
  // Only the lines laid out beside the actions decide, and only once for
  // what they were measured at, so the headline growing into the room the
  // actions leave does not bring them back.
  const onHeadlineLines = useCallback(
    (event: TextLayoutEvent) => {
      if (measures && !measured && actions !== null) {
        setFit({
          fits: !breaksWord(event.nativeEvent.lines),
          fontScale,
          name,
          width,
        })
      }
    },
    [actions, fontScale, measured, measures, name, width],
  )
  const motion = useDialogMotion(state.isOpen, present, setPresent, basic)
  const keyboard = useKeyboardInset(present)
  const layout = useMemo<DialogLayout>(
    () => ({
      basic,
      crowded,
      measuring: measures && !measured,
      onHeadlineLines,
      parts,
      register,
      setActions,
      setName,
      setTitle,
      titleId,
    }),
    [
      basic,
      crowded,
      measured,
      measures,
      onHeadlineLines,
      parts,
      register,
      titleId,
    ],
  )

  if (!present) {
    return null
  }

  const labelledBy = parts.title > 0 ? titleId : undefined

  return (
    <ModalWindow
      isKeyboardDismissDisabled={isKeyboardDismissDisabled}
      labelledBy={labelledBy}
      onClose={close}
      onScrimPress={isDismissable && state.isOpen ? close : undefined}
      scrim={motion.scrim}
      title={title}
    >
      <View
        style={composeStyles<ViewStyle>(
          styles.layout,
          basic
            ? insetsOf({
                ...roomOf(insets, theme.spacing.xl),
                bottom: Math.max(insets.bottom, keyboard) + theme.spacing.xl,
              })
            : styles.layoutFull,
        )}
      >
        <Animated.View
          {...panelRoleOf(role, labelledBy, name)}
          onAccessibilityEscape={isKeyboardDismissDisabled ? undefined : close}
          {...props}
          style={composeStyles<AnimatedStyle<ViewStyle>>(
            styles.container,
            basic ? styles.containerBasic : styles.containerFull,
            basic
              ? undefined
              : {
                  ...insetsOf(insets),
                  paddingBottom: Math.max(insets.bottom, keyboard),
                },
            motion.panel,
            style,
          )}
        >
          <DialogLayoutContext value={layout}>
            <DialogActionsContext value={actions}>
              <ButtonSlotContext value={slots}>{children}</ButtonSlotContext>
            </DialogActionsContext>
          </DialogLayoutContext>
        </Animated.View>
      </View>
    </ModalWindow>
  )
}

/**
 * The dialog's actions, at the trailing edge and wrapping onto another row
 * when they do not fit on one. Full screen they are drawn at the trailing end
 * of `Dialog.Header`, where the page's full-screen dialog has its confirming
 * action; in a dialog with no header, or on iOS and Android where they would
 * break the headline inside a word, they are a bottom action bar instead.
 * `style`, `ref` and `testID` land on its view, wherever it is drawn.
 */
function DialogFooter({ style, ...props }: DialogPartProps) {
  const layout = useLayout('Dialog.Footer')
  const styles = stylesOf(useTheme())
  const { basic, register, setActions } = layout
  const inHeader = actionsInHeader(layout)
  const footer = useMemo(
    () => (
      <View
        {...props}
        style={composeStyles<ViewStyle>(
          inHeader ? styles.actionsInHeader : styles.actions,
          basic || inHeader ? undefined : styles.actionsFull,
          style,
        )}
      />
    ),
    [basic, inHeader, props, style, styles],
  )

  useLayoutEffect(() => register('footer'), [register])
  // Handed to the header before paint, so the actions never draw a frame in
  // the place they leave.
  useLayoutEffect(() => {
    if (!inHeader) {
      return undefined
    }
    setActions(footer)
    return () => {
      setActions(null)
    }
  }, [footer, inHeader, setActions])

  return inHeader ? null : footer
}

/**
 * The dialog's header: its `Dialog.Title`, and anything beside it, such as a
 * close button. Full screen it is the page's header bar, leading with what it
 * holds besides the title and ending in the footer's actions. `style`, `ref`
 * and `testID` land on its view.
 */
function DialogHeader({ children, style, ...props }: DialogPartProps) {
  const layout = useLayout('Dialog.Header')
  const actions = use(DialogActionsContext)
  const styles = stylesOf(useTheme())
  const { register } = layout
  // Keyed by where the call site wrote them in both dialogs, so crossing the
  // breakpoint moves them rather than drawing them again.
  const parts = Children.toArray(children)

  useLayoutEffect(() => register('header'), [register])

  return (
    <View
      {...props}
      style={composeStyles<ViewStyle>(
        styles.header,
        layout.basic ? undefined : styles.headerFull,
        layout.measuring ? styles.measuring : undefined,
        style,
      )}
    >
      {layout.basic
        ? parts
        : [
            ...parts.filter((part) => !isTitle(part)),
            ...parts.filter((part) => isTitle(part)),
          ]}
      {layout.basic ? null : actions}
    </View>
  )
}

/**
 * Names the dialog: the container is labelled by it, and a screen reader is
 * sent to it once the dialog shows. In headline small as the basic dialog,
 * and title large as the full-screen one, where it shares a 56dp bar.
 * `style`, `ref` and `testID` land on React Native's own Text.
 */
function DialogTitle({ onTextLayout, ref, style, ...props }: DialogTitleProps) {
  const layout = useLayout('Dialog.Title')
  const styles = stylesOf(useTheme())
  const role = useTypeRole(layout.basic ? 'headlineSmall' : 'titleLarge')
  const { onHeadlineLines, register, setName, setTitle } = layout

  useLayoutEffect(() => register('title'), [register])
  useTitleName(setName, props.children)

  return (
    <NativeText
      {...props}
      nativeID={layout.titleId}
      onTextLayout={linesThen(onTextLayout, onHeadlineLines)}
      ref={refsOf(setTitle, ref)}
      role="heading"
      style={composeStyles<TextStyle>(
        role,
        styles.title,
        layout.basic ? undefined : styles.titleFull,
        style,
      )}
    />
  )
}

// Whether a header's child is its headline, which the full-screen header
// draws after the rest.
function isTitle(part: ReactNode) {
  return isValidElement(part) && part.type === DialogTitle
}

/**
 * The headline's text layout handler: the call site's own, then the
 * content's. Built by a call rather than written inline at the prop, which
 * is what react-perf's no-new-function-as-prop is after.
 */
function linesThen(
  onTextLayout: TextProps['onTextLayout'],
  then: DialogLayout['onHeadlineLines'],
) {
  return (event: TextLayoutEvent) => {
    onTextLayout?.(event)
    then(event)
  }
}

/**
 * The scrim's and the panel's motion, and the timer that unmounts the dialog
 * once its exit has run. The panel arrives over the medium duration on the
 * emphasised decelerating curve and leaves over the short one on the
 * accelerating curve, and the scrim fades over the short one on the standard
 * curve, both ways. Under reduced motion the panel arrives and leaves at once.
 */
function useDialogMotion(
  isOpen: boolean,
  present: boolean,
  setPresent: (present: boolean) => void,
  basic: boolean,
) {
  const { motion } = useTheme()
  const reduceMotion = useReducedMotion()
  const { height } = useWindowDimensions()
  const panel = useSharedValue(0)
  const scrim = useSharedValue(0)

  useEffect(() => {
    const fade = {
      duration: motion.durationShort2,
      easing: Easing.bezier(...motion.easingStandard),
    }

    if (isOpen) {
      scrim.set(withTiming(1, fade))
      panel.set(
        reduceMotion
          ? 1
          : withTiming(1, {
              duration: motion.durationMedium1,
              easing: Easing.bezier(...motion.easingEmphasizedDecelerate),
            }),
      )
      return undefined
    }

    if (!present) {
      return undefined
    }

    scrim.set(withTiming(0, fade))
    panel.set(
      reduceMotion
        ? 0
        : withTiming(0, {
            duration: motion.durationShort3,
            easing: Easing.bezier(...motion.easingEmphasizedAccelerate),
          }),
    )
    const timer = setTimeout(
      () => {
        setPresent(false)
      },
      reduceMotion
        ? motion.durationShort2
        : Math.max(motion.durationShort2, motion.durationShort3),
    )

    return () => {
      clearTimeout(timer)
    }
  }, [isOpen, motion, panel, present, reduceMotion, scrim, setPresent])

  return {
    panel: useAnimatedStyle(() => {
      'worklet'
      const shown = panel.get()

      return basic
        ? {
            opacity: shown,
            transform: [{ scale: SCALE_FROM + (1 - SCALE_FROM) * shown }],
          }
        : {
            opacity: shown,
            transform: [{ translateY: (1 - shown) * RISE_FROM * height }],
          }
    }),
    scrim: useAnimatedStyle(() => {
      'worklet'
      return { opacity: scrim.get() }
    }),
  }
}

function useLayout(part: string) {
  const layout = use(DialogLayoutContext)

  if (layout === null) {
    throw new Error(`${part} is drawn inside Dialog.Content.`)
  }

  return layout
}

Dialog.Body = DialogBody
Dialog.Content = DialogContent
Dialog.Footer = DialogFooter
Dialog.Header = DialogHeader
Dialog.Title = DialogTitle

export {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
}
export type {
  DialogBodyProps,
  DialogContentProps,
  DialogPartProps,
  DialogProps,
  DialogTitleProps,
}
