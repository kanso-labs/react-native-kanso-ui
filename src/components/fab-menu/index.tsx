import type { ComponentRef, ReactNode, Ref, RefObject } from 'react'
import type {
  GestureResponderEvent,
  HostInstance,
  PressableProps,
  StyleProp,
  TextStyle,
  ViewStyle,
} from 'react-native'
import type { AnimatedStyle } from 'react-native-reanimated'
import type { Key, Node } from 'react-stately'
import type { TreeProps, TreeState } from 'react-stately/useTreeState'

import { useCallback, useMemo, useRef, useState } from 'react'
import {
  I18nManager,
  Text as NativeText,
  Pressable,
  StyleSheet,
  View,
} from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  withTiming,
} from 'react-native-reanimated'
import { useMenuTriggerState } from 'react-stately/useMenuTriggerState'
import { useTreeState } from 'react-stately/useTreeState'

import type { FabSize, FabTone } from '../../fab'
import type { IconStyle } from '../../glyphs/icon-style'
import type { KuiTheme } from '../../tokens/defaults'

import { AnimatedPressable, buttonStyles } from '../../button'
import {
  fabColorsOf,
  fabCornersOf,
  fabDrawnSize,
  fabIconSizeOf,
  fabLabelOf,
  fabPalettesOf,
  fabShadowOf,
  fabSizesOf,
} from '../../fab'
import { CloseGlyph } from '../../glyphs'
import { IconStyleContext } from '../../glyphs/icon-style'
import { useReducedMotion, useReduceMotion } from '../../motion'
import { Overlay, useAnchoredPlacement } from '../../overlay'
import {
  DismissLayer,
  hiddenWhileLeaving,
  LEAVING,
  useBackToClose,
  useFocusOnPlaced,
  usePanelShown,
  useReturnFocus,
} from '../../overlay/panel'
import { usePressFeedback } from '../../press'
import { refsOf } from '../../ref'
import {
  merged,
  ScopeContext,
  scopeFor,
  useScope,
  useTheme,
} from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { useTypeRole } from '../../typography/roles'

// kanso-ui's FabMenu: a FAB that opens two to six related actions floating
// above it, in place of a speed dial. Kanso draws no FAB menu, so its metrics
// are Kanso's Fab and its menus', as on web: closed, the FAB is Fab, Kanso's
// 56dp FAB in `ink` or `accent`; open, it becomes the menu's close button, a
// 56dp circle in the same fill with a 20dp close mark, and the actions stand
// in a column 8dp above it, lined up on its trailing edge, `spacing-kanso-sm`
// apart. Each action is a 56dp pill with a 24dp icon 8dp before a label in
// `t-label-strong` at 16dp, 20dp in from either end, on the floating level
// Kanso gives menus: `kanso-surface` at `shadow-kanso-2` with an `ink`
// label, or `accent-soft` with `on-accent-soft` for an accent menu. Nothing
// lifts on hover. The layers, the ripple and the focus ring are Kanso's, as
// Fab's are, and the ripple and the flat pressed layer never stack.
//
// An action can take a tone of its own, or a theme of its own: a menu whose
// actions each open a different part of the app can draw each in that
// part's colour. Either changes that action's pill alone, its pair read from
// its own tone under its own theme, and the close button keeps the menu's.
// An action with neither draws in the menu's tone. The deprecated tones draw
// as Fab's do: `primary` accent, `secondary` and `tertiary` ink. So do the
// deprecated sizes, `lg` and `xl`, which draw Kanso's one 56dp FAB with a
// warning in development.
//
// The FAB is the menu's own rather than a child the call site places, as on
// web, because what it draws depends on whether the menu is open. Closed, it
// is Fab, from src/fab's metrics and colours, and a press tightens its
// corner as Fab's does. As the menu opens, its corner rounds into the close
// button's circle over the medium1 duration on the emphasised curve, Material
// Design's FAB menu kept in Kanso's colours, and back as it closes.
// The icon is swapped for the close mark at once, in the colour drawn on the
// container it is easing to. Under reduced motion the change is made at once.
//
// The actions are a collection, built by React Stately's tree state as
// Menu's items are, so `FabMenu.Item` renders nothing on its own. They are
// drawn in the overlay host above the screen with src/overlay's anchored
// placement, on the FAB's top side at its end, and rise 8dp into place over
// the short3 duration on the emphasised decelerating curve. As on web, they
// sink back and fade out over short2 on the accelerating one, taking no touch
// from the moment they start to leave. Under reduced motion they come and go
// at once.
//
// They are placed against the close button, a square of its 56dp edge in
// the FAB's bottom trailing corner, which is the FAB itself now that it has
// one size.
//
// A press outside the actions lands on the dismiss layer under them and
// closes the menu, as does a press on the close button, which that layer
// covers. Android's back gesture and VoiceOver's escape gesture close it
// too. A press on an action runs it and closes the menu. A screen reader is
// sent to the first action that takes a press once they are placed, and back
// to the FAB once they have gone, and the FAB reports whether its menu is
// expanded. Web's arrow keys between the actions need a hardware keyboard,
// which this pass leaves out, as Menu does. Web's forced-colours rules have
// no counterpart on iOS or Android and are not drawn.

