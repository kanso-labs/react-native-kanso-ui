import type { ComponentRef, ReactNode, Ref } from 'react'
import type {
  ColorValue,
  LayoutChangeEvent,
  StyleProp,
  TextStyle,
  ViewProps,
  ViewStyle,
} from 'react-native'
import type { AnimatedStyle, SharedValue } from 'react-native-reanimated'

import { use, useCallback, useEffect, useMemo, useState } from 'react'
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native'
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
import { scheduleOnRN } from 'react-native-worklets'

import type { SwipeEntry } from '../../swipe'

import { useLatest } from '../../gesture/latest'
import { IconStyleContext } from '../../glyphs/icon-style'
import { GroundContext } from '../../ground'
import { useReducedMotion, useReduceMotion } from '../../motion'
import { usePressFeedback } from '../../press'
import { useScreenReader } from '../../screen-reader'
import { closeOthers, swipeClosed, swipeOpened, touchedRow } from '../../swipe'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { useTypeRole } from '../../typography/roles'

// A row with actions behind it, revealed by a swipe: a shortcut, on touch,
// to actions the row already offers in its own ⋮ menu. kanso-ui has no
// swipe, so this part is the app's own, and the menu is the way to the same
// actions everywhere, on the web and for a screen reader or a keyboard here.
//
// **The menu is the real control.** The revealed buttons are hidden from
// assistive technology and take no focus, and the row offers them as no
// accessibility actions either: a row that holds controls of its own, its
// checkbox and its ⋮ button, is not one element to a screen reader, and
// actions hang on one element, and the menu already lists them, in the same
// words, one stop away.
//
// **The gesture** is Gesture Handler's pan, recognised once it has moved
// `DRAG_SLOP` across; one that moves that far up or down first is left to
// the scroll view around the row, so a mostly vertical drag scrolls. The
// row follows the finger no further than its actions' width, and settles
// open once let go past half of it, or flung toward open, and closed
// otherwise, on Kanso's spring, as the Switch's handle settles, or at once
// under reduced motion. One row is open at a time: another's swipe, a touch
// anywhere else on the screen, which a scroll begins with, and a press of an
// action close it, and a tap on the open row's own content closes it rather
// than pressing the row.
//
// **What it draws:** the row slides over its actions on the ground it sits
// on, with a `divider` line at the edge it moves by. An action is a column
// the row's height, at least `ACTION_WIDTH` wide, as Kanso's canvas draws
// it, with Kanso's 24dp icon over its word in `t-label`, `ink` on
// `container`, or `on-critical` on `critical` for one that destroys. A word
// never truncates: an action grows to fit it, up to its share of the row
// less `KEEP`, then wraps between its words, and the row stands as tall as
// its tallest action needs. The start and end sides follow the writing
// direction, so right to left the end's actions come from the left.

/** An action a swipe reveals: the same one the row's ⋮ menu offers. */
type SwipeAction = {
  /** A glyph, drawn at Kanso's 24dp icon in the action's text colour. */
  readonly icon: ReactNode
  /**
   * The word under the icon, saying what the action does, the same words as
   * the menu's item: "Delete", never "OK".
   */
  readonly label: string
  /** Called on a press. The row closes as it is called. */
  readonly onAction: () => void
  /**
   * `critical` for an action that destroys something, `on-critical` on
   * `critical`; `neutral` is `ink` on `container`.
   * @default 'neutral'
   */
  readonly tone?: SwipeActionTone
}

type SwipeActionsProps = Omit<ViewProps, 'children' | 'style'> & {
  /**
   * The row, holding a ⋮ menu that offers the same actions, in the same
   * words: the swipe is a shortcut to that menu, never the only way to an
   * action.
   */
  readonly children?: ReactNode
  /**
   * Which side is open, `'start'`, `'end'` or `null`, as the row starts.
   * @default null
   */
  readonly defaultRevealed?: null | SwipeSide
  /**
   * The actions at the row's inline end, revealed by swiping toward its
   * start: right to left in a left-to-right layout. Two at most; a third and
   * later are not drawn, and say so in development.
   */
  readonly endActions?: readonly SwipeAction[]
  /**
   * Takes no swipe, and closes the row if it is open. The row itself is
   * left as it is.
   * @default false
   */
  readonly isDisabled?: boolean
  /** Called with the side that opened, or `null` as the row closes. */
  readonly onRevealedChange?: (revealed: null | SwipeSide) => void
  readonly ref?: Ref<ComponentRef<typeof View>>
  /** Which side is open, `'start'`, `'end'` or `null`, for a controlled row. */
  readonly revealed?: null | SwipeSide
  /**
   * The actions at the row's inline start, revealed by swiping toward its
   * end. Two at most.
   */
  readonly startActions?: readonly SwipeAction[]
  readonly style?: StyleProp<ViewStyle>
}

