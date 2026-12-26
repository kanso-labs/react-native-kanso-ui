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
import type { EdgeInsets } from 'react-native-safe-area-context'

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
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { SafeAreaInsetsContext } from 'react-native-safe-area-context'

import type { ModalOpenProps, ModalTrigger } from '../../modal'
import type { ResolvedTheme } from '../../theme/scope'

import { ButtonSlotContext } from '../../button/slots'
import { useForcedColors } from '../../field/contrast'
import { Ground } from '../../ground'
import { useWindowSizeClass } from '../../hooks/useWindowSizeClass'
import {
  insetsOf,
  ModalWindow,
  NO_INSETS,
  panelRoleOf,
  registerOf,
  useBodyRing,
  useModalState,
  useModalTrigger,
  useTitleName,
} from '../../modal'
import {
  BodyTextContext,
  SurfaceTextsContext,
  useBodyText,
} from '../../modal/body-text'
import { scrollNodeOf } from '../../modal/initial-focus'
import { useReducedMotion, useReduceMotion, whenFinished } from '../../motion'
import { useKeyboardInset } from '../../overlay/keyboard'
import { roomOf } from '../../picker'
import { refsOf } from '../../ref'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { useTypeRole } from '../../typography/roles'

// Kanso's Dialog, as kanso-ui's draws it: one question that needs an answer
// before the person goes on. A `surface` container with Kanso's 28dp corner
// (`radius-3xl`) and its highest shadow (`shadow-3`), between 280 and 400dp
// wide, centred over the scrim 16dp inside the device's safe area, with 24dp
// of padding all round (`space-2xl`). The title is the question, in the voice
// face at 26/32 and weight 300; the body says what will happen, in
// `ink-muted` at 15/22; and the actions sit at the end of the row, 8dp apart,
// Cancel first and the confirming action last. 16dp separate the three
// (`space-lg`).
//
// The buttons are the call site's, and they are the library's Button: Cancel
// a `text` button, and the confirming action the ink one, `filled`, or
// `critical` for a destructive action, which says what it does in words, so
// it never rests on its colour alone.
//
// **Kanso keeps the full-screen dialog.** Kanso's page draws one dialog. A
// dialog of the default role keeps the full-screen form Material Design pairs
// with it in a compact window, below 600dp, as the expressive form for a task
// that needs the room, in Kanso's colours and type, as kanso-ui does: the
// `surface` fill, square corners, and a 56dp header over a `divider`
// hairline, inside the device's safe area, which leads with the close button,
// follows it with the title at `t-section`, 22/28, and ends in the confirming
// action as a text button, with no action bar below the body.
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
// **It animates out as well as in**: the scrim fades and the dialog rises
// 16dp as it fades in, over Kanso's medium duration on its entering curve,
// and leaves the same way back. Web only animates in, since React Aria keeps
// a closing surface mounted only while a CSS animation runs; here the dialog
// stays mounted until its exit has run. Under reduced motion it only fades,
// as Kanso's page asks.
//
// **A press on the scrim closes it**, unless `isDismissable` is false, and
// Android's back gesture and VoiceOver's escape gesture close it, unless
// `isKeyboardDismissDisabled`, the prop that keeps Escape from closing it on
// web, which is the key React Native Web's `Modal` hands the same handler.
// A button inside `Dialog` and outside its content opens it, and one given
// `slot="close"` inside the content closes it, through src/button's
// slots.ts.
//
// **Focus moves into the dialog and back.** On the web, keyboard focus goes
// to Cancel in an alert dialog, and to the first control in the body, then
// in the footer, in a dialog of the default role, never to a destructive
// action: a `critical` Button marks itself to the dialog, since React Native
// has no `data-critical` attribute to read. src/modal's initial-focus.ts sets
// the rules out. React Native Web's `Modal` keeps focus inside and returns it
// to the opener. On iOS and Android the screen reader is sent to the
// headline once the dialog shows, which is the start of the question and
// never an action, and back to the button that opened it once it has gone;
// React Native moves no keyboard focus by itself. On the web React Native
// Web's `Modal` is the dialog element, so it takes the dialog's name and the
// panel takes no role of its own. That `Modal` sets its role itself, so an
// alert dialog is announced as a dialog in the web Storybook; kanso-ui, the
// library for web apps, keeps the role.