// How far below its place the column starts as it arrives, web's keyframes'.
const RISE_FROM = 8

// React Native Web writes `aria-haspopup` onto the element, which React
// Native's types do not name.
const HAS_MENU: { readonly 'aria-haspopup': 'menu' } = {
  'aria-haspopup': 'menu',
}

// Hoisted so it is one stable element per render, which is what react-perf's
// no-jsx-as-prop is after.
const CLOSE = <CloseGlyph />

type FabMenuItemProps = Omit<
  PressableProps,
  'children' | 'disabled' | 'id' | 'role' | 'style'
> & {
  /** The action's name, drawn as its label. */
  readonly children: ReactNode
  /**
   * An icon before the label, which takes the label's colour at Kanso's
   * 24dp through `useIconStyle()`.
   */
  readonly icon?: ReactNode
  /**
   * The key the action is reported by. Give one to every action the call
   * site needs to tell apart.
   */
  readonly id?: Key
  /**
   * Draws the action disabled, without its shadow, and takes no presses on
   * it.
   * @default false
   */
  readonly isDisabled?: boolean
  /**
   * Called when a press runs the action, in place of the menu's `onAction`
   * for this one.
   */
  readonly onAction?: () => void
  readonly ref?: Ref<HostInstance>
  readonly style?: StyleProp<ViewStyle>
  /**
   * The action's text, read off `children` when they are a plain string, so
   * an action whose label is an element passes it.
   */
  readonly textValue?: string
  /**
   * `--kui-*` overrides for this action's pill alone, over those of the
   * scope around the menu, as `ThemeScope`'s `theme` takes them. The pill
   * reads its tone's pair from them, and its icon and label follow.
   * Keep the map a constant, as for `ThemeScope`.
   */
  readonly theme?: KuiTheme
  /**
   * The tone this action's pill draws in, in place of the menu's. The close
   * button keeps the menu's.
   * @default the menu's `tone`
   */
  readonly tone?: FabTone
}

type FabMenuProps = {
  /**
   * What the FAB does, in words: an icon alone has no name, and the menu
   * takes its name from the FAB that opens it.
   */
  readonly 'aria-label': string
  /** The actions, as `FabMenu.Item`s. The page asks for two to six. */
  readonly children: ReactNode
  /**
   * Whether the menu starts open, when it keeps its own state.
   * @default false
   */
  readonly defaultOpen?: boolean
  /**
   * The FAB's icon while the menu is closed. The FAB hands it its colour and
   * the size's icon size through `useIconStyle()`.
   */
  readonly icon: ReactNode
  /** Whether the menu is open, when the call site holds the state. */
  readonly isOpen?: boolean
  /** Called with an action's `id` when a press runs it. */
  readonly onAction?: (key: Key) => void
  /** Called with the new state as the menu opens or closes. */
  readonly onOpenChange?: (isOpen: boolean) => void
  readonly ref?: Ref<ComponentRef<typeof View>>
  /**
   * The FAB's size, as Fab's: Kanso's one, `md`, 56dp. `lg` and `xl` are
   * deprecated and draw it too, with a warning in development.
   * @default 'md'
   */
  readonly size?: FabSize
  readonly style?: StyleProp<ViewStyle>
  readonly testID?: string
  /**
   * The menu's colour, as Fab's: `ink`, or `accent` for a screen whose one
   * highlighted action it is. The FAB and the close button fill the tone;
   * the actions draw Kanso's floating surface for ink and `accent-soft` for
   * accent. `primary`, `secondary` and `tertiary` are deprecated, as Fab's
   * are.
   * @default 'ink'
   */
  readonly tone?: FabTone
}