/** The fill an action is drawn in: `neutral`, or `critical` for one that destroys. */
type SwipeActionTone = 'critical' | 'neutral'

/** A side of the row, along the writing direction. */
type SwipeSide = 'end' | 'start'

// The narrowest an action is drawn, from Kanso's canvas.
const ACTION_WIDTH = 88

// How far a drag moves across before it is recognised, or up or down before
// it is left to the scroll view around the row.
const DRAG_SLOP = 10

// How fast a let-go drag has to be moving, in dp a second, to settle the way
// it was flung rather than by where it stopped.
const FLING = 500

// How much of the row its actions leave in view at most, so the row's start
// is always there to drag back.
const KEEP = 48

// The most actions drawn on a side.
const MOST = 2

const NO_ACTIONS: readonly SwipeAction[] = []

// What keeps a panel from assistive technology and its buttons out of the
// tab order: the panel is the menu's shortcut, and the menu is what those
// reach the actions through.
const HIDDEN_PANEL = {
  accessibilityElementsHidden: true,
  'aria-hidden': true,
  importantForAccessibility: 'no-hide-descendants',
} as const

// What hears a touch begin on an open row, its actions included, on its way
// up to the screen, which leaves that touch to the row's own handlers; see
// src/swipe.
const ROW_TOUCH = Platform.select<ViewProps>({
  default: { onTouchStart: touchedRow },
  web: { onPointerDown: touchedRow },
})

// Nothing to hear on a closed row: a touch on it closes any other open row.
const NO_TOUCH: ViewProps = {}

const stylesOf = themedStyles(({ colors, sizing, spacing }) =>
  StyleSheet.create({
    action: {
      alignItems: 'center',
      justifyContent: 'center',
      minWidth: ACTION_WIDTH,
      overflow: 'hidden',
      paddingHorizontal: spacing.kansoSm,
    },
    content: {
      alignItems: 'center',
      gap: spacing.kansoXs,
      paddingVertical: spacing.kansoSm,
    },
    cover: StyleSheet.absoluteFill,
    critical: { backgroundColor: colors.critical },
    edgeEnd: {
      backgroundColor: colors.divider,
      bottom: 0,
      end: -1,
      position: 'absolute',
      top: 0,
      width: 1,
    },
    edgeStart: {
      backgroundColor: colors.divider,
      bottom: 0,
      position: 'absolute',
      start: -1,
      top: 0,
      width: 1,
    },
    gestures: { flexGrow: 1 },
    icon: { height: sizing.kansoIconLg, width: sizing.kansoIconLg },
    label: { textAlign: 'center' },
    neutral: { backgroundColor: colors.container },
    panelEnd: {
      bottom: 0,
      end: 0,
      flexDirection: 'row',
      position: 'absolute',
      top: 0,
    },
    panelStart: {
      bottom: 0,
      flexDirection: 'row',
      position: 'absolute',
      start: 0,
      top: 0,
    },
    probe: { height: 0, position: 'absolute', start: 0, top: 0, width: 0 },
    root: { overflow: 'hidden' },
    slide: { flexGrow: 1, justifyContent: 'center' },
  }),
)

/** The row's measures, as its views are laid out. */
type Geometry = {
  /** The actions' width at the end, revealed by a swipe toward the start. */
  readonly end: number
  /** Whether the row lays out right to left. */
  readonly rtl: boolean
  /** The actions' width at the start. */
  readonly start: number
  /** The row's width. */
  readonly width: number
}

/** What a side's panel reports as it is laid out. */
type PanelMeasure = {
  /** The tallest of its actions' content, which the row stands at least at. */
  readonly height?: number
  /** Its width, which the row opens by. */
  readonly width?: number
}

