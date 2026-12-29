import type { ComponentRef, ReactNode, Ref } from 'react'
import type {
  LayoutChangeEvent,
  StyleProp,
  TextStyle,
  ViewProps,
  ViewStyle,
} from 'react-native'

import { useCallback, useEffect, useState } from 'react'
import {
  AccessibilityInfo,
  Text as NativeText,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native'
import Animated, { useAnimatedProps } from 'react-native-reanimated'
import Svg, { Circle } from 'react-native-svg'

import { useForcedColors } from '../../field/contrast'
import { CheckCircleGlyph, PauseGlyph } from '../../glyphs'
import { HIDDEN } from '../../glyphs/hidden'
import { listSeparatorFor } from '../../i18n'
import { useLocaleOf } from '../../i18n/provider'
import { useEased } from '../../indicator'
import { scopeFor, useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { useTypeRole, useWeightFace } from '../../typography/roles'
import { StatusMark } from '../status-mark'

// A large ring with what it measures written inside: a clock counting down,
// or an amount toward a goal for the day. Kanso has no page for it and
// Material Design's progress indicators stop at a ring with nothing inside,
// so the measurements are the ones Kanso's design canvas draws, as kanso-ui's
// are, and the type and colour roles are Kanso's. It is a part of its own
// rather than a ProgressIndicator: that one is for work the app is doing, a
// 24 to 40dp spinner with nothing inside, and this one holds content, has
// states told by a glyph and a word, and is never a loading indicator.
//
// - `md` is the canvas's phone ring: 280dp across with a 14dp stroke and the
//   number in `t-figure-hero`, 64/72. `lg` is its wide-window ring: 340dp
//   with a 16dp stroke and the number in `t-figure-hero-large`, 76/84. The
//   stroke sits inside the box and flush with it, so a call site sizing or
//   placing the ring places the ring itself.
// - The track is the whole circle in `container`; the arc runs over it from
//   twelve o'clock, clockwise, for the value's share of the scale, drawn by
//   react-native-svg as a dash of that share of the circumference.
// - Inside, centred and stacked 4dp apart: the eyebrow in `t-label` and
//   `ink-muted`, the number in its style with tabular figures in `ink`, and
//   one line under it in `t-body-small` and `ink-muted`.
//
// The three states are told by more than colour:
//
// - `active`: the arc in `accent` with round caps, and the eyebrow opens on
//   the accent pill StatusMark draws for the thing happening now.
// - `paused`: the arc in `ink`, and the eyebrow opens on a pause glyph with
//   its word in `ink` at 600.
// - `done`: the whole circle in `ink`, whatever the value, and the eyebrow
//   opens on a check in a circle with its word in `ink` at 600.
//
// The drawing and everything inside are hidden from assistive technology,
// and the ring says it all as one element, in the call site's words joined
// by the locale's list joiner. As a `timer` it takes the timer role, named
// by the label, the eyebrow, the spoken value and the line under it, and is
// no live region, so neither TalkBack nor a browser speaks every second. As
// an `amount` it is a progress bar, named by the label, with its value and
// a value text of the eyebrow, the spoken value and the line under it.
//
// The ring never speaks a tick. When its `status` changes after the first
// render it says so once, its label and the eyebrow's words: through
// `announceForAccessibilityWithOptions`, queued, on iOS and Android, and
// through a polite live region beside the ring under React Native Web.
// Nothing is said as it mounts, and nothing when only the value moves.
//
// The arc moves to a new value over the short motion duration on the
// standard easing, and holds still under reduced motion. Its colour changes
// at once with the state, where web eases it over the same duration. Right
// to left, nothing is mirrored: a clock runs clockwise everywhere, and a ring
// filling toward a goal is read as a clock face; the words inside follow the
// layout's direction. Under forced colours, on the web build alone, the arc
// is in `Highlight` while active and `CanvasText` otherwise, and the track in
// `GrayText`.
//
// Enlarged text enlarges the ring with it. Its diameter grows with the
// number's size, the theme's and the device's font scale together, as web's
// is written in `em` of it, so nothing inside clips, and it never grows past
// its container's width. The number's size is capped at what fits the
// ring's width for its count of characters, with its line height, so a
// longer number, or one in a ring held to its container, is set smaller
// rather than running into the stroke. Nothing is truncated.

// What the ring last said of a change of state, counted so the same words
// said twice are a new announcement.
type Announcement = { readonly count: number; readonly words: string }

/** What the ring says to assistive technology. */
type ProgressRingKind = 'amount' | 'timer'

type ProgressRingProps = Omit<
  ViewProps,
  'accessibilityLabel' | 'aria-label' | 'children' | 'role' | 'style'
> & {
  /** The one line under the number, such as "Ends 3:00 pm". */
  readonly caption?: string
  /**
   * What the ring says to assistive technology. `amount`, the default, is a
   * value toward a goal, read as a progress bar with its value; `timer` is a
   * clock, read as a timer that does not speak as it counts. The drawing is
   * the same.
   * @default 'amount'
   */
  readonly kind?: ProgressRingKind
  /** The ring's name, such as "Practice session". */
  readonly label: string
  /**
   * The end of the scale.
   * @default 100
   */
  readonly maxValue?: number
  /**
   * The start of the scale.
   * @default 0
   */
  readonly minValue?: number
  readonly ref?: Ref<ComponentRef<typeof View>>
  /**
   * `md` is a 280dp ring for a phone, `lg` a 340dp one for a wide window.
   * Both grow with enlarged text, up to their container's width.
   * @default 'md'
   */
  readonly size?: ProgressRingSize
  /**
   * How it stands: `active`, the arc in the accent; `paused`, the arc in
   * ink with a pause glyph; `done`, the whole ring in ink with a check. A
   * change after the first render is announced once, with `statusLabel`.
   * @default 'active'
   */
  readonly status?: ProgressRingStatus
  /**
   * The words above the number, such as "Running", "Paused" or "Done". The
   * glyph beside them is hidden, so with `paused` and `done` they should say
   * the state.
   */
  readonly statusLabel?: string
  /** Lands on the ring, the box a layout positions. */
  readonly style?: StyleProp<ViewStyle>
  /**
   * How far the arc runs, between `minValue` and `maxValue`.
   * @default 0
   */
  readonly value?: number
  /** The number drawn inside, such as "28:00". */
  readonly valueLabel: string
  /**
   * What a screen reader hears for the number, where the drawn one reads
   * badly: "28 minutes left" for "28:00". Defaults to `valueLabel`.
   */
  readonly valueText?: string
}

type ProgressRingSize = 'lg' | 'md'

type ProgressRingStatus = 'active' | 'done' | 'paused'

// Each size's diameter and stroke at the default text size, from the canvas,
// and the type style its number is set in. The circle is drawn in a viewBox
// of the diameter, so the stroke scales with the ring.
const GEOMETRY = {
  lg: { diameter: 340, role: 'tFigureHeroLarge', stroke: 16 },
  md: { diameter: 280, role: 'tFigureHero', stroke: 14 },
} as const

// The number's size: the style's, capped so the number fits the share of the
// ring's width it may take, FIT of it, as web's is, which leaves the corners
// of the figures clear of the stroke. Roboto Mono gives every character an
// advance of 0.6em, so the number is that times its characters wide, and the
// cap is written from the count: up to six characters, "28:00" or "10,000",
// keep their style's size at rest in either size; "1:28:00" is set smaller;
// and at twice the text in a ring held to its container each is set to what
// the ring can hold. The advance is Roboto Mono's alone: digits it lacks,
// such as Arabic-Indic ones, fall back to another face whose widths the cap
// does not know, which a five-character number still fits.
const FIT = 0.83
const ADVANCE = 0.6

const GAP = 4
// The share of the ring's width the words above and below the number wrap
// within, as web's 12% padding either side leaves them.
const WORDS = '76%'
const GLYPH = 18
const WORD_WEIGHT = 600

// No overrides, as one object for good, so the default theme is resolved
// once; see defaultSizeOf.
const DEFAULT_OVERRIDES = {}

const AnimatedCircle = Animated.createAnimatedComponent(Circle)

const ATOMIC = { 'aria-atomic': true } as const

const styles = StyleSheet.create({
  // Under React Native Web the change of state is said through a live
  // region, which is drawn nowhere and still read.
  announcement: {
    height: 1,
    opacity: 0,
    overflow: 'hidden',
    pointerEvents: 'none',
    position: 'absolute',
    width: 1,
  },
  content: {
    alignItems: 'center',
    bottom: 0,
    gap: GAP,
    justifyContent: 'center',
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  drawing: {
    height: '100%',
    left: 0,
    position: 'absolute',
    top: 0,
    transform: [{ rotate: '-90deg' }],
    width: '100%',
  },
  eyebrow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: GAP,
    maxWidth: WORDS,
  },
  root: {
    aspectRatio: 1,
    maxWidth: '100%',
  },
  // The caption is held to the eyebrow's width, while the number, whose cap
  // keeps it clear of the stroke, may take more of the ring's.
  text: {
    maxWidth: WORDS,
    textAlign: 'center',
  },
  // The eyebrow's word wraps inside the row beside its mark.
  word: {
    flexShrink: 1,
  },
})

const themed = themedStyles(({ colors }) =>
  StyleSheet.create({
    caption: { color: colors.inkMuted },
    eyebrow: { color: colors.inkMuted },
    number: { color: colors.ink, fontVariant: ['tabular-nums'] },
    word: { color: colors.ink },
  }),
)

// The style's size at the default text size, which the canvas's diameters
// are drawn for. The type is the same in both schemes and under every
// product theme, so it is read once, from the light defaults.
function defaultSizeOf(size: ProgressRingSize) {
  const { typography } = scopeFor('light', DEFAULT_OVERRIDES).theme
  return typography[`${GEOMETRY[size].role}Size`]
}

/**
 * A large ring with its value written inside: a clock counting down, or an
 * amount toward a goal. The arc is in the accent while active, in ink with a
 * pause glyph while paused, and a whole ring in ink with a check when done.
 *
 * ```tsx
 * <ProgressRing
 *   caption="Ends 3:00 pm"
 *   kind="timer"
 *   label="Practice session"
 *   maxValue={50}
 *   statusLabel="Running"
 *   value={22}
 *   valueLabel="28:00"
 *   valueText="28 minutes left"
 * />
 * ```
 */
function ProgressRing({
  caption,
  kind = 'amount',
  label,
  maxValue = 100,
  minValue = 0,
  onLayout,
  size = 'md',
  status = 'active',
  statusLabel,
  style,
  value = 0,
  valueLabel,
  valueText,
  ...props
}: ProgressRingProps) {
  const theme = useTheme()
  const { colors, motion, typography } = theme
  const own = themed(theme)
  const forced = useForcedColors()
  const { fontScale } = useWindowDimensions()
  const separator = listSeparatorFor(useLocaleOf(undefined))
  const spoken = valueText ?? valueLabel
  const geometry = GEOMETRY[size]

  const numberRole = useTypeRole(geometry.role)
  const labelRole = useTypeRole('tLabel')
  const captionRole = useTypeRole('tBodySmall')
  const wordFace = useWeightFace('tLabel', WORD_WEIGHT)

  // Says a change of state once, and nothing as the ring mounts: the words
  // are kept as the status changes, and said from there.
  const [seen, setSeen] = useState(status)
  const [announced, setAnnounced] = useState<Announcement>()
  if (seen !== status) {
    setSeen(status)
    setAnnounced({
      count: (announced?.count ?? 0) + 1,
      words: [label, statusLabel]
        .filter((part) => part !== undefined && part !== '')
        .join(separator),
    })
  }
  useEffect(() => {
    if (
      announced !== undefined &&
      (Platform.OS === 'ios' || Platform.OS === 'android')
    ) {
      AccessibilityInfo.announceForAccessibilityWithOptions(announced.words, {
        queue: true,
      })
    }
  }, [announced])

  // The ring's diameter grows with the number's size, the theme's and the
  // device's scale together; its width, once laid out, is what the number
  // is capped to.
  const styleSize = typography[`${geometry.role}Size`]
  const styleLine = typography[`${geometry.role}LineHeight`]
  const diameter =
    geometry.diameter * fontScale * (styleSize / defaultSizeOf(size))
  const [width, setWidth] = useState<number>()
  const ringWidth = width ?? diameter
  const measure = useCallback(
    (event: LayoutChangeEvent) => {
      setWidth(event.nativeEvent.layout.width)
      onLayout?.(event)
    },
    [onLayout],
  )

  // Text is drawn at its size times the font scale, so the cap is divided
  // by it; the line height keeps the style's share of the size.
  const cap =
    (ringWidth * FIT) / (Math.max(1, valueLabel.length) * ADVANCE) / fontScale
  const numberSize = Math.min(styleSize, cap)
  const numberLine = Math.min(styleLine, (styleLine / styleSize) * numberSize)

  const share = shareOf(status, value, minValue, maxValue)
  const { stroke } = geometry
  const centre = geometry.diameter / 2
  const radius = (geometry.diameter - stroke) / 2
  const circumference = 2 * Math.PI * radius

  const easing = motion.easingStandard
  const shown = useEased(share, {
    duration: motion.durationShort3,
    easing,
  })
  const arcProps = useAnimatedProps(() => {
    'worklet'
    return { strokeDashoffset: circumference * (1 - shown.get()) }
  })

  const arcColor = forced
    ? status === 'active'
      ? 'Highlight'
      : 'CanvasText'
    : status === 'active'
      ? colors.accent
      : colors.ink
  const trackColor = forced ? 'GrayText' : colors.container
  const glyphColor = forced ? 'CanvasText' : colors.ink

  const words = (parts: readonly (string | undefined)[]) =>
    parts.filter((part) => part !== undefined && part !== '').join(separator)

  const semantics =
    kind === 'timer'
      ? ({
          'aria-label': words([label, statusLabel, spoken, caption]),
          'aria-live': 'off',
          role: 'timer',
        } as const)
      : ({
          'aria-label': label,
          'aria-valuemax': maxValue,
          'aria-valuemin': minValue,
          'aria-valuenow': Math.min(maxValue, Math.max(minValue, value)),
          'aria-valuetext': words([statusLabel, spoken, caption]),
          role: 'progressbar',
        } as const)

  let opening: ReactNode
  if (status === 'active') {
    opening = <StatusMark shape="pill" state="now" />
  } else if (status === 'paused') {
    opening = (
      <PauseGlyph
        color={glyphColor}
        size={GLYPH}
        testID="progress-ring-glyph"
      />
    )
  } else {
    opening = (
      <CheckCircleGlyph
        color={glyphColor}
        size={GLYPH}
        testID="progress-ring-glyph"
      />
    )
  }

  return (
    <>
      <View
        {...props}
        {...semantics}
        accessible
        onLayout={measure}
        style={composeStyles<ViewStyle>(
          styles.root,
          { width: diameter },
          style,
        )}
      >
        <Svg
          {...HIDDEN}
          style={styles.drawing}
          testID="progress-ring-drawing"
          viewBox={`0 0 ${String(geometry.diameter)} ${String(geometry.diameter)}`}
        >
          <Circle
            cx={centre}
            cy={centre}
            fill="none"
            r={radius}
            stroke={trackColor}
            strokeWidth={stroke}
            testID="progress-ring-track"
          />
          {share > 0 ? (
            <AnimatedCircle
              animatedProps={arcProps}
              cx={centre}
              cy={centre}
              fill="none"
              r={radius}
              stroke={arcColor}
              strokeDasharray={`${String(circumference)} ${String(circumference)}`}
              strokeLinecap={status === 'done' ? 'butt' : 'round'}
              strokeWidth={stroke}
              testID="progress-ring-arc"
            />
          ) : null}
        </Svg>
        <View {...HIDDEN} style={styles.content}>
          {statusLabel === undefined ? null : (
            <View style={styles.eyebrow}>
              {opening}
              <NativeText
                style={composeStyles<TextStyle>(
                  labelRole,
                  styles.word,
                  own.eyebrow,
                  status === 'active' ? undefined : wordFace,
                  status === 'active' ? undefined : own.word,
                )}
              >
                {statusLabel}
              </NativeText>
            </View>
          )}
          <NativeText
            style={composeStyles<TextStyle>(numberRole, own.number, {
              fontSize: numberSize,
              lineHeight: numberLine,
            })}
            testID="progress-ring-number"
          >
            {valueLabel}
          </NativeText>
          {caption === undefined ? null : (
            <NativeText
              style={composeStyles<TextStyle>(
                captionRole,
                own.caption,
                styles.text,
              )}
            >
              {caption}
            </NativeText>
          )}
        </View>
      </View>
      {Platform.OS === 'web' ? (
        <View aria-live="polite" {...ATOMIC} style={styles.announcement}>
          {announced === undefined ? null : (
            <NativeText key={announced.count}>{announced.words}</NativeText>
          )}
        </View>
      ) : null}
    </>
  )
}

// The value's share of the scale, from nothing to the whole of it; a whole
// ring when done.
function shareOf(
  status: ProgressRingStatus,
  value: number,
  minValue: number,
  maxValue: number,
) {
  if (status === 'done') {
    return 1
  }
  const span = maxValue - minValue
  return span > 0 ? Math.min(1, Math.max(0, (value - minValue) / span)) : 0
}

export { ProgressRing }
export type {
  ProgressRingKind,
  ProgressRingProps,
  ProgressRingSize,
  ProgressRingStatus,
}