const styles = StyleSheet.create({
  // The icon sits in the middle of the FAB, and a row never squeezes it.
  base: {
    alignItems: 'center',
    flexShrink: 0,
    justifyContent: 'center',
  },
  icon: {
    alignItems: 'center',
    flexShrink: 0,
    justifyContent: 'center',
  },
  label: {
    flexShrink: 1,
  },
})

const stylesOf = themedStyles(({ radii, sizing, spacing }) =>
  StyleSheet.create({
    // An action: a pill as tall as the close button, its icon 8dp before the
    // label, 20dp in from either end. Its height is a floor, so a label the
    // device's text size enlarges grows the pill rather than spilling out.
    action: {
      alignItems: 'center',
      columnGap: spacing.kansoSm,
      flexDirection: 'row',
      minHeight: sizing.kansoControlXl,
      minWidth: sizing.kansoControlXl,
      paddingHorizontal: spacing.kansoXl,
    },
    corner: {
      borderRadius: radii.kansoPill,
    },
    // The actions in a column on the FAB's trailing edge, 8dp apart.
    menu: {
      alignItems: 'flex-end',
      rowGap: spacing.kansoSm,
    },
  }),
)

/**
 * A FAB that opens a column of related actions above it, and closes them
 * again. The actions are `FabMenu.Item`s.
 *
 * ```tsx
 * <FabMenu aria-label="Label" icon={<PlusIcon />}>
 *   <FabMenu.Item icon={<FirstIcon />} id="first">
 *     First item
 *   </FabMenu.Item>
 *   <FabMenu.Item icon={<SecondIcon />} id="second">
 *     Second item
 *   </FabMenu.Item>
 * </FabMenu>
 * ```
 *
 * `style`, `ref` and `testID` land on the FAB, which is what a call site
 * positions over its screen.
 */
function FabMenu({
  'aria-label': label,
  children,
  defaultOpen,
  icon,
  isOpen,
  onAction,
  onOpenChange,
  ref,
  size = 'md',
  style,
  testID,
  tone = 'ink',
}: FabMenuProps) {
  const theme = useTheme()
  fabDrawnSize(size, 'FabMenu')
  const state = useMenuTriggerState({ defaultOpen, isOpen, onOpenChange })
  const open = state.isOpen
  const fab = useRef<HostInstance>(null)
  const anchor = useCloseButtonAnchor(fab, theme.sizing.kansoControlXl)
  const { content } = fabColorsOf(theme).filled[tone]
  const feedback = usePressFeedback({ color: content, kanso: true })
  const morph = useCloseMorph(open, feedback.pressed, tone)
  const toggle = useCallback(() => {
    state.toggle()
  }, [state])
  const close = useCallback(() => {
    state.close()
  }, [state])

  const [present, setPresent] = useState(open)

  // The actions are mounted the moment the menu opens, and kept until their
  // exit has run.
  if (open && !present) {
    setPresent(true)
  }

  useReturnFocus(present, false, fab)

  return (
    <>
      <AnimatedPressable
        {...HAS_MENU}
        aria-expanded={open}
        aria-label={label}
        role="button"
        testID={testID}
        {...feedback.handlers}
        onPress={toggle}
        ref={refsOf<HostInstance>(fab, ref)}
        style={composeStyles<AnimatedStyle<ViewStyle>>(
          styles.base,
          fabSizesOf(theme).md,
          morph.container,
          fabShadowOf(false, theme),
          feedback.ring,
          style,
        )}
      >
        <Animated.View
          style={composeStyles<AnimatedStyle<ViewStyle>>(
            buttonStyles.clip,
            morph.clip,
          )}
        >
          {feedback.layer}
        </Animated.View>
        <View style={styles.icon}>
          <IconStyleContext
            value={iconStyleOf(
              content,
              open ? theme.sizing.kansoIconMd : fabIconSizeOf(theme),
            )}
          >
            {open ? CLOSE : icon}
          </IconStyleContext>
        </View>
      </AnimatedPressable>
      {present ? (
        <Overlay>
          <FabMenuPanel
            anchor={anchor}
            close={close}
            isOpen={open}
            label={label}
            onAction={onAction}
            setPresent={setPresent}
            tone={tone}
          >
            {children}
          </FabMenuPanel>
        </Overlay>
      ) : null}
    </>
  )
}