// The panel's width bounds, Kanso's: up to 400dp, and at least 280.
const MIN_WIDTH = 280
const MAX_WIDTH = 400

// The title's size and line and the body's line, from Kanso's `bundle.css`
// (`k-dialog__title` and `k-dialog__body`), which no type style holds; the
// face, weight and tracking are `t-section`'s and the body's size `t-body`'s,
// so a theme that changes those reaches the dialog. Literals, as web's are.
const TITLE_SIZE = 26
const TITLE_LINE = 32
const BODY_LINE = 22

// The panel on the web, which focus can be placed on when nothing in it takes
// focus, though Tab never stops there.
const PANEL_WEB = { tabIndex: -1 } as const

const NO_PARTS: Readonly<Record<DialogPart, number>> = {
  footer: 0,
  header: 0,
  title: 0,
}

// A letter or a digit at the end of a line, and at the start of one.
const WORD_END = /[\p{L}\p{N}]$/u
const WORD_START = /^[\p{L}\p{N}]/u

const stylesOf = themedStyles(
  ({ colors, radii, shadows, sizing, spacing }: ResolvedTheme) => {
    const reach = headlineReachOf(sizing)

    return StyleSheet.create({
      // Kanso's 16dp between the body and the actions, 24dp under them, and
      // 8dp between the buttons, at the end of the row. Actions that do not
      // fit on one row wrap onto another, still at the trailing edge.
      actions: {
        alignItems: 'center',
        flexDirection: 'row',
        flexShrink: 0,
        flexWrap: 'wrap',
        gap: spacing.kansoSm,
        justifyContent: 'flex-end',
        paddingBottom: spacing.kanso2xl,
        paddingHorizontal: spacing.kanso2xl,
        paddingTop: spacing.kansoLg,
      },
      // Full screen, in a dialog with no header to take them, or whose header
      // would break the headline inside a word beside them, the actions are a
      // bottom action bar: 56dp at least, over a `divider` hairline, so an
      // action whose label wraps grows the bar rather than meeting the line.
      actionsFull: {
        borderTopColor: colors.divider,
        borderTopWidth: 1,
        minHeight: sizing.rowSm,
        paddingBottom: spacing.kansoXs,
        paddingTop: spacing.kansoXs,
      },
      // The actions full screen, drawn at the header's trailing end after the
      // headline, 8dp apart as in the centred dialog, and never narrower than
      // they are, since the headline is the part of that row that gives way,
      // short of breaking inside a word, where the actions leave the header
      // for the bottom bar. The header's own padding is their inset from the
      // container's edge.
      actionsInHeader: {
        alignItems: 'center',
        flexDirection: 'row',
        flexShrink: 0,
        gap: spacing.kansoSm,
      },
      // The text a body is handed as a string: Kanso's `k-dialog__body`, in
      // `ink-muted` at `t-body`'s 15dp on a 22dp line.
      bodyText: {
        color: colors.inkMuted,
        lineHeight: BODY_LINE,
      },
      // Both dialogs' container, whose corner, where it has one, clips the
      // body's scroll.
      container: {
        backgroundColor: colors.kansoSurface,
        overflow: 'hidden',
      },
      // The centred dialog's container: Kanso's 28dp corner and `shadow-3`,
      // between 280 and 400dp wide, and only as tall as the room the scrim's
      // padding leaves, so the body scrolls rather than running off the
      // screen.
      containerBasic: {
        borderRadius: radii.kanso3xl,
        boxShadow: shadows.kanso3,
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
      // The centred dialog's edge under forced colours on the web, where the
      // fill and the shadow are painted over and the dialog would be the
      // page's own colour over the page's own colour. The mode recolours it,
      // as web's `CanvasText` border. Full screen no edge meets the page.
      forcedEdge: {
        borderColor: colors.ink,
        borderWidth: 1,
      },
      // Kanso's 24dp above the headline and 16dp between it and the body,
      // with the headline beside whatever else the header holds, a close
      // button for one, 8dp apart.
      //
      // **The headline sets the row, not the tallest control beside it.** The
      // headline's line is 32dp where a close button is 40, so a button beside
      // it grew the row by 8 and the headline sat 28 below the top and 20
      // above the body. So the headline reaches past its line by half a
      // standard control's extra height, 4dp either side, and the header takes
      // the same off each end of its padding, as web's does: a header holding
      // only the headline measures as it would without, and one with a
      // standard button beside it measures the same, the button centred on
      // the headline's line.
      header: {
        alignItems: 'center',
        flexDirection: 'row',
        flexShrink: 0,
        gap: spacing.kansoSm,
        justifyContent: 'space-between',
        paddingBottom: spacing.kansoLg - reach,
        paddingHorizontal: spacing.kanso2xl,
        paddingTop: spacing.kanso2xl - reach,
      },
      // Full screen, the header is a 56dp bar, at least, over a `divider`
      // hairline, which already holds a standard button.
      headerFull: {
        borderBottomColor: colors.divider,
        borderBottomWidth: 1,
        minHeight: sizing.rowSm,
        paddingBottom: spacing.kansoXs,
        paddingTop: spacing.kansoXs,
      },
      // The scrim centres the container, which is what makes the dialog a
      // dialog rather than a sheet, 16dp inside the safe area, or above the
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
      // The panel on the web, which takes focus itself when nothing in it
      // can, and draws no ring for it: the dialog's own edge says where it
      // is. React Native Web's focusable view keeps the browser's ring
      // otherwise.
      panelWeb: {
        outlineStyle: 'solid',
        outlineWidth: 0,
      },
      // The question, in `ink`, at Kanso's `t-section` face and weight. It
      // gives way to whatever shares its row.
      title: {
        color: colors.ink,
        flexShrink: 1,
        minWidth: 0,
      },
      // The centred dialog's headline: `k-dialog__title`'s 26dp on a 32dp
      // line, reaching past its line by what the header takes off its
      // padding.
      titleBasic: {
        fontSize: TITLE_SIZE,
        lineHeight: TITLE_LINE,
        paddingVertical: reach,
      },
      // Full screen it takes `t-section`'s own 22/28 and the room between the
      // close button and the actions, so its text starts beside the close
      // button and the actions sit at the trailing end.
      titleFull: {
        flexGrow: 1,
      },
    })
  },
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
  /** Keeps the body's node, which initial focus reads on the web. */
  readonly setBody: (node: unknown) => void
  /** Keeps the footer's node, which initial focus reads on the web. */
  readonly setFooter: (node: unknown) => void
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
     * this says nothing about it. Kanso's page has the scrim, Escape and the
     * back gesture cancel a dialog, a destructive one included, so leave both
     * on unless the dialog cannot be cancelled at all.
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

// The room a focus ring needs outside its control: Kanso's ring is 2dp wide
// at an offset of 2dp. The body scrolls, so it clips whatever reaches past
// its padding, and a focused field first in a body under a header had the
// top of its ring cut off, so the body keeps this much padding at an end
// another part carries. A literal, since it is the ring's own geometry and no
// theme's.
const RING_ROOM = 4

/**
 * The body's margin. **Its edge moves only while its content runs past it**,
 * as web's does. The header and the footer carry Kanso's 16dp gaps, and the
 * body keeps `RING_ROOM` inside its edge at an end either carries. At rest,
 * with nothing to scroll, it takes the same back as a negative margin, so its
 * first and last lines are Kanso's 16dp from the headline's line and from the
 * actions. While it scrolls the margin goes, so the edge it clips at is 16dp
 * from either and scrolled text runs no nearer; its lines start 4dp further
 * in. Full screen the header is a bar over a hairline, and the body keeps
 * 24dp of its own under it, so only its bottom end moves.
 */
function bodyMarginOf(layout: DialogLayout, scrolling: boolean): ViewStyle {
  const { basic, parts } = layout

  if (scrolling) {
    return { marginBottom: 0, marginTop: 0 }
  }

  return {
    marginBottom: parts.footer > 0 && !actionsInHeader(layout) ? -RING_ROOM : 0,
    marginTop: basic && parts.header > 0 ? -RING_ROOM : 0,
  }
}

// The body's padding. Kanso's 24dp all round is spent by whichever part is
// at each end, so the body takes the top of it when no header is there and
// the bottom when no footer is below it, and keeps `RING_ROOM` at an end a
// part carries. Full screen, it keeps 24dp under the header's hairline as
// well, the inset its sides already have; and the footer is drawn in the
// header there, which leaves the body at the bottom end with the 24dp of it.
function bodyPaddingOf(
  layout: DialogLayout,
  spacing: ResolvedTheme['spacing'],
): ViewStyle {
  const { basic, parts } = layout

  return {
    gap: spacing.kansoLg,
    paddingBottom:
      parts.footer > 0 && !actionsInHeader(layout)
        ? RING_ROOM
        : spacing.kanso2xl,
    paddingHorizontal: spacing.kanso2xl,
    paddingTop: basic && parts.header > 0 ? RING_ROOM : spacing.kanso2xl,
  }
}

// The body's ref, which hands the layout the node it scrolls.
function bodyRefOf(setBody: (node: unknown) => void) {
  return (view: ComponentRef<typeof ScrollView> | null) => {
    setBody(scrollNodeOf(view))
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
 * Kanso's dialog, one question centred over the screen, and the same dialog
 * filling the window in a compact window, the full-screen form Material
 * Design pairs with it, as kanso-ui draws both. An alert dialog stays the
 * centred one at every width. Cancel goes first, as a `text` Button, and the
 * confirming action last, as the `filled` ink Button, or `critical` for a
 * destructive one, whose label says what it does. Pass `isOpen` with
 * `onOpenChange` to hold the open state, or `defaultOpen` to let it keep its
 * own.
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
 * the room it has. A string is drawn in Kanso's `t-body` on `ink-muted`, on
 * a 22dp line; anything else draws itself. `style`, `ref` and `testID` land on
 * the `ScrollView`.
 *
 * A body its content runs past, or not yet measured, takes focus, as web's is
 * a tab stop, so a keyboard can scroll it when nothing inside it takes focus,
 * and draws Kanso's `focus-ring` inside its edge while it has it; a call
 * site's own `focusable` still wins.
 */
function DialogBody({
  children,
  contentContainerStyle,
  onBlur,
  onContentSizeChange,
  onFocus,
  onLayout,
  ...props
}: DialogBodyProps) {
  const layout = useLayout('Dialog.Body')
  const { ring, ...focusHandlers } = useBodyRing(onFocus, onBlur)
  const bodyTexts = use(SurfaceTextsContext)
  const bodyText = useBodyText(bodyTexts)
  const theme = useTheme()
  const styles = stylesOf(theme)
  const text = useTypeRole('tBody')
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
  const scrolling = content !== null && room !== null && content > room

  return (
    <ScrollView
      focusable={reachable}
      onContentSizeChange={measureContent}
      onLayout={measureRoom}
      {...focusHandlers}
      {...props}
      contentContainerStyle={composeStyles<ViewStyle>(
        bodyPaddingOf(layout, spacing),
        contentContainerStyle,
      )}
      ref={refsOf(bodyRefOf(layout.setBody), props.ref)}
      style={composeStyles<ViewStyle>(
        bodyMarginOf(layout, scrolling),
        ring,
        props.style,
      )}
    >
      <BodyTextContext value={bodyTexts}>
        {typeof children === 'string' ? (
          <NativeText
            ref={bodyText}
            style={composeStyles<TextStyle>(text, styles.bodyText)}
          >
            {children}
          </NativeText>
        ) : (
          children
        )}
      </BodyTextContext>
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
  ref,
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
  // The window's own safe area once it has measured it, on iOS and Android,
  // and the one in context until then; see src/modal.
  const declared = use(SafeAreaInsetsContext) ?? NO_INSETS
  const [windowInsets, setWindowInsets] = useState<EdgeInsets | null>(null)
  const insets = windowInsets ?? declared
  const sizeClass = useWindowSizeClass()
  const basic = role === 'alertdialog' || sizeClass !== 'compact'
  const titleId = useId()
  const [parts, setParts] = useState(NO_PARTS)
  const [register] = useState(() => registerOf(setParts))
  const [title, setTitle] = useState<HostInstance | null>(null)
  const [name, setName] = useState<string | undefined>(undefined)
  const [actions, setActions] = useState<ReactNode>(null)
  const [body, setBody] = useState<unknown>(null)
  const [footer, setFooter] = useState<unknown>(null)
  const [panel, setPanel] = useState<HostInstance | null>(null)
  const forced = useForcedColors()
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
  const motion = useDialogMotion(state.isOpen, present, setPresent)
  const keyboard = useKeyboardInset(present)
  const focus = useMemo(
    () => ({ body, footer, handle: null, panel, ready: panel !== null, role }),
    [body, footer, panel, role],
  )
  const layout = useMemo<DialogLayout>(
    () => ({
      basic,
      crowded,
      measuring: measures && !measured,
      onHeadlineLines,
      parts,
      register,
      setActions,
      setBody,
      setFooter,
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
      focus={focus}
      isKeyboardDismissDisabled={isKeyboardDismissDisabled}
      isOpen={state.isOpen}
      labelledBy={labelledBy}
      onClose={close}
      onInsetsChange={setWindowInsets}
      onScrimPress={isDismissable && state.isOpen ? close : undefined}
      panel={panel}
      part="Dialog.Content"
      scrim={motion.scrim}
      title={title}
    >
      <View
        style={composeStyles<ViewStyle>(
          styles.layout,
          basic
            ? insetsOf({
                ...roomOf(insets, theme.spacing.kansoLg),
                bottom:
                  Math.max(insets.bottom, keyboard) + theme.spacing.kansoLg,
              })
            : styles.layoutFull,
        )}
      >
        <Animated.View
          {...panelRoleOf(role, labelledBy, name)}
          onAccessibilityEscape={isKeyboardDismissDisabled ? undefined : close}
          {...(Platform.OS === 'web' ? PANEL_WEB : undefined)}
          {...props}
          ref={refsOf(setPanel, ref)}
          style={composeStyles<AnimatedStyle<ViewStyle>>(
            styles.container,
            basic ? styles.containerBasic : styles.containerFull,
            basic && forced ? styles.forcedEdge : undefined,
            Platform.OS === 'web' ? styles.panelWeb : undefined,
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
          <Ground fill={theme.colors.kansoSurface}>
            <DialogLayoutContext value={layout}>
              <DialogActionsContext value={actions}>
                <ButtonSlotContext value={slots}>{children}</ButtonSlotContext>
              </DialogActionsContext>
            </DialogLayoutContext>
          </Ground>
        </Animated.View>
      </View>
    </ModalWindow>
  )
}

/**
 * The dialog's actions, at the trailing edge and wrapping onto another row
 * when they do not fit on one. Full screen they are drawn at the trailing end
 * of `Dialog.Header`, where the full-screen dialog has its confirming
 * action; in a dialog with no header, or on iOS and Android where they would
 * break the headline inside a word, they are a bottom action bar instead.
 * `style`, `ref` and `testID` land on its view, wherever it is drawn.
 */
function DialogFooter({ style, ...props }: DialogPartProps) {
  const layout = useLayout('Dialog.Footer')
  const styles = stylesOf(useTheme())
  const { basic, register, setActions, setFooter } = layout
  const inHeader = actionsInHeader(layout)
  const footer = useMemo(
    () => (
      <View
        {...props}
        ref={refsOf(setFooter, props.ref)}
        style={composeStyles<ViewStyle>(
          inHeader ? styles.actionsInHeader : styles.actions,
          basic || inHeader ? undefined : styles.actionsFull,
          style,
        )}
      />
    ),
    [basic, inHeader, props, setFooter, style, styles],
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
 * close button. Full screen it is the 56dp header bar, leading with what it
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
 * sent to it once the dialog shows. In Kanso's voice face, `t-section`, in
 * `ink`: at 26/32 as the centred dialog, and at `t-section`'s own 22/28 as
 * the full-screen one, where it shares a 56dp bar.
 * `style`, `ref` and `testID` land on React Native's own Text.
 */
function DialogTitle({ onTextLayout, ref, style, ...props }: DialogTitleProps) {
  const layout = useLayout('Dialog.Title')
  const styles = stylesOf(useTheme())
  const role = useTypeRole('tSection')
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
        layout.basic ? styles.titleBasic : styles.titleFull,
        style,
      )}
    />
  )
}

/**
 * How far the centred dialog's headline reaches past its 32dp line, above
 * and below: half of what that line lacks of a standard control's 40dp, 4dp
 * at the default tokens. The header takes the same off its padding.
 */
function headlineReachOf(sizing: ResolvedTheme['sizing']) {
  return Math.max(0, (sizing.kansoControlMd - TITLE_LINE) / 2)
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
 * The scrim's and the panel's motion, which unmounts the dialog when its
 * exit animations end. As Kanso's page has it, the scrim fades in and the
 * dialog rises 16dp as it fades in, over Kanso's medium duration, 300ms, on
 * its entering curve, centred or full screen alike. It leaves the same way
 * back over the short duration on the accelerating curve, which web, where
 * React Aria keeps a closing surface mounted only while a CSS animation runs,
 * does not draw. Under reduced motion the dialog does not move and only
 * fades, both ways, as Kanso's page asks.
 */
function useDialogMotion(
  isOpen: boolean,
  present: boolean,
  setPresent: (present: boolean) => void,
) {
  const { motion, spacing } = useTheme()
  const reduceMotion = useReducedMotion()
  const motionMode = useReduceMotion()
  const panel = useSharedValue(0)
  const scrim = useSharedValue(0)
  const rise = reduceMotion ? 0 : spacing.kansoLg

  useEffect(() => {
    const fade = {
      duration: motion.durationShort2,
      easing: Easing.bezier(...motion.easingStandard),
      reduceMotion: motionMode,
    }

    if (isOpen) {
      scrim.set(withTiming(1, fade))
      panel.set(
        withTiming(1, {
          duration: motion.durationMedium2,
          easing: Easing.bezier(...motion.easingEmphasizedDecelerate),
          reduceMotion: motionMode,
        }),
      )
      return undefined
    }

    if (!present) {
      return undefined
    }

    // It leaves the tree once both the scrim's fade and its own exit end.
    const gone = whenFinished(2, () => {
      setPresent(false)
    })
    scrim.set(withTiming(0, fade, gone.onFinish))
    panel.set(
      withTiming(
        0,
        {
          duration: motion.durationShort3,
          easing: Easing.bezier(...motion.easingEmphasizedAccelerate),
          reduceMotion: motionMode,
        },
        gone.onFinish,
      ),
    )

    return gone.cancel
  }, [isOpen, motion, motionMode, panel, present, scrim, setPresent])

  return {
    panel: useAnimatedStyle(() => {
      'worklet'
      const shown = panel.get()

      return {
        opacity: shown,
        transform: [{ translateY: (1 - shown) * rise }],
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
