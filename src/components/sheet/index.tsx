import type { ComponentRef, ReactNode, Ref } from 'react'
import type {
  HostInstance,
  LayoutChangeEvent,
  ScrollViewProps,
  StyleProp,
  TextProps,
  TextStyle,
  ViewProps,
  ViewStyle,
} from 'react-native'
import type { GestureType } from 'react-native-gesture-handler'
import type { AnimatedStyle, SharedValue } from 'react-native-reanimated'
import type { EdgeInsets } from 'react-native-safe-area-context'

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react'
import {
  I18nManager,
  Text as NativeText,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native'
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from 'react-native-gesture-handler'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { SafeAreaInsetsContext } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'

import type { ButtonSlots } from '../../button/slots'
import type { ModalOpenProps, ModalTrigger } from '../../modal'
import type { ResolvedTheme } from '../../theme/scope'

import { ButtonSlotContext } from '../../button/slots'
import { useForcedColors } from '../../field/contrast'
import { Ground } from '../../ground'
import { useWindowSizeClass } from '../../hooks/useWindowSizeClass'
import { useMessages } from '../../i18n/provider'
import {
  insetsOf,
  ModalWindow,
  NO_INSETS,
  panelRoleOf,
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
import { usePressFeedback } from '../../press'
import { refsOf } from '../../ref'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { useTypeRole } from '../../typography/roles'

// Kanso's Sheet, as kanso-ui's draws it: a short task over the screen, which
// is a bottom sheet in a compact window, below 600dp, and a side sheet from
// the medium window up. Both are Kanso's `surface` with `shadow-3`, over the
// scrim. The bottom sheet spans the window, with Kanso's 28dp corner on its
// top two corners and 20dp at its sides, takes only the height it needs, and
// stops 72dp short of the window's top, so a long body scrolls. The side
// sheet is 360dp wide, never wider than the window less 32dp, and as tall as
// the window, along the end edge, with the 28dp corner on its two start
// corners and 24dp all round, and turns over with the layout under
// right-to-left.
//
// Inside, Kanso's parts sit 16dp apart with no hairlines between them: the
// handle, a 36 by 4dp bar in `outline` 10dp below the bottom sheet's top
// edge; the title row, the title in the voice face at `t-section` beside a
// Close icon button, 8dp apart, 16dp under the handle or 24dp under the side
// sheet's top edge; the body; and the actions, each spanning the row, so
// Kanso's one main action does, with a second stacked 8dp below it, and 24dp
// under the last.
//
// **The bottom sheet drags**, which web's does not: Kanso's page has it
// follow the finger and close when let go past half its height, and web
// records leaving it out as a departure that native need not repeat. A sheet
// taller than half the window opens at half its height, as Android's modal
// bottom sheet does, and is dragged up to the whole of it and back; one no
// taller opens whole. `initialHeight="whole"` opens one with two heights at
// the higher, as web's sheet always opens, for a sheet whose actions are what
// it is opened for, such as a form's save; the handle and the drag still take
// it down to half from there. Let go, it settles on the nearest of those
// heights, or one height on in the direction of a fling, and below the lowest
// it goes, unless `isDismissable` is false, which holds it at the lowest. The
// drag is Gesture Handler's pan, through the builder API both its 2.x and its
// 3 export. While the sheet is at half height its body does not scroll, so a
// drag on it raises the sheet; once whole, a body with more than it can show
// scrolls, and the sheet is dragged by the handle, header and actions. At
// half height the actions are below the fold, where the drag brings them.
//
// **The handle is a control where the sheet has two heights**, as Android's
// drag handle is: a press moves the sheet to the other one, and it says which
// it is at as expanded or collapsed. It takes Kanso's state layers and focus
// ring over a 48dp target, and is named "Drag handle" in the `I18nProvider`'s
// locale, or the device's outside one, unless `aria-label` says otherwise. A
// sheet with one height has nothing for it to do, and draws it as web does,
// as a mark the screen reader skips. The side sheet draws no handle.
//
// **A drag is never the only way to close it** (WCAG 2.5.7): Close, the
// scrim, Escape on the web and Android's back gesture close it too.
//
// **It is drawn in a React Native `Modal`**, through src/modal, as `Dialog`
// is, so it keeps the `ThemeScope` around it, hosts its own overlays, and
// takes its scrim, its back gesture and its focus handling from there. The
// sheet's own panel is a Gesture Handler root, which Android needs for a
// gesture inside a `Modal`'s window.
//
// **It animates out as well as in**: it slides in from its edge over Kanso's
// medium duration on its entering curve and leaves over the short one on the
// accelerating curve, while the scrim fades on the standard one. Web only
// animates in, since React Aria keeps a closing surface mounted only while a
// CSS animation runs. The side sheet fades as it travels, as web's does; the
// bottom sheet does not, since its position is also the drag's. Under
// reduced motion it does not travel and fades in and out instead, as Kanso's
// page asks.
//
// **Focus moves into it and back.** On the web, keyboard focus goes to the
// first control in the body, or else the first in the footer that is not
// destructive, as long as it is on screen: a collapsed bottom sheet passes
// over a control below its fold and focuses its handle instead, which WCAG
// 2.4.11 asks. src/modal's initial-focus.ts sets the rules out. On iOS and
// Android the screen reader is sent to the title once the sheet shows, which
// is at its top and on screen at either height, and back to the button that
// opened it once it has gone.
//
// **Its content sits inside the safe area** while its fill runs on under it:
// the bottom sheet's above the home indicator and inside the side insets of a
// phone held sideways, and the side sheet's under the status bar and over the
// home indicator, inside the inset on its own edge.
//
// **Its content stays above the software keyboard.** While one is up the
// sheet pads its bottom by as much of the screen as the keyboard covers, in
// place of the home indicator's inset, and a sheet with two heights rises
// whole, so a field focused in it is not hidden behind the keyboard. On
// Android a `Modal` reports the keyboard to React Native only through
// react-native-keyboard-controller, which src/overlay/keyboard.ts reads where
// the app installs it.

// The side sheet's width, Kanso's, never wider than the window less 32dp.
const SIDE_WIDTH = 360

// The bottom sheet's top margin once whole, 72dp, web's.
const TOP_MARGIN = 72

// How much of the window a sheet with two heights shows at the lower one.
const PARTIAL = 0.5

// How far a press travels before it is a drag, so a tap on the sheet's
// content stays a tap.
const DRAG_SLOP = 8

// A release faster than this, in dp a second, is a fling, which moves the
// sheet one height on rather than to the nearest. Android's bottom sheet
// takes the same speed as the one that hides it.
const FLING = 500

// Kanso's handle, `k-sheet__handle`: a 36 by 4dp bar with 2dp corners, 10dp
// below the bottom sheet's top edge. Where the sheet has two heights it is a
// button around the bar at Kanso's 48dp target, with the bar at its centre.
// Literals, as web's are: the handle's geometry is Kanso's own and no
// theme's.
const BAR_WIDTH = 36
const BAR_HEIGHT = 4
const BAR_CORNER = 2
const BAR_TOP = 10
const HANDLE_TARGET = 48

// The room a focus ring needs outside its control, as Dialog.Body keeps it.
const RING_ROOM = 4

// The handle button's focus ring, drawn inside its edge, since the panel
// clips what lies past its own top edge and the button starts there.
const INSET_RING = { outlineOffset: -2 } as const

// The panel on the web, which focus can be placed on when nothing in it takes
// focus, though Tab never stops there.
const PANEL_WEB = { tabIndex: -1 } as const

const stylesOf = themedStyles(
  ({ colors, radii, shadows, spacing }: ResolvedTheme) =>
    StyleSheet.create({
      // The handle's bar, in `outline`, which holds 3:1 against the surface
      // as a boundary does.
      bar: {
        backgroundColor: colors.outline,
        borderRadius: BAR_CORNER,
        height: BAR_HEIGHT,
        width: BAR_WIDTH,
      },
      // The text a body is handed as a string, in Kanso's `t-body` on
      // `ink-muted`, as a sheet's field labels and supporting lines are.
      bodyText: {
        color: colors.inkMuted,
      },
      // Both sheets' container: Kanso's `surface` with `shadow-3`, whose
      // corners clip the body's scroll.
      container: {
        backgroundColor: colors.kansoSurface,
        boxShadow: shadows.kanso3,
        overflow: 'hidden',
      },
      // The bottom sheet's container: the window's width, with Kanso's 28dp
      // corner along its top.
      containerBottom: {
        borderTopLeftRadius: radii.kanso3xl,
        borderTopRightRadius: radii.kanso3xl,
        width: '100%',
      },
      // The side sheet's container, as tall as the window and rounded with
      // the same 28dp on the corners that face the screen it covers.
      containerSide: {
        borderBottomStartRadius: radii.kanso3xl,
        borderTopStartRadius: radii.kanso3xl,
        flex: 1,
      },
      // Kanso's one main action spans the row. More than one stack 8dp apart,
      // each spanning it too, rather than sharing a row, 24dp above the
      // panel's bottom edge, as web's do.
      footer: {
        alignItems: 'stretch',
        flexDirection: 'column',
        flexShrink: 0,
        gap: spacing.kansoSm,
        paddingBottom: spacing.kanso2xl,
        paddingTop: 0,
      },
      // The bottom sheet's top edge under forced colours on the web, where
      // the fill and the shadow are painted over: a border on the edge that
      // faces the content. The mode recolours it, as web's `CanvasText`.
      forcedBottom: {
        borderTopColor: colors.ink,
        borderTopWidth: 1,
      },
      forcedSide: {
        borderStartColor: colors.ink,
        borderStartWidth: 1,
      },
      // The decorative handle: the bar 10dp below the top edge, centred.
      handle: {
        alignItems: 'center',
        alignSelf: 'center',
        flexShrink: 0,
        paddingTop: BAR_TOP,
      },
      // The handle of a sheet with two heights: a 48dp button around the bar,
      // which takes the row's height, so the bar sits at its centre.
      handleButton: {
        alignItems: 'center',
        alignSelf: 'center',
        borderRadius: radii.kansoPill,
        flexShrink: 0,
        height: HANDLE_TARGET,
        justifyContent: 'center',
        width: HANDLE_TARGET,
      },
      // Kanso's title row: the title and the Close button, 8dp apart, with no
      // hairline under it.
      header: {
        alignItems: 'center',
        flexDirection: 'row',
        flexShrink: 0,
        gap: spacing.kansoSm,
        justifyContent: 'space-between',
        paddingBottom: 0,
      },
      // The panel on the web, which takes focus itself when nothing in it
      // can, and draws no ring for it: the sheet's own edge says where it is.
      panelWeb: {
        outlineStyle: 'solid',
        outlineWidth: 0,
      },
      // Where each sheet sits in the window. The panel is a Gesture Handler
      // root of its own, the size of the sheet, so a press beside it reaches
      // the scrim.
      rootBottom: {
        bottom: 0,
        left: 0,
        position: 'absolute',
        right: 0,
      },
      rootSide: {
        bottom: 0,
        end: 0,
        position: 'absolute',
        top: 0,
        width: SIDE_WIDTH,
      },
      // The task, in `ink`, in Kanso's voice face at `t-section`. It gives
      // way to whatever shares its row.
      title: {
        color: colors.ink,
        flexShrink: 1,
        minWidth: 0,
      },
    }),
)

// What the content's parts read: which sheet is drawn, whether it is at its
// whole height, the drag a scrolling body holds off, and the headline.
type SheetLayout = {
  readonly bottom: boolean
  readonly expanded: boolean
  /** How many `Sheet.Footer`s are drawn, which the body's end reads. */
  readonly footers: number
  // Gesture Handler 3 deprecates its gesture builder, and this type, for hooks
  // that version 2 does not have, and the peer range admits both, so the sheet
  // keeps the builder while it does.
  // oxlint-disable-next-line typescript/no-deprecated -- see above
  readonly pan: GestureType
  /** Counts a footer in while it is drawn. */
  readonly registerFooter: () => () => void
  /** Keep the body's, the footer's and the handle's nodes, for focus. */
  readonly setBody: (node: unknown) => void
  readonly setFooter: (node: unknown) => void
  readonly setHandle: (node: unknown) => void
  /** Keeps the headline's text, which names the sheet. */
  readonly setName: (name: string | undefined) => void
  readonly setTitle: (node: HostInstance | null) => void
  readonly titleId: string
  /** What a press on the handle does, where the sheet has two heights. */
  readonly toggle: (() => void) | undefined
}

/**
 * The sheet's inset from its sides, Kanso's: 20dp on the bottom sheet, and
 * 24dp on the side sheet, which also has 24dp above its title row, where the
 * bottom sheet has 16dp under its handle.
 */
function edgesOf(bottom: boolean, spacing: ResolvedTheme['spacing']) {
  return {
    side: bottom ? spacing.kansoXl : spacing.kanso2xl,
    top: bottom ? spacing.kansoLg : spacing.kanso2xl,
  }
}

const SheetLayoutContext = createContext<null | SheetLayout>(null)
const SheetTriggerContext = createContext<ModalTrigger | null>(null)

type SheetBodyProps = ScrollViewProps & {
  readonly ref?: Ref<ComponentRef<typeof ScrollView>>
}

type SheetContentProps = Omit<ViewProps, 'children' | 'style'> &
  SheetOpenProps & {
    readonly children?: ReactNode
    /**
     * The height a bottom sheet with two heights opens at each time: `half`,
     * where its content stays in reach of a drag, or `whole`, where its
     * actions are in view from the start. A sheet with one height, and a side
     * sheet, open whole whatever this says.
     * @default 'half'
     */
    readonly initialHeight?: 'half' | 'whole'
    /**
     * Whether a press on the scrim, outside the sheet, and a swipe down past
     * its lowest height close it. Android's back gesture is
     * `isKeyboardDismissDisabled`'s, and this says nothing about it.
     * @default true
     */
    readonly isDismissable?: boolean
    /**
     * Keeps Android's back gesture, VoiceOver's escape gesture, and Escape on
     * web, from closing the sheet.
     * @default false
     */
    readonly isKeyboardDismissDisabled?: boolean
    readonly ref?: Ref<ComponentRef<typeof View>>
    readonly style?: StyleProp<ViewStyle>
  }

type SheetHandleProps = Omit<ViewProps, 'children'> & {
  readonly ref?: Ref<ComponentRef<typeof View>>
}

type SheetOpenProps = ModalOpenProps & {
  /** Whether the sheet starts open, when it keeps its own state. */
  readonly defaultOpen?: boolean
  /** Whether the sheet is open, when the call site holds the state. */
  readonly isOpen?: boolean
  /** Called with the new state as the sheet opens or closes. */
  readonly onOpenChange?: (isOpen: boolean) => void
}

type SheetPartProps = ViewProps & {
  readonly ref?: Ref<ComponentRef<typeof View>>
}

type SheetProps = SheetOpenProps & {
  /** The button that opens the sheet, and `Sheet.Content`. */
  readonly children?: ReactNode
}

type SheetTitleProps = Omit<TextProps, 'role'> & {
  readonly ref?: Ref<HostInstance>
}

// What the window draws once the sheet is open, and what it needs from the
// part that keeps the open state.
type SheetWindowProps = Omit<
  SheetContentProps,
  'defaultOpen' | 'isOpen' | 'onOpenChange'
> & {
  readonly close: () => void
  readonly isDismissable: boolean
  readonly isKeyboardDismissDisabled: boolean
  readonly isOpen: boolean
  readonly setPresent: (present: boolean) => void
  readonly slots: ButtonSlots
}

// The heights a bottom sheet rests at, as how far its panel is moved down:
// whole, at half the window where it is taller than that, and gone.
type Stops = {
  /** The lower height, where the sheet has two. */
  readonly partial: null | number
  /** Every height a release can settle on, highest first. */
  readonly settles: readonly number[]
}

/**
 * The body's margin. **It follows Dialog's rule: its clip edge is Kanso's
 * 16dp from the part beside it while its content runs past it.** It clips at
 * its own edge, so a gap kept in its padding is no gap to scrolled text,
 * which ran to the bottom of the title row. While it scrolls the gap moves out
 * to a margin, and the padding keeps a focus ring's room inside the edge. At
 * rest nothing is scrolled past the edge, and the gap stays in the padding.
 * The bottom end is the panel's edge where no footer follows, and keeps its
 * 24dp in the padding either way.
 */
function bodyMarginOf(
  layout: SheetLayout,
  spacing: ResolvedTheme['spacing'],
  scrolling: boolean,
): ViewStyle {
  return {
    marginBottom: scrolling && layout.footers > 0 ? spacing.kansoLg : 0,
    marginTop: scrolling ? spacing.kansoLg : 0,
  }
}

/**
 * The body's padding: Kanso's 16dp gap between the parts, at the sheet's
 * side inset, and the 24dp the actions would have had under them where it is
 * last in the panel. While it scrolls, the gap is its margin instead, and
 * the padding keeps a focus ring's room; see `bodyMarginOf`.
 */
function bodyPaddingOf(
  layout: SheetLayout,
  spacing: ResolvedTheme['spacing'],
  scrolling: boolean,
): ViewStyle {
  const gap = scrolling ? RING_ROOM : spacing.kansoLg

  return {
    gap: spacing.kansoLg,
    paddingBottom: layout.footers > 0 ? gap : spacing.kanso2xl,
    paddingHorizontal: edgesOf(layout.bottom, spacing).side,
    paddingTop: gap,
  }
}

// The body's ref, which hands the layout the node it scrolls.
function bodyRefOf(setBody: (node: unknown) => void) {
  return (view: ComponentRef<typeof ScrollView> | null) => {
    setBody(scrollNodeOf(view))
  }
}

// The bottom sheet's room and padding: no taller than the window less the top
// margin, or less the status bar where that is the taller, and its content
// above the home indicator, or above the keyboard while one is up, and inside
// the side insets.
function bottomBoundsOf(
  insets: EdgeInsets,
  height: number,
  keyboard: number,
): ViewStyle {
  return {
    ...insetsOf(insets),
    maxHeight: height - Math.max(TOP_MARGIN, insets.top),
    paddingBottom: Math.max(insets.bottom, keyboard),
    paddingTop: 0,
  }
}

/**
 * Where a bottom sheet let go comes to rest: one height on in the direction of
 * a fling, and the nearest height otherwise. Heights are how far the panel is
 * moved down, highest first, and the highest is always the whole sheet, 0.
 * A worklet, since the drag that asks for it runs on the UI thread.
 */
function settleOf(at: number, velocity: number, settles: readonly number[]) {
  'worklet'
  if (velocity > FLING) {
    return settles.find((stop) => stop > at) ?? settles.at(-1) ?? 0
  }

  if (velocity < -FLING) {
    return settles.findLast((stop) => stop < at) ?? 0
  }

  return settles.reduce(
    (nearest, stop) =>
      Math.abs(stop - at) < Math.abs(nearest - at) ? stop : nearest,
    0,
  )
}

/**
 * Kanso's sheet, a short task along an edge of the screen, paired by window
 * size as kanso-ui's are: a bottom sheet in a compact window, dragged between
 * heights and swiped down to go, and a side sheet along the end edge from the
 * medium window up. Pass
 * `isOpen` with `onOpenChange` to hold the open state, or `defaultOpen` to let
 * it keep its own.
 *
 * ```tsx
 * <Sheet>
 *   <Button>Open</Button>
 *   <Sheet.Content>
 *     <Sheet.Handle />
 *     <Sheet.Header>
 *       <Sheet.Title>Headline</Sheet.Title>
 *     </Sheet.Header>
 *     <Sheet.Body>Supporting text</Sheet.Body>
 *     <Sheet.Footer>
 *       <Button slot="close">Done</Button>
 *     </Sheet.Footer>
 *   </Sheet.Content>
 * </Sheet>
 * ```
 *
 * Composed rather than configured by props, as web's is. A `Button`,
 * `IconButton` or `Chip` inside `Sheet` and outside its content opens it, and
 * a button given `slot="close"` anywhere inside the content closes it. A
 * sheet nothing on the screen opens leaves `Sheet` out and passes `isOpen`
 * and `onOpenChange` to `Sheet.Content` instead.
 */
function Sheet({ children, defaultOpen, isOpen, onOpenChange }: SheetProps) {
  const { context, slots } = useModalTrigger({
    defaultOpen,
    isOpen,
    onOpenChange,
  })

  return (
    <SheetTriggerContext value={context}>
      <ButtonSlotContext value={slots}>{children}</ButtonSlotContext>
    </SheetTriggerContext>
  )
}

/**
 * What the sheet shows, as a body that scrolls when its content runs past the
 * room it has. A string is drawn in Kanso's `t-body` on `ink-muted`;
 * anything else draws itself. `style`, `ref` and `testID` land on the
 * `ScrollView`.
 *
 * A body its content runs past, or not yet measured, takes focus, as web's is
 * a tab stop, so a keyboard can scroll it when nothing inside it takes focus,
 * and draws Kanso's `focus-ring` inside its edge while it has it; a call
 * site's own `focusable` still wins. A bottom sheet's body scrolls only once
 * the sheet is at its whole height, and holds the sheet's drag off while it
 * does.
 */
function SheetBody({
  children,
  contentContainerStyle,
  onBlur,
  onContentSizeChange,
  onFocus,
  onLayout,
  scrollEnabled = true,
  ...props
}: SheetBodyProps) {
  const layout = useLayout('Sheet.Body')
  const { ring, ...focusHandlers } = useBodyRing(onFocus, onBlur)
  const bodyTexts = use(SurfaceTextsContext)
  const bodyText = useBodyText(bodyTexts)
  const theme = useTheme()
  const styles = stylesOf(theme)
  const text = useTypeRole('tBody')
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
  const scrolls = scrollEnabled && layout.expanded
  const measured = content !== null && room !== null
  const overflows = measured && content > room
  // oxlint-disable-next-line react/capitalized-calls, typescript/no-deprecated -- a builder named after its gesture, not a component; see SheetLayout
  const native = Gesture.Native()
    .enabled(scrolls && overflows)
    .blocksExternalGesture(layout.pan)

  return (
    <GestureDetector gesture={native}>
      <ScrollView
        // A keyboard stop until it can tell whether its content runs past its
        // room, as Dialog.Body says, and only then holding the drag off.
        focusable={scrolls && (!measured || overflows)}
        onContentSizeChange={measureContent}
        onLayout={measureRoom}
        {...focusHandlers}
        {...props}
        contentContainerStyle={composeStyles<ViewStyle>(
          bodyPaddingOf(layout, theme.spacing, scrolls && overflows),
          contentContainerStyle,
        )}
        ref={refsOf(bodyRefOf(layout.setBody), props.ref)}
        scrollEnabled={scrolls}
        style={composeStyles<ViewStyle>(
          bodyMarginOf(layout, theme.spacing, scrolls && overflows),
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
    </GestureDetector>
  )
}

/**
 * The sheet itself, and the scrim behind it. Everything the sheet shows goes
 * in here; the button that opens it stays outside it.
 *
 * Inside `Sheet`, the open state is the trigger's. On its own it is this
 * part's: `isOpen` with `onOpenChange` holds it, and a `slot="close"` button,
 * the scrim, the swipe and the back gesture all report through
 * `onOpenChange`. `style`, `ref` and `testID` land on the container, and
 * `testID` names the drag `<testID>-drag` for Gesture Handler's test helpers.
 */
function SheetContent({
  defaultOpen,
  isDismissable = true,
  isKeyboardDismissDisabled = false,
  isOpen,
  onOpenChange,
  ...props
}: SheetContentProps) {
  const outer = use(SheetTriggerContext)
  const { close, present, setPresent, slots, state } = useModalState(outer, {
    defaultOpen,
    isOpen,
    onOpenChange,
  })

  if (!present) {
    return null
  }

  return (
    <SheetWindow
      {...props}
      close={close}
      isDismissable={isDismissable}
      isKeyboardDismissDisabled={isKeyboardDismissDisabled}
      isOpen={state.isOpen}
      setPresent={setPresent}
      slots={slots}
    />
  )
}

/**
 * The sheet's actions, each spanning the row, so Kanso's one main action
 * does, with any other stacked 8dp below it. On a bottom sheet at half height they are below
 * the fold until the sheet is raised, so a sheet opened for them takes
 * `initialHeight="whole"` on `Sheet.Content`. `style`, `ref` and `testID`
 * land on its view.
 */
function SheetFooter({ ref, style, ...props }: SheetPartProps) {
  const layout = useLayout('Sheet.Footer')
  const theme = useTheme()
  const styles = stylesOf(theme)
  const { registerFooter } = layout

  useLayoutEffect(() => registerFooter(), [registerFooter])

  return (
    <View
      {...props}
      ref={refsOf(layout.setFooter, ref)}
      style={composeStyles<ViewStyle>(
        styles.footer,
        { paddingHorizontal: edgesOf(layout.bottom, theme.spacing).side },
        style,
      )}
    />
  )
}

/**
 * The bottom sheet's drag handle, Kanso's 36 by 4dp bar in `outline`, 10dp
 * below its top edge.
 * Where the sheet has two heights it is a button moving it to the other one,
 * named "Drag handle" in the `I18nProvider`'s locale, or the device's outside
 * one, unless `aria-label` says otherwise; elsewhere it is a mark a screen reader skips. A side sheet draws
 * none. `style`, `ref` and `testID` land on its view.
 */
function SheetHandle({
  'aria-label': label,
  ref,
  style,
  ...props
}: SheetHandleProps) {
  const layout = useLayout('Sheet.Handle')
  const theme = useTheme()
  const styles = stylesOf(theme)
  const { colors, radii } = theme
  const feedback = usePressFeedback({
    color: colors.ink,
    corners: { borderRadius: radii.kansoPill },
    kanso: true,
  })
  const { toggle } = layout
  const messages = useMessages()

  if (!layout.bottom) {
    return null
  }

  if (toggle === undefined) {
    return (
      <View
        aria-hidden
        {...props}
        ref={ref}
        style={composeStyles<ViewStyle>(styles.handle, style)}
      >
        <View style={styles.bar} />
      </View>
    )
  }

  return (
    <Pressable
      aria-expanded={layout.expanded}
      aria-label={label ?? messages.dragHandle}
      role="button"
      {...props}
      {...feedback.handlers}
      onPress={toggle}
      ref={refsOf(layout.setHandle, ref)}
      style={composeStyles<ViewStyle>(
        styles.handleButton,
        feedback.ring,
        feedback.ring === undefined ? undefined : INSET_RING,
        style,
      )}
    >
      {feedback.layer}
      <View style={styles.bar} />
    </Pressable>
  )
}

/**
 * The sheet's header: its `Sheet.Title`, and anything beside it, such as a
 * close button, 8dp apart. `style`, `ref` and `testID` land on its view.
 */
function SheetHeader({ style, ...props }: SheetPartProps) {
  const layout = useLayout('Sheet.Header')
  const theme = useTheme()
  const styles = stylesOf(theme)
  const edges = edgesOf(layout.bottom, theme.spacing)

  return (
    <View
      {...props}
      style={composeStyles<ViewStyle>(
        styles.header,
        { paddingHorizontal: edges.side, paddingTop: edges.top },
        style,
      )}
    />
  )
}

/**
 * Names the sheet: the container is labelled by it, and a screen reader is
 * sent to it once the sheet shows. In Kanso's voice face, `t-section`, in
 * `ink`.
 * `style`, `ref` and `testID` land on React Native's own Text.
 */
function SheetTitle({ ref, style, ...props }: SheetTitleProps) {
  const layout = useLayout('Sheet.Title')
  const styles = stylesOf(useTheme())
  const role = useTypeRole('tSection')

  useTitleName(layout.setName, props.children)

  return (
    <NativeText
      {...props}
      nativeID={layout.titleId}
      ref={refsOf(layout.setTitle, ref)}
      role="heading"
      style={composeStyles<TextStyle>(role, styles.title, style)}
    />
  )
}

/**
 * The open sheet, mounted from the moment it opens until its exit has run, so
 * each opening starts from its edge and at its first height.
 */
function SheetWindow({
  children,
  close,
  initialHeight = 'half',
  isDismissable,
  isKeyboardDismissDisabled,
  isOpen,
  onLayout,
  ref,
  setPresent,
  slots,
  style,
  testID,
  ...props
}: SheetWindowProps) {
  const theme = useTheme()
  const styles = stylesOf(theme)
  const insets = use(SafeAreaInsetsContext) ?? NO_INSETS
  const { height, width } = useWindowDimensions()
  const forced = useForcedColors()
  const [footers, setFooters] = useState(0)
  const [body, setBody] = useState<unknown>(null)
  const [footer, setFooter] = useState<unknown>(null)
  const [handle, setHandle] = useState<unknown>(null)
  const [panel, setPanel] = useState<HostInstance | null>(null)
  const registerFooter = useCallback(() => {
    setFooters((count) => count + 1)
    return () => {
      setFooters((count) => count - 1)
    }
  }, [])
  const bottom = useWindowSizeClass() === 'compact'
  const keyboard = useKeyboardInset()
  const titleId = useId()
  const [title, setTitle] = useState<HostInstance | null>(null)
  const [name, setName] = useState<string | undefined>(undefined)
  // The panel's height as laid out, before any drag moves it, and whether a
  // sheet with two heights is at the higher one.
  const [full, setFull] = useState<null | number>(null)
  const [expanded, setExpanded] = useState(initialHeight === 'whole')
  const stops = stopsOf(bottom, full, height, isDismissable)
  const twoHeights = stops.partial !== null
  // A sheet with two heights rises whole while the keyboard is up, so the
  // field being typed in stays on the screen.
  const rest =
    stops.partial !== null && !expanded && keyboard === 0 ? stops.partial : 0
  const motion = useSheetMotion({ bottom, full, isOpen, rest, setPresent })
  const pan = useSheetDrag({
    close,
    enabled: bottom && isOpen && stops.settles.length > 1,
    expanded,
    full,
    isDismissable,
    offset: motion.offset,
    rest,
    setExpanded,
    stops,
    testID,
  })
  const toggle = useCallback(() => {
    setExpanded((was) => !was)
  }, [])
  // A bottom sheet not yet laid out cannot tell whether it has two heights, so
  // it reads as at the height it opens at until it can. Read as whole instead,
  // a body that opens at half would scroll and hold the drag off until then,
  // and draw a scroll region its content runs past that takes no focus, since
  // the body has not measured its content yet either.
  const settled = !bottom || full !== null
  const layout = useMemo<SheetLayout>(
    () => ({
      bottom,
      expanded: (settled && !twoHeights) || expanded,
      footers,
      pan,
      registerFooter,
      setBody,
      setFooter,
      setHandle,
      setName,
      setTitle,
      titleId,
      toggle: twoHeights ? toggle : undefined,
    }),
    [
      bottom,
      expanded,
      footers,
      pan,
      registerFooter,
      settled,
      titleId,
      toggle,
      twoHeights,
    ],
  )
  // A collapsed bottom sheet shows only its top part, down to where it
  // rests, and initial focus passes over a control below it.
  const focus = useMemo(
    () => ({
      body,
      footer,
      handle,
      panel,
      ready: settled,
      role: 'dialog' as const,
      shown: full !== null && rest > 0 ? full - rest : undefined,
    }),
    [body, footer, full, handle, panel, rest, settled],
  )
  const measure = useCallback(
    (event: LayoutChangeEvent) => {
      setFull(event.nativeEvent.layout.height)
      onLayout?.(event)
    },
    [onLayout],
  )
  const labelledBy = title === null ? undefined : titleId

  return (
    <ModalWindow
      focus={focus}
      isKeyboardDismissDisabled={isKeyboardDismissDisabled}
      isOpen={isOpen}
      labelledBy={labelledBy}
      onClose={close}
      onScrimPress={isDismissable && isOpen ? close : undefined}
      panel={panel}
      part="Sheet.Content"
      scrim={motion.scrim}
      title={title}
    >
      <GestureHandlerRootView
        style={composeStyles<ViewStyle>(
          bottom ? styles.rootBottom : styles.rootSide,
          bottom
            ? undefined
            : { maxWidth: Math.max(0, width - theme.spacing.kanso3xl) },
        )}
      >
        <GestureDetector gesture={pan}>
          <Animated.View
            {...panelRoleOf('dialog', labelledBy, name)}
            onAccessibilityEscape={
              isKeyboardDismissDisabled ? undefined : close
            }
            {...(Platform.OS === 'web' ? PANEL_WEB : undefined)}
            {...props}
            onLayout={measure}
            ref={refsOf(setPanel, ref)}
            style={composeStyles<AnimatedStyle<ViewStyle>>(
              styles.container,
              bottom ? styles.containerBottom : styles.containerSide,
              forced && bottom ? styles.forcedBottom : undefined,
              forced && !bottom ? styles.forcedSide : undefined,
              Platform.OS === 'web' ? styles.panelWeb : undefined,
              bottom
                ? bottomBoundsOf(insets, height, keyboard)
                : sideInsetsOf(insets, keyboard),
              motion.panel,
              style,
            )}
            testID={testID}
          >
            <Ground fill={theme.colors.kansoSurface}>
              <SheetLayoutContext value={layout}>
                <ButtonSlotContext value={slots}>{children}</ButtonSlotContext>
              </SheetLayoutContext>
            </Ground>
          </Animated.View>
        </GestureDetector>
      </GestureHandlerRootView>
    </ModalWindow>
  )
}

// The side sheet's padding: its content under the status bar, over the home
// indicator, or over the keyboard while one is up, and inside the inset on its
// own edge. Its start edge faces the screen it covers, which has none.
function sideInsetsOf(insets: EdgeInsets, keyboard: number): ViewStyle {
  return {
    ...insetsOf(insets),
    paddingBottom: Math.max(insets.bottom, keyboard),
    paddingStart: 0,
  }
}

function stopsOf(
  bottom: boolean,
  full: null | number,
  height: number,
  isDismissable: boolean,
): Stops {
  if (!bottom || full === null) {
    return { partial: null, settles: [0] }
  }

  const lower = full - height * PARTIAL
  const partial = lower > 0 ? lower : null

  return {
    partial,
    settles: [
      0,
      ...(partial === null ? [] : [partial]),
      ...(isDismissable ? [full] : []),
    ],
  }
}

function useLayout(part: string) {
  const layout = use(SheetLayoutContext)

  if (layout === null) {
    throw new Error(`${part} is drawn inside Sheet.Content.`)
  }

  return layout
}

/**
 * The bottom sheet's drag. The panel follows the finger, no higher than its
 * whole height and no lower than gone, or than its lowest height when it may
 * not be dismissed, and once let go it settles where `settleOf` says: below
 * the lowest height it closes, and at another height it moves the sheet there.
 *
 * It runs on the UI thread, since following the finger and settling move the
 * panel's offset alone, a shared value: the panel no longer waits on the
 * JavaScript thread to move. Only closing the sheet and moving it to its
 * other height, which set React state, are handed back to the JavaScript
 * thread, through `scheduleOnRN`. The gesture is memoised over what it reads,
 * none of which a drag changes, so a drag does not rebuild it.
 */
function useSheetDrag({
  close,
  enabled,
  expanded,
  full,
  isDismissable,
  offset,
  rest,
  setExpanded,
  stops,
  testID,
}: {
  readonly close: () => void
  readonly enabled: boolean
  readonly expanded: boolean
  readonly full: null | number
  readonly isDismissable: boolean
  readonly offset: SharedValue<number>
  readonly rest: number
  readonly setExpanded: (expanded: boolean) => void
  readonly stops: Stops
  readonly testID: string | undefined
}) {
  const { motion } = useTheme()
  const reduceMotion = useReducedMotion()
  const motionMode = useReduceMotion()
  // Where the panel stood when the drag was recognised. Gesture Handler
  // measures its translation from there, past the slop.
  const origin = useSharedValue(0)
  const { partial, settles } = stops
  const { durationMedium1, easingEmphasizedDecelerate } = motion

  return useMemo(() => {
    const lowest = settles.at(-1) ?? 0
    const timing = {
      duration: durationMedium1,
      easing: Easing.bezier(...easingEmphasizedDecelerate),
      reduceMotion: motionMode,
    }

    function follow(translation: number) {
      'worklet'
      offset.set(Math.min(lowest, Math.max(0, origin.get() + translation)))
    }

    function settle(target: number) {
      'worklet'
      if (isDismissable && target === full) {
        scheduleOnRN(close)
        return
      }

      const higher = target === 0
      if (partial !== null && higher !== expanded) {
        scheduleOnRN(setExpanded, higher)
        return
      }

      offset.set(reduceMotion ? target : withTiming(target, timing))
    }

    // oxlint-disable-next-line react/capitalized-calls, typescript/no-deprecated -- a builder named after its gesture, not a component; see SheetLayout
    const pan = Gesture.Pan()
      .activeOffsetY([-DRAG_SLOP, DRAG_SLOP])
      .enabled(enabled)
      .onStart(({ translationY }) => {
        'worklet'
        origin.set(offset.get())
        follow(translationY)
      })
      .onUpdate(({ translationY }) => {
        'worklet'
        follow(translationY)
      })
      .onEnd(({ velocityY }, success) => {
        'worklet'
        settle(success ? settleOf(offset.get(), velocityY, settles) : rest)
      })

    return testID === undefined ? pan : pan.withTestId(`${testID}-drag`)
  }, [
    close,
    durationMedium1,
    easingEmphasizedDecelerate,
    enabled,
    expanded,
    full,
    isDismissable,
    motionMode,
    offset,
    origin,
    partial,
    reduceMotion,
    rest,
    setExpanded,
    settles,
    testID,
  ])
}

/**
 * The scrim's and the panel's motion, which unmounts the sheet when its
 * exit animations end. As Kanso's page has it, the sheet slides in from its
 * edge over Kanso's medium duration on its entering curve, and leaves over
 * the short duration on the accelerating one, while the scrim fades on the
 * standard curve. Under reduced motion it does not travel and fades in and
 * out instead. The bottom sheet's position is how far its panel is moved
 * down, which the drag sets too; it starts below the window and rises to its
 * height once that is measured. The side sheet's is how far it has come in
 * from its edge, which is the end edge, and so the left one under
 * right-to-left.
 */
function useSheetMotion({
  bottom,
  full,
  isOpen,
  rest,
  setPresent,
}: {
  readonly bottom: boolean
  readonly full: null | number
  readonly isOpen: boolean
  readonly rest: number
  readonly setPresent: (present: boolean) => void
}) {
  const { motion } = useTheme()
  const reduceMotion = useReducedMotion()
  const motionMode = useReduceMotion()
  const { height } = useWindowDimensions()
  const offset = useSharedValue(height)
  const shown = useSharedValue(0)
  const scrim = useSharedValue(0)
  // A translation is not mirrored under a right-to-left layout, though the
  // side sheet's edge is, so it travels the other way there.
  const direction = I18nManager.isRTL ? -1 : 1

  useEffect(() => {
    const fade = {
      duration: motion.durationShort2,
      easing: Easing.bezier(...motion.easingStandard),
      reduceMotion: motionMode,
    }
    const enter = {
      duration: motion.durationMedium2,
      easing: Easing.bezier(...motion.easingEmphasizedDecelerate),
      reduceMotion: motionMode,
    }
    const exit = {
      duration: motion.durationShort3,
      easing: Easing.bezier(...motion.easingEmphasizedAccelerate),
      reduceMotion: motionMode,
    }

    if (isOpen) {
      scrim.set(withTiming(1, fade))
      if (!bottom || reduceMotion) {
        shown.set(withTiming(1, reduceMotion ? fade : enter))
      }
      if (!bottom || full === null) {
        return undefined
      }
      // It rises from its own height below where it rests, not from the
      // bottom of the window, so it shows from the first frame.
      if (offset.get() > full) {
        offset.set(full)
      }
      offset.set(reduceMotion ? rest : withTiming(rest, enter))
      return undefined
    }

    // It leaves the tree once both the scrim's fade and its own exit end.
    const gone = whenFinished(2, () => {
      setPresent(false)
    })
    scrim.set(withTiming(0, fade, gone.onFinish))
    if (reduceMotion) {
      shown.set(withTiming(0, fade, gone.onFinish))
    } else if (bottom) {
      offset.set(withTiming(full ?? height, exit, gone.onFinish))
    } else {
      shown.set(withTiming(0, exit, gone.onFinish))
    }

    return gone.cancel
  }, [
    bottom,
    full,
    height,
    isOpen,
    motion,
    motionMode,
    offset,
    reduceMotion,
    rest,
    scrim,
    setPresent,
    shown,
  ])

  return {
    offset,
    panel: useAnimatedStyle(() => {
      'worklet'
      if (bottom) {
        return {
          opacity: reduceMotion ? shown.get() : 1,
          transform: [{ translateY: offset.get() }],
        }
      }

      const progress = shown.get()
      return {
        opacity: progress,
        transform: [
          {
            translateX: reduceMotion
              ? 0
              : (1 - progress) * SIDE_WIDTH * direction,
          },
        ],
      }
    }),
    scrim: useAnimatedStyle(() => {
      'worklet'
      return { opacity: scrim.get() }
    }),
  }
}

Sheet.Body = SheetBody
Sheet.Content = SheetContent
Sheet.Footer = SheetFooter
Sheet.Handle = SheetHandle
Sheet.Header = SheetHeader
Sheet.Title = SheetTitle

export {
  Sheet,
  SheetBody,
  SheetContent,
  SheetFooter,
  SheetHandle,
  SheetHeader,
  SheetTitle,
}
export type {
  SheetBodyProps,
  SheetContentProps,
  SheetHandleProps,
  SheetPartProps,
  SheetProps,
  SheetTitleProps,
}