/**
 * One action: a pill holding an icon and a label, on the menu's tone. A press
 * on it runs it and closes the menu.
 *
 * The menu draws it from its entry in the collection, so it renders nothing
 * on its own. `style`, `ref` and `testID` land on the pill.
 */
function FabMenuItem(_props: FabMenuItemProps): null {
  return null
}

// The entry the collection holds for an action, as React Stately's own
// `Item` gives one: keyed by the action's `id`, and carrying the props the
// pill is drawn from.
FabMenuItem.getCollectionNode = function* getCollectionNode(
  props: FabMenuItemProps,
) {
  yield {
    hasChildNodes: false,
    key: props.id,
    props,
    rendered: props.children,
    textValue:
      props.textValue ??
      (typeof props.children === 'string' ? props.children : ''),
    type: 'item',
  }
}

/**
 * The scope an action's pill draws in: the one around the menu, with the
 * action's own `theme` over it where it has one.
 */
function ActionScope({
  children,
  node,
}: {
  readonly children: ReactNode
  readonly node: Node<object>
}) {
  const around = useScope()
  // oxlint-disable-next-line typescript/no-unsafe-assignment -- a node carries the props its action was written with, which React Stately types as `any`
  const { theme }: Pick<FabMenuItemProps, 'theme'> = node.props

  return (
    <ScopeContext
      value={
        theme === undefined
          ? around
          : scopeFor(
              around.scheme,
              merged(around.overrides, theme),
              around.productTheme,
            )
      }
    >
      {children}
    </ScopeContext>
  )
}

/** An action's pill, drawn from its entry in the collection. */
function FabMenuAction({
  activate,
  isDisabled,
  node,
  setFocusTarget,
  tone,
}: {
  readonly activate: (node: Node<object>) => void
  readonly isDisabled: boolean
  readonly node: Node<object>
  /** Keeps the pill a screen reader is sent to as the menu opens. */
  readonly setFocusTarget: ((target: HostInstance | null) => void) | undefined
  readonly tone: FabTone
}) {
  const theme = useTheme()
  const own = stylesOf(theme)
  const role = useTypeRole('tLabelStrong')
  // oxlint-disable-next-line typescript/no-unsafe-assignment -- a node carries the props its action was written with, which React Stately types as `any`
  const {
    children,
    icon,
    id: _id,
    isDisabled: _isDisabled,
    onAction: _onAction,
    onBlur,
    onFocus,
    onHoverIn,
    onHoverOut,
    onPress,
    onPressIn,
    onPressOut,
    ref,
    style,
    textValue: _textValue,
    theme: _theme,
    tone: ownTone,
    ...props
  }: FabMenuItemProps = node.props
  const palettes = fabPalettesOf(theme)
  const colors = isDisabled
    ? palettes.disabled
    : palettes.action[ownTone ?? tone]
  const feedback = usePressFeedback({
    color: colors.content,
    corners: own.corner,
    disabled: isDisabled,
    kanso: true,
    onBlur,
    onFocus,
    onHoverIn,
    onHoverOut,
    onPressIn,
    onPressOut,
  })

  return (
    <Pressable
      role="menuitem"
      {...props}
      {...feedback.handlers}
      disabled={isDisabled}
      onPress={pressThen(onPress, activate, node)}
      ref={refsOf(setFocusTarget, ref)}
      style={composeStyles<ViewStyle>(
        own.action,
        own.corner,
        colors.container,
        fabShadowOf(isDisabled, theme),
        feedback.ring,
        style,
      )}
    >
      {feedback.layer}
      {icon === undefined ? null : (
        <View style={styles.icon}>
          <IconStyleContext
            value={iconStyleOf(colors.content, fabIconSizeOf(theme))}
          >
            {icon}
          </IconStyleContext>
        </View>
      )}
      <NativeText
        numberOfLines={1}
        style={composeStyles<TextStyle>(
          role,
          fabLabelOf(theme).label,
          styles.label,
          colors.label,
        )}
      >
        {children}
      </NativeText>
    </Pressable>
  )
}