/** A row as the open-row registry holds it, and as its swipe settles it. */
type SettlingEntry = SwipeEntry & {
  /** Opens `side`, or closes the row on `null`, controlled or not. */
  readonly settle: (side: null | SwipeSide) => void
}

/** One action, as a column the row's height. */
function ActionButton({
  action,
  index,
  maxWidth,
  onChosen,
  onHeight,
}: {
  readonly action: SwipeAction
  readonly index: number
  readonly maxWidth: number | undefined
  readonly onChosen: (action: SwipeAction) => void
  readonly onHeight: (index: number, height: number) => void
}) {
  const theme = useTheme()
  const styles = stylesOf(theme)
  const label = useTypeRole('tLabel')
  const critical = action.tone === 'critical'
  const color = critical ? theme.colors.onCritical : theme.colors.ink
  const feedback = usePressFeedback({ color, kanso: true })
  const icons = useMemo(
    () => ({ color, size: theme.sizing.kansoIconLg }),
    [color, theme.sizing.kansoIconLg],
  )
  const press = useCallback(() => {
    onChosen(action)
  }, [action, onChosen])
  const measure = useCallback(
    (event: LayoutChangeEvent) => {
      onHeight(index, event.nativeEvent.layout.height)
    },
    [index, onHeight],
  )

  return (
    <Pressable
      {...feedback.handlers}
      // Out of the tab order: `focusable` on a device, and `tabIndex` on the
      // web, where React Native Web leaves a Pressable focusable otherwise.
      focusable={false}
      onPress={press}
      style={composeStyles<ViewStyle>(
        styles.action,
        critical ? styles.critical : styles.neutral,
        maxWidth === undefined ? undefined : { maxWidth },
      )}
      tabIndex={-1}
    >
      {feedback.layer}
      <View onLayout={measure} style={styles.content}>
        <View style={styles.icon}>
          <IconStyleContext value={icons}>{action.icon}</IconStyleContext>
        </View>
        <Text style={composeStyles<TextStyle>(label, styles.label, { color })}>
          {action.label}
        </Text>
      </View>
    </Pressable>
  )
}

/**
 * A side's actions, behind the row at that side. It reports its width, which
 * the row opens by, and its tallest action's height, which the row stands at
 * least as tall as.
 */
function ActionPanel({
  actions,
  onChosen,
  onMeasure,
  side,
  width,
}: {
  readonly actions: readonly SwipeAction[]
  readonly onChosen: (action: SwipeAction) => void
  readonly onMeasure: (side: SwipeSide, measure: PanelMeasure) => void
  readonly side: SwipeSide
  readonly width: number
}) {
  const styles = stylesOf(useTheme())
  const [heights, setHeights] = useState<readonly number[]>([])
  const maxWidth =
    width > 0
      ? Math.max(ACTION_WIDTH, (width - KEEP) / actions.length)
      : undefined
  // Only the actions drawn now: a height kept from one taken away since
  // leaves the row no taller.
  const tallest = Math.max(0, ...heights.slice(0, actions.length))

  useEffect(() => {
    onMeasure(side, { height: tallest })
  }, [onMeasure, side, tallest])

  const measure = useCallback(
    (event: LayoutChangeEvent) => {
      onMeasure(side, { width: event.nativeEvent.layout.width })
    },
    [onMeasure, side],
  )
  const measureAction = useCallback((index: number, height: number) => {
    setHeights((was) =>
      was[index] === height
        ? was
        : [...was.slice(0, index), height, ...was.slice(index + 1)],
    )
  }, [])

  return (
    <View
      {...HIDDEN_PANEL}
      onLayout={measure}
      style={side === 'end' ? styles.panelEnd : styles.panelStart}
    >
      {actions.map((action, index) => (
        <ActionButton
          action={action}
          index={index}
          key={`${String(index)}-${action.label}`}
          maxWidth={maxWidth}
          onChosen={onChosen}
          onHeight={measureAction}
        />
      ))}
    </View>
  )
}

/** The actions a side draws: the first `MOST`. */
function drawnOf(actions: readonly SwipeAction[]): readonly SwipeAction[] {
  return actions.length <= MOST ? actions : actions.slice(0, MOST)
}

