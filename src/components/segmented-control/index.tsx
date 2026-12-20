import type { ComponentRef, ReactElement, ReactNode, Ref } from 'react'
import type {
  GestureResponderEvent,
  LayoutChangeEvent,
  PressableProps,
  StyleProp,
  TextStyle,
  ViewProps,
  ViewStyle,
} from 'react-native'
import type { AnimatedStyle } from 'react-native-reanimated'
import type { Key } from 'react-stately'
import type { ToggleGroupState } from 'react-stately/useToggleGroupState'

import {
  Children,
  createContext,
  Fragment,
  isValidElement,
  use,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Text as NativeText, Pressable, StyleSheet, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { useToggleGroupState } from 'react-stately/useToggleGroupState'

import type { IconStep, IconStyle } from '../../glyphs/icon-style'
import type { ResolvedTheme } from '../../theme/scope'

import { toggleState } from '../../button'
import { warnDeprecated } from '../../deprecation'
import { CheckGlyph } from '../../glyphs'
import { IconStyleContext } from '../../glyphs/icon-style'
import { GROUP } from '../../group'
import { useReducedMotion, useReduceMotion } from '../../motion'
import { hitSlop, TARGET_SIZE, usePressFeedback } from '../../press'
import { withOpacity } from '../../theme/color'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { useTypeRole, useWeightFace } from '../../typography/roles'

// Kanso's SegmentedControl page (`k-seg`), as kanso-ui's SegmentedControl
// draws it: two to five segments in one sunken pill, of which one or several
// are chosen. The track is `surface-sunken` with 4dp of padding and 2dp
// between segments; a segment is a 36dp pill with 16dp of inline padding and
// its label in `t-body-small`'s 14dp at weight 500, in `ink-muted`. The
// chosen segment is lifted out of the track: `kanso-surface` inside a 1dp
// `outline` edge with `shadow-kanso-1`, and its label turns `ink` at weight
// 600. Those are its two cues, the lifted, outlined surface and the heavier,
// darker label, and neither is a hue, so the choice reads in greyscale and is
// ink in every product.
//
// What a screen reader hears follows the selection mode, as on web. Choosing
// one is a radio group, so the track is a `radiogroup` and each segment a
// `radio` reporting whether it is checked. Choosing several is a `toolbar` of
// buttons, each reporting whether it is selected through `toggleState`, as a
// toggle Button does. The selection is React Stately's toggle group state, as
// web's is React Aria's, and in a set that chooses one, the chosen segment
// stays chosen when pressed again unless `disallowEmptySelection` is `false`.
//
// **Every segment is the same width**, which departs from Kanso, as web's
// does. Kanso's default set, `k-seg`, is as wide as its labels, and only
// `k-seg--fill` gives equal segments; here every segment is as wide as the
// widest one asks for, as it was before the set moved to Kanso, so a set's
// segments line up whatever their labels. The labels are measured off screen
// at the chosen weight, and each segment is handed the widest one's width, so
// a track squeezed into less room shares it out equally. The track is as wide
// as that, and never wider than what holds it.
//
// **A label never changes width with the choice.** A chosen label is
// heavier, and a heavier run of text is wider, so every label holds a hidden
// copy of its text at the chosen weight under it, of no height and out of
// what a screen reader reads, and takes whichever of the two is wider, as a
// selectable Button does.
//
// **A chosen segment draws no check.** Kanso's page has none, since the
// lifted surface and the label's weight already say which is chosen.
// Material Design's check is still drawn where `showSelectedIcon` asks for
// it, which is deprecated and warns in development: in the 18dp icon slot,
// so a segment given an `icon` shows the icon while unselected and the check
// once chosen. A segment with an icon and no label keeps its icon when
// chosen, since the icon is all that tells it from its neighbours.
//
// Every segment that could draw the slot keeps room for it whether or not it
// does, split either side of the label while nothing is drawn, so the track
// never changes width with the choice. That room gives way before the label
// does: a squeezed segment gives back the room first, then 8dp of its 16dp
// padding, and then the glyphs themselves. Once any segment's label would be
// cut beside its glyph, the whole set stops drawing them: no check and no
// icons beside a label. The whole set rather than the one segment, since a
// set choosing several would otherwise draw one chosen segment one way and
// the next another. And any segment rather than the chosen one, since a check
// that would cut a label only once its segment is chosen is the same cut a
// moment later, and choosing should not turn the glyphs off or on. The answer
// reads each label's own width against its segment's, and neither changes
// with what is drawn, so dropping the glyphs cannot turn them back on. Past
// that a label wraps onto a second line, and the track grows past its 44dp to
// hold it: at a large OS text size no label of three fits a phone's width on
// one line. Only past the second line is a label cut short, with an ellipsis.
// The slot and the room around it ease over `durationShort2` on the standard
// curve, and the check opens from its centre.
//
// **The chosen container moves**, Material Design's expressive form kept
// where Kanso's page draws none. In a set that chooses one it is a view of
// the track's own, behind the segments, so the labels are drawn over it, and
// it slides between segments over `durationMedium1` on the emphasized curve.
// It can only be placed once the segments are laid out, so until the choice
// first moves, the segment the set opened on draws a container of its own in
// the same place. In a set that chooses several there is no one segment for
// it to be at, so each segment fades its own in and out where it is, over
// `durationShort2`. Both happen at once under reduced motion.
//
// The state layer, the ripple and the focus ring are src/press's, through
// its `kanso`: `ink` at Kanso's 8%, 10% and 12%, the press drawn once, and
// Kanso's ring, 2dp of `focus-ring` 2dp outside the segment. A segment's
// target reaches 6dp above and below its 36dp, to Kanso's 48dp, and not
// across, since a segment is wider than that and its neighbours sit 2dp
// away. A segment with an icon and no label, which its padding and its 18dp
// icon would make 50dp wide, is held at 48dp wide at least.
//
// **Disabled is Kanso's colour at an opacity, translucent**, as a button's
// is: the label `ink` at 38%, and a chosen segment's container `ink` at 12%,
// with no edge and no shadow. Kanso's page draws no disabled segment and
// asks for one that cannot apply to be left out, so this is for the call
// site that keeps one.
//
// Two departures from web. The arrow keys do not move between the segments
// or choose one: each segment is a stop of its own for a hardware keyboard,
// and activating it there chooses it. And a label cut short has no `title` to
// show it whole, which a screen reader does not need, since it reads all of
// it.

/** What the set reads from the segments, and a segment from the set. */
type GroupContextValue = {
  /** The basis each segment takes, once every label is measured. */
  readonly basis: number | undefined
  readonly count: number
  /**
   * Whether a glyph would cut some segment's label, which turns every glyph
   * beside a label off. See the header.
   */
  readonly crowded: boolean
  /** Records where a segment was laid out, for the chosen container. */
  readonly onPlace: (key: Key, place: Place) => void
  /**
   * The segment a set that chooses one opened on, until the choice first
   * moves, which draws the chosen container itself meanwhile.
   */
  readonly opening: Key | undefined
  readonly places: ReadonlyMap<Key, Place>
  readonly selectionMode: SelectionMode
  readonly showSelectedIcon: boolean
  readonly state: ToggleGroupState
}

/** A name for the set: its own label, or the id of what labels it. */
type LabelledBy =
  | { readonly 'aria-label': string; readonly 'aria-labelledby'?: string }
  | { readonly 'aria-label'?: string; readonly 'aria-labelledby': string }

/** Where a segment was laid out in the track. */
type Place = {
  readonly height: number
  readonly width: number
  readonly x: number
  readonly y: number
}

type SegmentedControlProps = LabelledBy &
  Omit<ViewProps, 'aria-label' | 'aria-labelledby' | 'children' | 'style'> & {
    /** The segments, each a `SegmentedControl.Segment` with an `id`. */
    readonly children?: ReactNode
    /** The keys chosen at first, when the set keeps its own selection. */
    readonly defaultSelectedKeys?: Iterable<Key>
    /**
     * Whether the chosen segment stays chosen when it is pressed again. On
     * by default while one is chosen, since a radio group always holds a
     * choice; `false` lets a press clear it. Off by default while several
     * may be, where any of them can be turned off.
     * @default true while one is chosen, false while several may be
     */
    readonly disallowEmptySelection?: boolean
    /**
     * Disables every segment.
     * @default false
     */
    readonly isDisabled?: boolean
    /** Called with the chosen keys when the choice changes. */
    readonly onSelectionChange?: (keys: Set<Key>) => void
    readonly ref?: Ref<ComponentRef<typeof View>>
    /** The chosen keys, when the call site holds the selection. */
    readonly selectedKeys?: Iterable<Key>
    /**
     * Whether one segment is chosen at a time, or several.
     * @default 'single'
     */
    readonly selectionMode?: SelectionMode
    /**
     * Kanso's chosen segment draws no check, since its lifted surface and its
     * heavier label already say which it is. `true` still draws Material
     * Design's check before a chosen label, in place of the segment's
     * `icon`, and warns in development.
     * @default false
     * @deprecated Leave it out.
     */
    readonly showSelectedIcon?: boolean
    readonly style?: StyleProp<ViewStyle>
  }

type SegmentedControlSegmentProps = Omit<
  PressableProps,
  'children' | 'disabled' | 'id' | 'style'
> & {
  /** The segment's label. */
  readonly children?: ReactNode
  /**
   * Draws no press ripple. The hover and pressed state layers are unaffected.
   * @default false
   */
  readonly disableRipple?: boolean
  /**
   * An icon before the label, in an 18dp slot, which hands it the label's
   * colour and its size through `useIconStyle()`. Replaced by the check
   * while the segment is chosen, where the set's deprecated
   * `showSelectedIcon` asks for one.
   *
   * Given with no label, the icon is the segment, centred in it and kept
   * while chosen; name the segment with `aria-label` then.
   */
  readonly icon?: ReactNode
  /** The key the selection reports the segment by. */
  readonly id: Key
  /**
   * Disables the segment alone.
   * @default false
   */
  readonly isDisabled?: boolean
  readonly ref?: Ref<ComponentRef<typeof View>>
  readonly style?: StyleProp<ViewStyle>
}

type SelectionMode = 'multiple' | 'single'

// The 18dp icon slot, the icon scale's small step, and the room a segment
// keeps for it: the slot and the 8dp gap between it and the label.
const GLYPH_SIZE = 'iconSm' satisfies IconStep

// The edge every segment draws, on each side, transparent unless chosen.
const RULE_WIDTH = 1

// Kanso's segment height, a literal: its page gives 36dp, a step the control
// scale does not carry.
const SEGMENT_HEIGHT = 36

// The lines a label wraps onto before it is cut short.
const LABEL_LINES = 2

const CHECK = <CheckGlyph />

const GroupContext = createContext<GroupContextValue | null>(null)

const styles = StyleSheet.create({
  // The chosen container of a set that chooses one: the track's own view,
  // behind the segments, at the start of the track and moved from there to
  // the chosen segment, across and down.
  indicator: {
    position: 'absolute',
    start: 0,
    top: 0,
  },
  // A label holds its width while the spacers beside it give theirs back,
  // and wraps only at the width it is handed, its lines centred. It is a
  // column over the hidden copy at the chosen weight, and takes the wider of
  // the two.
  label: {
    alignItems: 'center',
    flexShrink: 0,
    minWidth: 0,
  },
  // The hidden copy at the chosen weight, which holds the label's width and
  // takes no height.
  labelCopy: {
    height: 0,
    opacity: 0,
    overflow: 'hidden',
  },
  labelText: {
    textAlign: 'center',
  },
  // The labels measured off screen, at their own widths, for the basis.
  measurer: {
    alignItems: 'flex-start',
    opacity: 0,
    pointerEvents: 'none',
    position: 'absolute',
    start: 0,
    top: 0,
  },
  // A segment's own chosen container, over its edge: in a set that chooses
  // several, and in the segment a set that chooses one opened on.
  ownIndicator: {
    bottom: -RULE_WIDTH,
    end: -RULE_WIDTH,
    position: 'absolute',
    start: -RULE_WIDTH,
    top: -RULE_WIDTH,
  },
  // Either side of the label, holding the room a glyph needs, given back
  // before the label is cut.
  spacer: {
    alignItems: 'center',
    flexDirection: 'row',
    flexShrink: 1,
    justifyContent: 'flex-end',
  },
})

const stylesOf = themedStyles(
  ({ colors, radii, shadows, sizing, spacing, stateLayerOpacity }) =>
    StyleSheet.create({
      // The chosen container: Kanso's lifted surface inside an `outline`
      // edge, at `shadow-kanso-1`.
      chosen: {
        backgroundColor: colors.kansoSurface,
        borderColor: colors.outline,
        borderRadius: radii.kansoPill,
        borderWidth: RULE_WIDTH,
        boxShadow: shadows.kanso1,
      },
      // The same while the segment is disabled: `ink` at 12%, flat.
      chosenDisabled: {
        backgroundColor: withOpacity(
          colors.ink,
          stateLayerOpacity.kansoDisabledContainer,
        ),
        borderColor: withOpacity(colors.ink, 0),
        borderRadius: radii.kansoPill,
        borderWidth: RULE_WIDTH,
      },
      // A glyph sized rather than filling its slot, so a slot part way
      // through opening clips it instead of squashing it.
      glyph: {
        alignItems: 'center',
        flexShrink: 0,
        height: sizing[GLYPH_SIZE],
        justifyContent: 'center',
        width: sizing[GLYPH_SIZE],
      },
      // Opens from its centre, so the check wipes out from the middle rather
      // than arriving at full size.
      glyphSlot: {
        alignItems: 'center',
        flexShrink: 0,
        height: sizing[GLYPH_SIZE],
        justifyContent: 'center',
        overflow: 'hidden',
      },
      // An icon with no label, as wide as the target a press needs.
      iconOnly: {
        minWidth: TARGET_SIZE,
      },
      segment: {
        alignItems: 'center',
        borderColor: withOpacity(colors.outline, 0),
        borderRadius: radii.kansoPill,
        borderWidth: RULE_WIDTH,
        flexDirection: 'row',
        flexShrink: 1,
        justifyContent: 'center',
        minHeight: SEGMENT_HEIGHT,
        minWidth: 0,
        paddingHorizontal: spacing.kansoSm,
      },
      // Kanso's sunken pill, as wide as what is in it and never wider than
      // what holds it, from the start edge.
      track: {
        alignSelf: 'flex-start',
        backgroundColor: colors.surfaceSunken,
        borderRadius: radii.kansoPill,
        columnGap: spacing.kanso2xs,
        flexDirection: 'row',
        maxWidth: '100%',
        padding: spacing.kansoXs,
      },
    }),
)

// The label at the weight a chosen label turns, Kanso's second cue, and at
// the weight it rests at, each in the face for that weight.
function useLabelFaces({ typography }: ResolvedTheme) {
  return {
    chosen: useWeightFace('tBodySmall', typography.weightSemibold),
    rest: useWeightFace('tBodySmall', typography.weightMedium),
  }
}

// A segment reaches 6dp above and below its 36dp, to Kanso's 48dp, and the
// track as far as its segments' targets, since iOS and Android hand a touch
// to a view only once its parent has taken it.
const SEGMENT_REACH = hitSlop(SEGMENT_HEIGHT)
const trackReachOf = themedStyles(({ spacing }) =>
  hitSlop(SEGMENT_HEIGHT + 2 * spacing.kansoXs),
)

/**
 * The width every segment takes: the widest one's, which is its label at the
 * chosen weight, its padding, the room it keeps for a glyph and its edges.
 * Undefined until every label has been measured.
 */
function basisOf(
  segments: readonly ReactElement<SegmentedControlSegmentProps>[],
  labels: ReadonlyMap<Key, number>,
  showSelectedIcon: boolean,
  { sizing, spacing }: ResolvedTheme,
): number | undefined {
  const glyph = sizing[GLYPH_SIZE]
  let basis = 0

  for (const { props } of segments) {
    const labelled = hasLabel(props.children)
    const label = labels.get(props.id)

    if (labelled && label === undefined) {
      return undefined
    }

    const content = labelled
      ? (label ?? 0) +
        (reservesGlyph(props, showSelectedIcon) ? glyph + spacing.kansoSm : 0)
      : props.icon === undefined
        ? 0
        : glyph

    basis = Math.max(basis, content + spacing.kansoLg * 2 + RULE_WIDTH * 2)
  }

  return basis
}

/**
 * The label's colour, which the glyph, the state layer and the ripple take
 * too: `ink-muted` at rest, `ink` once chosen, and `ink` at Kanso's 38% while
 * disabled.
 */
function contentOf(
  { colors, stateLayerOpacity }: ResolvedTheme,
  {
    disabled,
    selected,
  }: {
    readonly disabled: boolean
    readonly selected: boolean
  },
): string {
  if (disabled) {
    return withOpacity(colors.ink, stateLayerOpacity.kansoDisabledContent)
  }
  return selected ? colors.ink : colors.inkMuted
}

/**
 * Whether a glyph would cut a label: some segment that could draw one has a
 * label wider than what is left of the segment once its edges, the 8dp of
 * padding it always keeps and the glyph's room are taken out. Only a segment
 * that could draw a glyph counts, since a long label beside a slot it never
 * fills is no reason for its neighbours to drop theirs. False until the
 * segments are laid out.
 */
function crowdedOf(
  segments: readonly ReactElement<SegmentedControlSegmentProps>[],
  labels: ReadonlyMap<Key, number>,
  places: ReadonlyMap<Key, Place>,
  showSelectedIcon: boolean,
  { sizing, spacing }: ResolvedTheme,
): boolean {
  return segments.some(({ props }) => {
    const label = labels.get(props.id)
    const place = places.get(props.id)

    return (
      hasLabel(props.children) &&
      reservesGlyph(props, showSelectedIcon) &&
      label !== undefined &&
      place !== undefined &&
      label + sizing[GLYPH_SIZE] + spacing.kansoSm >
        place.width - RULE_WIDTH * 2 - spacing.kansoSm * 2
    )
  })
}

// Whether a segment has a label, rather than an icon alone. An empty string
// and a `false` from a condition at the call site are no label either.
function hasLabel(children: ReactNode) {
  return (
    children !== undefined &&
    children !== null &&
    children !== false &&
    children !== ''
  )
}

function iconStyleOf(
  color: string,
  sizing: ResolvedTheme['sizing'],
): IconStyle {
  return { color, size: sizing[GLYPH_SIZE] }
}

/**
 * The chosen container of a set that chooses one, which slides to the
 * segment chosen from the one chosen before it, fades in where nothing was
 * chosen, and fades out where nothing now is.
 */
function Indicator({
  disabled,
  place,
  selected,
}: {
  readonly disabled: boolean
  readonly place: Place | undefined
  readonly selected: Key | undefined
}) {
  const theme = useTheme()
  const { motion } = theme
  const reduceMotion = useReducedMotion()
  const motionMode = useReduceMotion()
  // Where the container rests before it is moved: the start of the track,
  // which is its right end under a right-to-left layout, so that where it
  // rests there depends on how wide it is. It is only read at the width it
  // was measured at, which keeps a resize from drawing it a frame out of
  // place.
  const [rest, setRest] = useState<Place | undefined>(undefined)
  const shift = useSharedValue(0)
  const shown = useSharedValue(0)
  const own = stylesOf(theme)
  // The key the container was last drawn at, and whether it has been drawn
  // at all, which tells a choice made on a set already drawn from the first
  // one the set opens with.
  const drawnAt = useRef<Key | undefined>(undefined)
  const drawn = useRef(false)

  const offset =
    place === undefined ||
    rest === undefined ||
    Math.abs(rest.width - place.width) >= 1
      ? undefined
      : place.x - rest.x
  // How far down the track the segments start, which the container takes
  // from where it rests, at the track's top, to stand where they do.
  const drop = place === undefined || rest === undefined ? 0 : place.y - rest.y

  useLayoutEffect(() => {
    const slide = {
      duration: motion.durationMedium1,
      easing: Easing.bezier(...motion.easingEmphasized),
      reduceMotion: motionMode,
    }

    if (selected === undefined) {
      if (drawnAt.current !== undefined) {
        shown.set(reduceMotion ? 0 : withTiming(0, slide))
      }
      drawnAt.current = undefined
      return
    }

    if (offset === undefined) {
      return
    }

    const from = drawnAt.current
    // A move from another segment slides; a layout that moved under the
    // same choice, or a choice from nothing, is drawn where it lands.
    const moves = from !== undefined && from !== selected && !reduceMotion

    shift.set(moves ? withTiming(offset, slide) : offset)

    if (from === undefined) {
      shown.set(drawn.current && !reduceMotion ? withTiming(1, slide) : 1)
    }

    drawnAt.current = selected
    drawn.current = true
  }, [motion, motionMode, offset, reduceMotion, selected, shift, shown])

  const motionStyle = useAnimatedStyle(() => {
    'worklet'
    return {
      opacity: shown.get(),
      transform: [{ translateX: shift.get() }, { translateY: drop }],
    }
  })

  return (
    <Animated.View
      onLayout={restThen(setRest)}
      pointerEvents="none"
      style={composeStyles<AnimatedStyle<ViewStyle>>(
        styles.indicator,
        disabled ? own.chosenDisabled : own.chosen,
        { height: place?.height ?? 0, width: place?.width ?? 0 },
        motionStyle,
      )}
    />
  )
}

/**
 * Records a label's width off screen, for the basis. Built by a call rather
 * than written inline at the prop, which is what react-perf's
 * jsx-no-new-function-as-prop is after; the React Compiler memoises the
 * result on its inputs.
 */
function measureThen(
  setLabels: (
    update: (labels: ReadonlyMap<Key, number>) => ReadonlyMap<Key, number>,
  ) => void,
  key: Key,
) {
  return (event: LayoutChangeEvent) => {
    const { width } = event.nativeEvent.layout

    setLabels((labels) =>
      labels.get(key) === width ? labels : new Map(labels).set(key, width),
    )
  }
}

// A segment's name, where its label is plain text and the call site names it
// no other way: the label, named outright. iOS, Android and the web already
// leave the hidden copy out of the name, but Testing Library reads every text
// inside a pressable, hidden or not, so without this a test would read the
// label twice, as src/components/button's `nameOf` says. A call site's
// `aria-label` is spread after and wins; an `accessibilityLabel` or a
// labelling element turns this off, since Pressable reads `aria-label` ahead
// of `accessibilityLabel`.
function nameOf(
  children: ReactNode,
  {
    accessibilityLabel,
    accessibilityLabelledBy,
    'aria-label': ariaLabel,
    'aria-labelledby': ariaLabelledBy,
  }: Pick<
    PressableProps,
    | 'accessibilityLabel'
    | 'accessibilityLabelledBy'
    | 'aria-label'
    | 'aria-labelledby'
  >,
) {
  const named =
    accessibilityLabel !== undefined ||
    accessibilityLabelledBy !== undefined ||
    ariaLabel !== undefined ||
    ariaLabelledBy !== undefined
  return typeof children === 'string' && !named
    ? { 'aria-label': children }
    : undefined
}

/**
 * Records where a segment was laid out, then calls the call site's own
 * `onLayout`.
 */
function placeThen(
  onPlace: (key: Key, place: Place) => void,
  key: Key,
  onLayout: PressableProps['onLayout'],
) {
  return (event: LayoutChangeEvent) => {
    const { height, width, x, y } = event.nativeEvent.layout

    onPlace(key, { height, width, x, y })
    onLayout?.(event)
  }
}

// Whether a segment can ever draw a glyph, and so keeps room for one: a set
// that draws the check, or an icon of its own. A segment that never needs
// the slot keeps no room for it, which would be dead space in every segment.
function reservesGlyph(
  { children, icon }: SegmentedControlSegmentProps,
  showSelectedIcon: boolean,
) {
  return (showSelectedIcon && hasLabel(children)) || icon !== undefined
}

/** Records where the chosen container rests before it is moved. */
function restThen(setRest: (rest: Place) => void) {
  return (event: LayoutChangeEvent) => {
    const { height, width, x, y } = event.nativeEvent.layout

    setRest({ height, width, x, y })
  }
}

function samePlace(known: Place | undefined, place: Place) {
  return (
    known !== undefined &&
    known.height === place.height &&
    known.width === place.width &&
    known.x === place.x &&
    known.y === place.y
  )
}

/**
 * A row of two to five joined segments, of which one, or with
 * `selectionMode="multiple"` several, is chosen. Pass `selectedKeys` with
 * `onSelectionChange` to hold the choice, or `defaultSelectedKeys` to let the
 * set keep its own. Give every segment an `id`, which is the key the choice
 * is reported by.
 *
 * ```tsx
 * <SegmentedControl aria-label="Label" defaultSelectedKeys={['first']}>
 *   <SegmentedControl.Segment id="first">First item</SegmentedControl.Segment>
 *   <SegmentedControl.Segment id="second">Second item</SegmentedControl.Segment>
 * </SegmentedControl>
 * ```
 *
 * Name the set with `aria-label` or `aria-labelledby`, one of which the
 * props require. Choosing one is announced as a radio group, and choosing
 * several as a toolbar of buttons that each say whether they are selected.
 *
 * `style`, `ref` and `testID` land on the track.
 */
function SegmentedControl({
  children,
  defaultSelectedKeys,
  disallowEmptySelection,
  isDisabled = false,
  onSelectionChange,
  selectedKeys,
  selectionMode = 'single',
  // oxlint-disable-next-line typescript/no-deprecated -- read to warn and to keep the deprecated prop working
  showSelectedIcon = false,
  style,
  ...props
}: SegmentedControlProps) {
  const theme = useTheme()
  const role = useTypeRole('tBodySmall')
  const faces = useLabelFaces(theme)
  const single = selectionMode === 'single'
  const state = useToggleGroupState({
    defaultSelectedKeys,
    disallowEmptySelection: disallowEmptySelection ?? single,
    isDisabled,
    onSelectionChange,
    selectedKeys,
    selectionMode,
  })
  const segments = segmentsOf(children)
  const [labels, setLabels] = useState<ReadonlyMap<Key, number>>(new Map())
  const [places, setPlaces] = useState<ReadonlyMap<Key, Place>>(new Map())

  // The segment the chosen container is at in a set that chooses one, or
  // was last at, which it fades out at once the choice is cleared.
  const chosen = [...state.selectedKeys].at(0)
  const [held, setHeld] = useState(chosen)
  if (chosen !== undefined && chosen !== held) {
    setHeld(chosen)
  }
  // The segment the set opened on, until the choice first moves, which draws
  // the chosen container itself while the track's waits on the layout.
  const [opening, setOpening] = useState(chosen)
  if (opening !== undefined && opening !== chosen) {
    setOpening(undefined)
  }

  if (showSelectedIcon) {
    warnDeprecated(
      'SegmentedControl',
      'showSelectedIcon',
      "draws Material Design's check before a chosen label, which Kanso's segment does without. Leave it out",
    )
  }

  const basis = basisOf(segments, labels, showSelectedIcon, theme)
  const crowded = crowdedOf(segments, labels, places, showSelectedIcon, theme)
  const context = useMemo(
    () => ({
      basis,
      count: segments.length,
      crowded,
      onPlace: (key: Key, place: Place) => {
        setPlaces((current) =>
          samePlace(current.get(key), place)
            ? current
            : new Map(current).set(key, place),
        )
      },
      opening,
      places,
      selectionMode,
      showSelectedIcon,
      state,
    }),
    [
      basis,
      crowded,
      opening,
      places,
      segments.length,
      selectionMode,
      setPlaces,
      showSelectedIcon,
      state,
    ],
  )

  const segment = segments.find(({ props: own }) => own.id === (chosen ?? held))

  return (
    <View
      {...GROUP}
      hitSlop={trackReachOf(theme)}
      role={single ? 'radiogroup' : 'toolbar'}
      {...props}
      style={composeStyles<ViewStyle>(stylesOf(theme).track, style)}
    >
      {single ? (
        <Indicator
          disabled={isDisabled || segment?.props.isDisabled === true}
          place={
            segment === undefined ? undefined : places.get(segment.props.id)
          }
          selected={segment === undefined ? undefined : chosen}
        />
      ) : null}
      <GroupContext value={context}>{segments}</GroupContext>
      <View aria-hidden style={styles.measurer}>
        {segments.map(({ props: own }) =>
          hasLabel(own.children) ? (
            <NativeText
              key={own.id}
              numberOfLines={1}
              onLayout={measureThen(setLabels, own.id)}
              style={composeStyles<TextStyle>(role, faces.chosen)}
            >
              {own.children}
            </NativeText>
          ) : null,
        )}
      </View>
    </View>
  )
}

/**
 * One segment. Its `id` is the key the choice reports it by, and its label is
 * what names it. A chosen segment lifts onto Kanso's surface and turns its
 * label heavier; it draws its `icon`, if it has one, or the check in its
 * place where the set's deprecated `showSelectedIcon` asks for it. Renders
 * nothing outside a `SegmentedControl`.
 *
 * `style`, `ref` and `testID` land on the segment's `Pressable`.
 */
function SegmentedControlSegment({
  children,
  disableRipple = false,
  hitSlop: ownHitSlop,
  icon,
  id,
  isDisabled: ownDisabled = false,
  onBlur,
  onFocus,
  onHoverIn,
  onHoverOut,
  onLayout,
  onPress,
  onPressIn,
  onPressOut,
  style,
  ...props
}: SegmentedControlSegmentProps) {
  const theme = useTheme()
  const group = use(GroupContext)
  const role = useTypeRole('tBodySmall')

  const state = group?.state
  const several = group?.selectionMode === 'multiple'
  const showSelectedIcon = group?.showSelectedIcon ?? false
  const selected = state?.selectedKeys.has(id) ?? false
  const disabled = ownDisabled || state?.isDisabled === true
  const labelled = hasLabel(children)
  // The room for a glyph is read from the set's props rather than from what
  // is drawn, so a crowded set keeps the same room to give back.
  const reserves = reservesGlyph({ children, icon, id }, showSelectedIcon)
  // A crowded set draws no glyph beside a label. An icon alone is
  // untouched.
  const crowded = group?.crowded ?? false
  const checks = showSelectedIcon && labelled && !crowded
  const shown = crowded && labelled ? undefined : icon
  const glyph = selected && checks ? CHECK : (shown ?? null)
  const drawn = glyph !== null

  const { colors, radii, sizing, spacing } = theme
  const content = contentOf(theme, { disabled, selected })
  const corners = { borderRadius: radii.kansoPill }
  const own = stylesOf(theme)
  const faces = useLabelFaces(theme)

  // The room for a glyph, as the header sets it out: either side of the
  // label while nothing is drawn, all of it before the label once something
  // is, and the glyph alone before an icon with no label.
  const give = spacing.kansoLg - spacing.kansoSm
  const glyphSize = sizing[GLYPH_SIZE]
  const reserve = glyphSize + spacing.kansoSm
  const leading = reserves
    ? drawn
      ? give + (labelled ? reserve : glyphSize)
      : give + reserve / 2
    : give
  const leadingFloor = drawn ? (labelled ? reserve : glyphSize) : 0
  const trailing = reserves && !drawn ? give + reserve / 2 : give
  // The most the label takes: what is left of the segment once its edges,
  // its padding and a drawn glyph are taken out.
  const width = group?.places.get(id)?.width
  const room =
    width === undefined
      ? undefined
      : width -
        RULE_WIDTH * 2 -
        spacing.kansoSm * 2 -
        (drawn && labelled ? reserve : 0)

  const motion = useSegmentMotion({
    content,
    drawn,
    fades: several,
    filled: several ? selected : id === group?.opening,
    labelled,
    leading,
    leadingFloor,
    room,
    trailing,
  })

  const feedback = usePressFeedback({
    color: colors.ink,
    corners,
    disabled,
    disableRipple,
    kanso: true,
    onBlur,
    onFocus,
    onHoverIn,
    onHoverOut,
    onPressIn,
    onPressOut,
  })

  if (group === null) {
    return null
  }

  return (
    <Pressable
      role={several ? 'button' : 'radio'}
      {...(several ? toggleState(selected) : { 'aria-checked': selected })}
      {...nameOf(children, props)}
      {...props}
      {...feedback.handlers}
      disabled={disabled}
      hitSlop={ownHitSlop ?? SEGMENT_REACH}
      onLayout={placeThen(group.onPlace, id, onLayout)}
      onPress={toggleThen(group.state, id, onPress)}
      style={composeStyles<ViewStyle>(
        own.segment,
        labelled ? undefined : own.iconOnly,
        group.basis === undefined
          ? undefined
          : { flexGrow: 0, width: group.basis },
        feedback.ring,
        style,
      )}
    >
      <Animated.View
        style={composeStyles<AnimatedStyle<ViewStyle>>(
          styles.ownIndicator,
          disabled ? own.chosenDisabled : own.chosen,
          motion.fill,
        )}
      />
      {feedback.layer}
      <Animated.View
        style={composeStyles<AnimatedStyle<ViewStyle>>(
          styles.spacer,
          motion.leading,
        )}
      >
        {reserves ? (
          <Animated.View
            style={composeStyles<AnimatedStyle<ViewStyle>>(
              own.glyphSlot,
              motion.slot,
            )}
          >
            <IconStyleContext value={iconStyleOf(content, sizing)}>
              <View style={own.glyph}>{glyph}</View>
            </IconStyleContext>
          </Animated.View>
        ) : null}
        {reserves ? <Animated.View style={motion.gap} /> : null}
      </Animated.View>
      {labelled ? (
        <Animated.View
          style={composeStyles<AnimatedStyle<ViewStyle>>(
            styles.label,
            motion.room,
          )}
        >
          <Animated.Text
            numberOfLines={LABEL_LINES}
            style={composeStyles<AnimatedStyle<TextStyle>>(
              role,
              selected ? faces.chosen : faces.rest,
              styles.labelText,
              motion.label,
            )}
          >
            {children}
          </Animated.Text>
          <View {...HIDDEN_COPY} style={styles.labelCopy}>
            <NativeText
              numberOfLines={LABEL_LINES}
              style={composeStyles<TextStyle>(
                role,
                faces.chosen,
                styles.labelText,
              )}
            >
              {children}
            </NativeText>
          </View>
        </Animated.View>
      ) : null}
      <Animated.View
        style={composeStyles<AnimatedStyle<ViewStyle>>(
          styles.spacer,
          motion.trailing,
        )}
      />
    </Pressable>
  )
}

// What takes the hidden copy of a label at the chosen weight out of what a
// screen reader reads, on every platform, so the name is read once.
const HIDDEN_COPY = {
  accessibilityElementsHidden: true,
  'aria-hidden': true,
  importantForAccessibility: 'no-hide-descendants',
} as const

/**
 * The segments among a set's children, with any fragment between them opened,
 * so a set can take its segments as one fragment.
 */
function segmentsOf(
  children: ReactNode,
): ReactElement<SegmentedControlSegmentProps>[] {
  return Children.toArray(children).flatMap((child) => {
    if (!isValidElement<{ readonly children?: ReactNode }>(child)) {
      return []
    }
    if (child.type === Fragment) {
      return segmentsOf(child.props.children)
    }
    return isValidElement<SegmentedControlSegmentProps>(child) ? [child] : []
  })
}

/**
 * A press on a segment: the call site's own `onPress`, then the choice, which
 * chooses the segment, or clears it if it was chosen and the set allows that.
 */
function toggleThen(
  state: ToggleGroupState,
  key: Key,
  onPress: PressableProps['onPress'],
) {
  return (event: GestureResponderEvent) => {
    onPress?.(event)
    state.toggleKey(key)
  }
}

/**
 * What a segment eases: the room either side of its label and the glyph slot
 * between them over `durationShort2`, the label's colour and the most it
 * takes with them, and its own chosen container where it `fades`, in a set
 * that chooses several. All of it is there at once under reduced motion, and
 * the container is in a set that chooses one, where it only stands in for the
 * track's until the choice first moves.
 */
function useSegmentMotion({
  content,
  drawn,
  fades,
  filled,
  labelled,
  leading,
  leadingFloor,
  room,
  trailing,
}: {
  readonly content: string
  readonly drawn: boolean
  readonly fades: boolean
  readonly filled: boolean
  readonly labelled: boolean
  readonly leading: number
  readonly leadingFloor: number
  readonly room: number | undefined
  readonly trailing: number
}) {
  const { motion, sizing, spacing } = useTheme()
  const reduceMotion = useReducedMotion()
  const motionMode = useReduceMotion()
  const timing = {
    duration: motion.durationShort2,
    easing: Easing.bezier(...motion.easingStandard),
    reduceMotion: motionMode,
  }
  const gap = drawn && labelled ? spacing.kansoSm : 0
  const slot = drawn ? sizing[GLYPH_SIZE] : 0
  const opacity = filled ? 1 : 0

  return {
    fill: useAnimatedStyle(() => {
      'worklet'
      return {
        opacity: reduceMotion || !fades ? opacity : withTiming(opacity, timing),
      }
    }),
    // A view of its own rather than an end margin on the slot: under React
    // Native Web, Reanimated writes an animated style to the element without
    // the step that turns `marginEnd` into a side, so it would never arrive.
    gap: useAnimatedStyle(() => {
      'worklet'
      return { width: reduceMotion ? gap : withTiming(gap, timing) }
    }),
    label: useAnimatedStyle(() => {
      'worklet'
      return {
        color: reduceMotion ? content : withTiming(content, timing),
      }
    }),
    leading: useAnimatedStyle(() => {
      'worklet'
      return {
        minWidth: reduceMotion
          ? leadingFloor
          : withTiming(leadingFloor, timing),
        width: reduceMotion ? leading : withTiming(leading, timing),
      }
    }),
    room: useAnimatedStyle(() => {
      'worklet'
      return room === undefined
        ? {}
        : { maxWidth: reduceMotion ? room : withTiming(room, timing) }
    }),
    slot: useAnimatedStyle(() => {
      'worklet'
      return { width: reduceMotion ? slot : withTiming(slot, timing) }
    }),
    trailing: useAnimatedStyle(() => {
      'worklet'
      return { width: reduceMotion ? trailing : withTiming(trailing, timing) }
    }),
  }
}

SegmentedControl.Segment = SegmentedControlSegment

export { SegmentedControl, SegmentedControlSegment }
export type { SegmentedControlProps, SegmentedControlSegmentProps }