/**
 * The open menu: the dismiss layer, then the column of actions, placed above
 * the close button's end and risen into place once it has been.
 */
function FabMenuPanel({
  anchor,
  children,
  close,
  isOpen,
  label,
  onAction,
  setPresent,
  tone,
}: {
  readonly anchor: RefObject<Pick<HostInstance, 'measure' | 'measureInWindow'>>
  readonly children: ReactNode
  readonly close: () => void
  readonly isOpen: boolean
  readonly label: string
  readonly onAction: ((key: Key) => void) | undefined
  readonly setPresent: (present: boolean) => void
  readonly tone: FabTone
}) {
  const theme = useTheme()
  const own = stylesOf(theme)
  const state = useTreeState<object>({
    // Each action builds its own entry in the collection; see
    // `FabMenuItem.getCollectionNode`. The collection skips what is not an
    // element, as a ReactNode may be, and asks any element for its entry.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- see above
    children: children as TreeProps<object>['children'],
  })
  const placement = useAnchoredPlacement({
    align: 'end',
    anchor,
    side: 'top',
    sideOffset: theme.spacing.kansoSm,
  })
  const rise = useRise(isOpen, placement.placed, setPresent)
  const [focusTarget, setFocusTarget] = useState<HostInstance | null>(null)
  const focusKey = firstActionKey(state)
  const activate = useCallback(
    (node: Node<object>) => {
      // oxlint-disable-next-line typescript/no-unsafe-assignment -- a node carries the props its action was written with, which React Stately types as `any`
      const action: FabMenuItemProps = node.props

      if (action.onAction === undefined) {
        onAction?.(node.key)
      } else {
        action.onAction()
      }
      close()
    },
    [close, onAction],
  )

  useBackToClose(close, isOpen)
  useFocusOnPlaced(isOpen && placement.placed, focusTarget)

  return (
    <>
      {isOpen ? <DismissLayer onPress={close} /> : null}
      <Animated.View
        aria-label={label}
        onAccessibilityEscape={close}
        {...hiddenWhileLeaving(isOpen)}
        onLayout={placement.onLayout}
        role="menu"
        style={composeStyles<AnimatedStyle<ViewStyle>>(
          own.menu,
          placement.style,
          rise,
          isOpen ? undefined : LEAVING,
        )}
      >
        {[...state.collection].map((node) => (
          <ActionScope key={node.key} node={node}>
            <FabMenuAction
              activate={activate}
              isDisabled={state.selectionManager.isDisabled(node.key)}
              node={node}
              setFocusTarget={
                node.key === focusKey ? setFocusTarget : undefined
              }
              tone={tone}
            />
          </ActionScope>
        ))}
      </Animated.View>
    </>
  )
}

/** The first action a press reaches, which a screen reader is sent to. */
function firstActionKey(state: TreeState<object>) {
  for (const key of state.collection.getKeys()) {
    if (!state.selectionManager.isDisabled(key)) {
      return key
    }
  }

  return null
}