/**
 * Where a drag let go at `at`, moving at `velocity`, settles, both along the
 * writing direction: the side it opens, or `null` to close.
 */
function settleOf(
  at: number,
  velocity: number,
  { end, start }: Pick<Geometry, 'end' | 'start'>,
): null | SwipeSide {
  'worklet'
  if (at < 0) {
    if (velocity > FLING) {
      return null
    }
    return velocity < -FLING || -at > end / 2 ? 'end' : null
  }
  if (at > 0) {
    if (velocity < -FLING) {
      return null
    }
    return velocity > FLING || at > start / 2 ? 'start' : null
  }
  return null
}

/** The side asked for, if it has actions to show. */
function sideOf(
  side: null | SwipeSide,
  start: readonly SwipeAction[],
  end: readonly SwipeAction[],
): null | SwipeSide {
  if (side === 'start') {
    return start.length > 0 ? side : null
  }
  if (side === 'end') {
    return end.length > 0 ? side : null
  }
  return null
}

/**
 * A row with actions behind it, revealed by a swipe: a shortcut, on touch, to
 * actions the row already offers in its own ⋮ menu, in the same words.
 *
 * ```tsx
 * <SwipeActions
 *   endActions={[
 *     { icon: <ClockIcon />, label: 'Remind me later', onAction: remind },
 *     { icon: <CloseIcon />, label: 'Delete', onAction: remove, tone: 'critical' },
 *   ]}
 * >
 *   <ListItem supporting="Supporting line" trailing={<RowMenu />}>
 *     Headline
 *   </ListItem>
 * </SwipeActions>
 * ```
 *
 * Swiping the row toward its start reveals `endActions`, and toward its end
 * `startActions`, two at most on a side, each an icon over a word, the row's
 * height and at least 88dp wide. Past half the actions' width the row settles
 * open, and it closes on a press of an action, a touch anywhere else, which a
 * scroll begins with, or another row's swipe. A touch elsewhere is heard by
 * the outermost `ThemeScope`, so the screen needs one around it. A mostly
 * vertical drag is left to the scroll view around it.
 *
 * The revealed buttons are hidden from assistive technology and take no
 * focus, so a screen reader and a keyboard reach the same actions through
 * the row's menu, which is why the row needs one. The row reads as it would
 * without this part, which adds no role, name or stop. While a screen reader
 * runs, an open row draws nothing over its content, so its own controls stay
 * reachable. On the web the same
 * drag works with a pointer. `style`, `ref` and `testID` land on the outer
 * view; the drag's gesture takes `testID` with `-swipe` after it.
 */
function SwipeActions({
  children,
  defaultRevealed = null,
  endActions = NO_ACTIONS,
  isDisabled = false,
  onRevealedChange,
  ref,
  revealed: controlled,
  startActions = NO_ACTIONS,
  style,
  testID,
  ...props
}: SwipeActionsProps) {
  const theme = useTheme()
  const styles = stylesOf(theme)
  const ground = use(GroundContext)
  const reduceMotion = useReducedMotion()
  const motionMode = useReduceMotion()
  const start = drawnOf(startActions)
  const end = drawnOf(endActions)
  useTooMany(startActions.length, 'startActions')
  useTooMany(endActions.length, 'endActions')
  // A screen reader works the row's own controls by activating them where
  // they stand, and the cover over an open row would take that, so the row
  // draws none while one runs.
  const screenReader = useScreenReader() === true

  const [own, setOwn] = useState<null | SwipeSide>(defaultRevealed)
  const wanted = controlled === undefined ? own : controlled
  const revealed = isDisabled ? null : sideOf(wanted, start, end)

  const [geometry, setGeometry] = useState<Geometry>({
    end: 0,
    rtl: false,
    start: 0,
    width: 0,
  })
  const [tallest, setTallest] = useState({ end: 0, start: 0 })

  // Where the row stands along the writing direction: past zero toward the
  // end, revealing the start's actions, and below it toward the start.
  const offset = useSharedValue(0)

  const motion = useMemo(
    () => ({
      duration: theme.motion.durationMedium2,
      easing: Easing.bezier(...theme.motion.easingSpringFast),
      reduceMotion: motionMode,
    }),
    [motionMode, theme.motion.durationMedium2, theme.motion.easingSpringFast],
  )
  const target = targetOf(revealed, geometry)

  // Where the row was last sent, so a render that asks for the same place
  // leaves a settle already under way to run its course.
  const aimed = useSharedValue(0)

  useEffect(() => {
    if (aimed.get() !== target) {
      aimed.set(target)
      offset.set(reduceMotion ? target : withTiming(target, motion))
    }
  }, [aimed, motion, offset, reduceMotion, target])

  const latest = useLatest({
    controlled,
    geometry,
    motion,
    onRevealedChange,
    reduceMotion,
    revealed,
    wanted,
  })

  // Asks for `side`, controlled or not, and sends the row where it will
  // stand: to `side` when the row keeps its own side, and back to the side
  // that is open when a controlled row waits on its owner, which moves it on
  // from there as it renders, if it agrees. A row let go on the side already
  // open settles there, since nothing changes to move it.
  const [entry] = useState<SettlingEntry>(() => {
    const settle = (side: null | SwipeSide) => {
      const now = latest.get()
      if (now.controlled === undefined) {
        setOwn(side)
      }
      if (side !== now.wanted) {
        now.onRevealedChange?.(side)
      }
      const to = targetOf(
        now.controlled === undefined ? side : now.revealed,
        now.geometry,
      )
      aimed.set(to)
      offset.set(now.reduceMotion ? to : withTiming(to, now.motion))
    }
    return {
      close: () => {
        settle(null)
      },
      settle,
    }
  })

  useEffect(() => {
    if (revealed === null) {
      swipeClosed(entry)
    } else {
      swipeOpened(entry)
    }
  }, [entry, revealed])

  useEffect(
    () => () => {
      swipeClosed(entry)
    },
    [entry],
  )

  // A row disabled while open closes, and says so, so it stays closed when
  // it is enabled again.
  useEffect(() => {
    if (isDisabled && latest.get().wanted !== null) {
      entry.close()
    }
  }, [entry, isDisabled, latest])

  const gesture = useSwipeGesture({
    enabled: !isDisabled && (start.length > 0 || end.length > 0),
    entry,
    geometry,
    offset,
    testID,
  })

  const slide = useAnimatedStyle(() => {
    'worklet'
    return {
      transform: [{ translateX: offset.get() * (geometry.rtl ? -1 : 1) }],
    }
  })

  const choose = useCallback(
    (action: SwipeAction) => {
      entry.close()
      action.onAction()
    },
    [entry],
  )
  const measurePanel = useCallback(
    (side: SwipeSide, measure: PanelMeasure) => {
      if (measure.width !== undefined) {
        const { width } = measure
        setGeometry((was) =>
          was[side] === width ? was : { ...was, [side]: width },
        )
      }
      if (measure.height !== undefined) {
        const { height } = measure
        setTallest((was) =>
          was[side] === height ? was : { ...was, [side]: height },
        )
      }
    },
    [setGeometry, setTallest],
  )
  const { onLayout } = props
  const measureRow = useCallback(
    (event: LayoutChangeEvent) => {
      const { width } = event.nativeEvent.layout
      setGeometry((was) => (was.width === width ? was : { ...was, width }))
      onLayout?.(event)
    },
    [onLayout, setGeometry],
  )
  const measureDirection = useCallback(
    (event: LayoutChangeEvent) => {
      const rtl = event.nativeEvent.layout.x > 0
      setGeometry((was) => (was.rtl === rtl ? was : { ...was, rtl }))
    },
    [setGeometry],
  )

  const fill: ColorValue = ground?.fill ?? theme.colors.paper
  const tallestAction = Math.max(
    start.length > 0 ? tallest.start : 0,
    end.length > 0 ? tallest.end : 0,
  )

  return (
    <View
      {...props}
      {...(revealed === null ? NO_TOUCH : ROW_TOUCH)}
      onLayout={measureRow}
      ref={ref}
      style={composeStyles<ViewStyle>(
        styles.root,
        tallestAction > 0 ? { minHeight: tallestAction } : undefined,
        style,
      )}
      testID={testID}
    >
      <GestureHandlerRootView style={styles.gestures}>
        <View onLayout={measureDirection} style={styles.probe} />
        {start.length > 0 ? (
          <ActionPanel
            actions={start}
            onChosen={choose}
            onMeasure={measurePanel}
            side="start"
            width={geometry.width}
          />
        ) : null}
        {end.length > 0 ? (
          <ActionPanel
            actions={end}
            onChosen={choose}
            onMeasure={measurePanel}
            side="end"
            width={geometry.width}
          />
        ) : null}
        {/* pan-y leaves a vertical drag to the browser's own scroll on the
            web, as Gesture Handler's own swipeable does. */}
        <GestureDetector gesture={gesture} touchAction="pan-y">
          <Animated.View
            style={composeStyles<AnimatedStyle<ViewStyle>>(
              styles.slide,
              { backgroundColor: fill },
              slide,
            )}
          >
            {children}
            {revealed === null || screenReader ? null : (
              <Pressable
                {...HIDDEN_PANEL}
                accessible={false}
                focusable={false}
                onPress={entry.close}
                style={styles.cover}
                // Out of the tab order on the web, where React Native Web
                // leaves a Pressable focusable otherwise.
                tabIndex={-1}
              />
            )}
            {start.length > 0 ? <View style={styles.edgeStart} /> : null}
            {end.length > 0 ? <View style={styles.edgeEnd} /> : null}
          </Animated.View>
        </GestureDetector>
      </GestureHandlerRootView>
    </View>
  )
}