function iconStyleOf(color: string, size: number): IconStyle {
  return { color, size }
}

/**
 * The press handler of an action: the call site's own `onPress`, then the
 * action's activation. Built by a call rather than written inline at the
 * prop, which is what react-perf's no-new-function-as-prop is after.
 */
function pressThen(
  onPress: PressableProps['onPress'],
  activate: (node: Node<object>) => void,
  node: Node<object>,
) {
  return (event: GestureResponderEvent) => {
    onPress?.(event)
    activate(node)
  }
}

/**
 * The close button the FAB becomes, for the actions to be placed against: a
 * square of the close button's edge in the FAB's bottom trailing corner, read
 * off the FAB wherever in its change it is when it is measured, either way
 * the placement measures it.
 */
function useCloseButtonAnchor(
  fab: RefObject<HostInstance | null>,
  edge: number,
) {
  return useMemo<RefObject<Pick<HostInstance, 'measure' | 'measureInWindow'>>>(
    () => ({
      current: {
        measure: (callback) => {
          fab.current?.measure((x, y, width, height, pageX, pageY) => {
            const left = I18nManager.isRTL ? 0 : width - edge
            callback(
              x + left,
              y + height - edge,
              edge,
              edge,
              pageX + left,
              pageY + height - edge,
            )
          })
        },
        measureInWindow: (callback) => {
          fab.current?.measureInWindow((x, y, width, height) => {
            callback(
              I18nManager.isRTL ? x : x + width - edge,
              y + height - edge,
              edge,
              edge,
            )
          })
        },
      },
    }),
    [edge, fab],
  )
}

/**
 * The FAB's change into the close button and back: its corner, tightened
 * while the closed FAB is pressed, rounded into the circle as the menu opens,
 * and its container, eased to the state's over medium1 on the emphasised
 * curve, at once under reduced motion. The corner is returned twice, for the
 * container and for the clip its press feedback is drawn in. The FAB's 56dp
 * size stays in its static style, so the animated style holds only the
 * corner and the colour, which Reanimated can write without a layout pass,
 * rather than sending the size, as layout, each time the style is worked out
 * again.
 */
function useCloseMorph(isOpen: boolean, isPressed: boolean, tone: FabTone) {
  const theme = useTheme()
  const reduceMotion = useReducedMotion()
  const motionMode = useReduceMotion()
  const { motion, sizing } = theme
  const corners = fabCornersOf(theme)
  const corner = isOpen
    ? sizing.kansoControlXl / 2
    : isPressed
      ? corners.pressed
      : corners.rest
  const fill = fabColorsOf(theme).filled[tone].container
  const timing = {
    duration: motion.durationMedium1,
    easing: Easing.bezier(...motion.easingEmphasized),
    reduceMotion: motionMode,
  }

  const container = useAnimatedStyle(() => {
    'worklet'
    return {
      backgroundColor: reduceMotion ? fill : withTiming(fill, timing),
      borderRadius: reduceMotion ? corner : withTiming(corner, timing),
    }
  })
  const clip = useAnimatedStyle(() => {
    'worklet'
    return {
      borderRadius: reduceMotion ? corner : withTiming(corner, timing),
    }
  })

  return { clip, container }
}

/**
 * The actions' way in and out, on the timing every panel here keeps: they fade
 * in and rise 8dp into place once they have been placed, transparent until
 * then, and sink back as they fade out, after which they are unmounted. Under
 * reduced motion they come and go at once.
 */
function useRise(
  isOpen: boolean,
  placed: boolean,
  setPresent: (present: boolean) => void,
) {
  const shown = usePanelShown(isOpen, placed, setPresent)

  return useAnimatedStyle(() => {
    'worklet'
    const progress = shown.get()

    return {
      opacity: progress,
      transform: [{ translateY: RISE_FROM * (1 - progress) }],
    }
  })
}

FabMenu.Item = FabMenuItem

export { FabMenu, FabMenuItem }
export type { FabMenuItemProps, FabMenuProps }