/** Where the row stands along the writing direction with `side` open. */
function targetOf(
  side: null | SwipeSide,
  { end, start }: Pick<Geometry, 'end' | 'start'>,
): number {
  if (side === 'start') {
    return start
  }
  return side === 'end' ? -end : 0
}

/**
 * The swipe: the row follows a drag across it, from where it stood, no
 * further than either side's actions, and is settled through `settle` once
 * let go. A touch on the row closes any other row that is open.
 */
function useSwipeGesture({
  enabled,
  entry,
  geometry,
  offset,
  testID,
}: {
  readonly enabled: boolean
  readonly entry: SettlingEntry
  readonly geometry: Geometry
  readonly offset: SharedValue<number>
  readonly testID: string | undefined
}) {
  // Where the row stood when the drag was recognised. Gesture Handler
  // measures its translation from where the finger first touched, so the row
  // takes up the slop's 10dp at once as the drag is recognised.
  const origin = useSharedValue(0)
  const { end, rtl, start } = geometry

  return useMemo(() => {
    const direction = rtl ? -1 : 1

    function begun() {
      closeOthers(entry)
    }

    function follow(translation: number) {
      'worklet'
      offset.set(
        Math.min(start, Math.max(-end, origin.get() + translation * direction)),
      )
    }

    // Gesture Handler 3 deprecates this builder for hooks that version 2
    // does not have, and the peer range admits both, so the builder stays
    // while it does.
    // oxlint-disable-next-line react/capitalized-calls, typescript/no-deprecated -- a builder named after its gesture, not a component; see above
    const pan = Gesture.Pan()
      .maxPointers(1)
      .activeOffsetX([-DRAG_SLOP, DRAG_SLOP])
      .failOffsetY([-DRAG_SLOP, DRAG_SLOP])
      .enabled(enabled)
      .onBegin(() => {
        'worklet'
        scheduleOnRN(begun)
      })
      .onStart(({ translationX }) => {
        'worklet'
        origin.set(offset.get())
        follow(translationX)
      })
      .onUpdate(({ translationX }) => {
        'worklet'
        follow(translationX)
      })
      .onEnd(({ velocityX }) => {
        'worklet'
        scheduleOnRN(
          entry.settle,
          settleOf(offset.get(), velocityX * direction, { end, start }),
        )
      })

    return testID === undefined ? pan : pan.withTestId(`${testID}-swipe`)
  }, [enabled, end, entry, offset, origin, rtl, start, testID])
}

/**
 * Says, in development, that a side was handed more actions than it draws,
 * once for each row and count rather than on every render.
 */
function useTooMany(count: number, prop: string) {
  useEffect(() => {
    if (__DEV__ && count > MOST) {
      console.warn(
        `SwipeActions draws two ${prop} at most; the ${String(count - MOST)} after them are left out.`,
      )
    }
  }, [count, prop])
}

export { SwipeActions }
export type { SwipeAction, SwipeActionsProps, SwipeActionTone, SwipeSide }
