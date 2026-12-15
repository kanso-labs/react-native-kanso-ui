import type { ComponentRef, Key, ReactNode, Ref } from 'react'
import type {
  LayoutChangeEvent,
  StyleProp,
  TextStyle,
  ViewProps,
  ViewStyle,
} from 'react-native'

import { useCallback, useState } from 'react'
import {
  Text as NativeText,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native'

import { useClipboardAvailable } from '../../clipboard'
import { CopyAnnouncement, CopyButton, useCopy } from '../../copy'
import { GROUP } from '../../group'
import { useMessages } from '../../i18n/provider'
import { TARGET_SIZE } from '../../press'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { useTypeRole, useWeightFace } from '../../typography/roles'

// Label and value pairs, for the details of one thing, as kanso-ui's
// KeyValueList draws them: a token's access and expiry, a build's version
// and licence, what a connected app may do. No Material Design page draws
// one, so the measurements are the ones Kanso's design canvas draws its
// details at, and the type and colour roles are Kanso's, the row's meta
// line's in particular.
//
// - The label column and the value column 12dp (`md`) apart, and the pairs
//   4dp (`xs`) apart. Text is 13/18 at the regular weight, which is
//   `t-label`'s size and line height with the weight set, since Kanso's
//   scale has no regular role at 13; the meta line under a row's title takes
//   the same pair. The label is in `ink-muted`, the value in `ink`.
// - The label column is at least 96dp, the canvas's width, so short labels
//   line up where it puts them. It grows to the widest label up to 40% of
//   the list, and a label wider than that wraps. React Native has no grid,
//   so the column lines up by measure, as BarChart's rows do: every label is
//   laid out once on one line in a copy nobody sees, and every label is
//   given the widest one's width, from the floor to the cap.
// - A value wraps rather than overflowing, and is never cut short: nothing
//   in the list takes `numberOfLines`, so a device's largest text sizes grow
//   the pair instead. One marked `isFigure` is set in `t-figure-small`, the
//   mono face with tabular figures: whether "2.8.1" is a figure and "2
//   passkeys" words is the call site's to say, not something to guess from
//   the digits.
// - A Tag after a value sits 8dp (`sm`) from it and wraps with it, 4dp
//   under it. It has a slot of its own because a value is inline content: a
//   gap the list put between a value's children would split `Read and
//   <Text>change</Text>` apart too.
// - A pair given `copyValue` ends in a Copy button, CopyField's, drawn from
//   src/copy so the two say and do the same, 8dp (`sm`) past the value. Its
//   48dp touch target is in the layout rather than a `hitSlop` past the
//   button, since Android delivers no touch outside a view's parent: the
//   button sits centred in a cell 48dp tall, so a pair with a Copy button is
//   48dp tall where web's is the button's 32. The value's first line is
//   centred on the button beside it, and on the button's line when the
//   label stands above the value. In an app without expo-clipboard the pair
//   draws no button, as CopyField does.
//
// **Beside on a wide list, above on a narrow one.** Web asks a container
// query; React Native takes the list's width from its own layout and the
// same rule: below 286dp, or below 22 times the list's own 13dp text,
// whichever is wider, each label stands above its value, with 12dp (`md`)
// between pairs instead of 4. The text is the list's as drawn, the type
// role's size times the device's font scale, so at twice the text the list
// stacks at twice the width, which is when the label column would otherwise
// take most of the row. Timeline's time column answers the same question
// with the same rule. The first render draws the labels beside their values
// at the floor, and the list measures itself once laid out and again
// whenever its width or its words change size.
//
// **A screen reader reads each pair as one element**, label then value, the
// Tag's words included, then the pair's Copy button. There is no `dl`: each
// pair's label and value sit in one `accessible` view, which VoiceOver and
// TalkBack read by joining the text inside it, so the name is the drawn
// text rather than a copy of it. The Copy button is a sibling of that view
// rather than inside it, since an `accessible` view hides what is inside it
// from focus. The button is named "Copy" and the pair's label, "Copy Token
// ID", and "Copied Token ID" while it confirms; the value stays out of the
// name, since a token should not be read aloud. The confirmation is
// announced through `announceForAccessibility` on iOS and Android, and
// through a polite live region under React Native Web. A name for the whole
// list makes the root a named group; an empty one names nothing and makes
// none.
//
// Right to left, the rows lay out by the direction, so the label column is
// at the right and the Copy button at the left end. Nothing moves, so there
// is nothing to stop under reduced motion, and the text takes no colour a
// forced-colours mode would have to replace.

// The canvas's label column, which is the column's floor; its cap as a share
// of the list.
const LABEL_FLOOR = 96
const LABEL_SHARE = 0.4

// Stacked: narrower than 286dp, or than 22 of the list's own text.
const STACKED_FLOOR = 286
const STACKED_EMS = 22

const TABULAR: TextStyle['fontVariant'] = ['tabular-nums']

// What hides a part from a screen reader on every platform.
const HIDDEN = {
  accessibilityElementsHidden: true,
  'aria-hidden': true,
  importantForAccessibility: 'no-hide-descendants',
} as const

type KeyValueListItem = {
  /**
   * The text the pair's Copy button puts on the clipboard. With it, the pair
   * ends in a Copy button named with its label, "Copy Token ID", which
   * confirms and announces as CopyField's does.
   */
  readonly copyValue?: string
  /** React's key for the pair. Defaults to its index. */
  readonly id?: Key
  /**
   * Whether the value is a figure, a version, an amount, an identifier, set
   * in the mono figure style with tabular figures. Defaults to `false`.
   */
  readonly isFigure?: boolean
  /**
   * The label, such as "Access". A string, since it also names the pair's
   * Copy button.
   */
  readonly label: string
  /**
   * A Tag drawn after the value, such as one saying the value expires soon.
   * The two sit 8dp apart and wrap together.
   */
  readonly tag?: ReactNode
  /**
   * The value. Usually text, drawn inside the list's Text, so a nested
   * `Text` takes its style; it wraps where it is long.
   */
  readonly value: ReactNode
}

type KeyValueListProps = Omit<ViewProps, 'children'> & {
  /**
   * A name for the list, for a screen with more than one, which makes the
   * root a named group. An empty string names nothing and makes no group.
   */
  readonly 'aria-label'?: string
  /** What names the list, for a screen with more than one. As `aria-label`. */
  readonly 'aria-labelledby'?: string
  /** The pairs, in reading order. */
  readonly items: readonly KeyValueListItem[]
  readonly ref?: Ref<ComponentRef<typeof View>>
}

const styles = StyleSheet.create({
  // The cell a Copy button sits in, its 48dp target in the layout.
  copy: {
    justifyContent: 'center',
    minHeight: TARGET_SIZE,
  },
  // A pair's label and value, the one element a screen reader reads.
  item: {
    flexBasis: 0,
    flexGrow: 1,
    minWidth: 0,
  },
  itemBeside: {
    alignItems: 'baseline',
    flexDirection: 'row',
  },
  // One pair: its label and value, and the Copy cell at its end.
  pair: {
    flexDirection: 'row',
  },
  pairBeside: {
    alignItems: 'flex-start',
  },
  pairStacked: {
    alignItems: 'flex-end',
  },
  root: {
    minWidth: 0,
  },
  // Holds the copies the measure reads: wide enough that none wraps, at no
  // size, and clipped away.
  ruler: {
    height: 0,
    left: 0,
    opacity: 0,
    overflow: 'hidden',
    position: 'absolute',
    top: 0,
    width: 0,
  },
  rulerInner: {
    alignItems: 'flex-start',
    width: 100_000,
  },
  // A value that wraps gives up width rather than pushing its tag or the
  // Copy button out of the list.
  value: {
    flexShrink: 1,
    minWidth: 0,
  },
})

const stylesOf = themedStyles(({ colors, spacing }) =>
  StyleSheet.create({
    // The value and its tag, which wrap together.
    content: {
      alignItems: 'baseline',
      columnGap: spacing.kansoSm,
      flexDirection: 'row',
      flexWrap: 'wrap',
      rowGap: spacing.kansoXs,
    },
    contentBeside: {
      flexBasis: 0,
      flexGrow: 1,
      minWidth: 0,
    },
    itemBeside: {
      columnGap: spacing.kansoMd,
    },
    label: {
      color: colors.inkMuted,
    },
    pair: {
      columnGap: spacing.kansoSm,
    },
    rootBeside: {
      rowGap: spacing.kansoXs,
    },
    rootStacked: {
      rowGap: spacing.kansoMd,
    },
    value: {
      color: colors.ink,
    },
  }),
)

/**
 * Label and value pairs for the details of one thing: the label beside its
 * value on a wide list, above it on a narrow one. A value can be a figure,
 * carry a Tag, or end in a Copy button.
 *
 * ```tsx
 * <KeyValueList
 *   items={[
 *     { label: 'Access', value: 'Read only' },
 *     { isFigure: true, label: 'Version', value: '2.8.1' },
 *     { copyValue: 'a1b2c3', isFigure: true, label: 'Token ID', value: 'a1b2c3' },
 *   ]}
 * />
 * ```
 *
 * The list takes the width its container gives it, and decides from that
 * width whether its labels sit beside their values. `style`, `ref` and
 * `testID` land on the root.
 */
function KeyValueList({
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  items,
  onLayout,
  style,
  ...props
}: KeyValueListProps) {
  const theme = useTheme()
  const own = stylesOf(theme)
  const { fontScale } = useWindowDimensions()
  const [width, setWidth] = useState<null | number>(null)
  const [widths, setWidths] = useState<readonly (number | undefined)[]>([])
  const labelRole = useTypeRole('tLabel')
  const regular = useWeightFace('tLabel', theme.typography.weightRegular)
  const figureRole = useTypeRole('tFigureSmall')
  const count = items.length

  // A group only when it has a name: an unnamed group says nothing a reader
  // needs. An empty string names nothing, so it counts as no name.
  const label = ariaLabel === '' ? undefined : ariaLabel
  const labelledBy = ariaLabelledBy === '' ? undefined : ariaLabelledBy
  const named = label !== undefined || labelledBy !== undefined

  const measure = useCallback(
    (event: LayoutChangeEvent) => {
      const next = event.nativeEvent.layout.width
      setWidth((known) => (known === next ? known : next))
      onLayout?.(event)
    },
    [onLayout],
  )

  const measureLabel = useCallback((index: number, next: number) => {
    setWidths((known) => {
      if (known[index] === next) {
        return known
      }
      const list = [...known]
      list[index] = next
      return list
    })
  }, [])

  // See the comment at the top: the breakpoint in the list's own text, and
  // the label column from its floor to its cap.
  const textSize = theme.typography.tLabelSize * fontScale
  const stacked =
    width !== null && width < Math.max(STACKED_FLOOR, STACKED_EMS * textSize)
  const widest = widestOf(widths, count)
  const labelWidth = Math.max(
    LABEL_FLOOR,
    Math.min(
      Math.ceil(widest ?? 0),
      width === null ? LABEL_FLOOR : width * LABEL_SHARE,
    ),
  )
  // The line the value is drawn in: a figure's role, or the label's.
  const lineHeight = theme.typography.tLabelLineHeight * fontScale
  const figureLineHeight = theme.typography.tFigureSmallLineHeight * fontScale

  const labelStyle = composeStyles<TextStyle>(labelRole, regular, own.label)
  const valueStyle = composeStyles<TextStyle>(
    labelRole,
    regular,
    own.value,
    styles.value,
  )
  const figureStyle = composeStyles<TextStyle>(valueStyle, figureRole, {
    fontVariant: TABULAR,
  })

  return (
    <View
      {...(named ? GROUP : undefined)}
      aria-label={label}
      aria-labelledby={labelledBy}
      role={named ? 'group' : undefined}
      {...props}
      onLayout={measure}
      style={composeStyles<ViewStyle>(
        styles.root,
        stacked ? own.rootStacked : own.rootBeside,
        style,
      )}
    >
      {items.map((item, index) => (
        <Pair
          item={item}
          key={item.id ?? index}
          labelStyle={composeStyles<TextStyle>(
            labelStyle,
            stacked ? undefined : { width: labelWidth },
          )}
          lineHeight={item.isFigure === true ? figureLineHeight : lineHeight}
          stacked={stacked}
          valueStyle={item.isFigure === true ? figureStyle : valueStyle}
        />
      ))}
      {count === 0 ? null : (
        <View
          {...HIDDEN}
          pointerEvents="none"
          style={styles.ruler}
          testID="key-value-list-ruler"
        >
          <View style={styles.rulerInner}>
            {items.map((item, index) => (
              <Ruled
                index={index}
                key={item.id ?? index}
                onWidth={measureLabel}
                style={labelStyle}
              >
                {item.label}
              </Ruled>
            ))}
          </View>
        </View>
      )}
    </View>
  )
}

/** One pair: its label and value as one element, and its Copy button. */
function Pair({
  item,
  labelStyle,
  lineHeight,
  stacked,
  valueStyle,
}: {
  readonly item: KeyValueListItem
  readonly labelStyle: StyleProp<TextStyle>
  readonly lineHeight: number
  readonly stacked: boolean
  readonly valueStyle: StyleProp<TextStyle>
}) {
  const own = stylesOf(useTheme())
  const available = useClipboardAvailable()
  const hasCopy = item.copyValue !== undefined && available
  const [cell, setCell] = useState<number>(TARGET_SIZE)

  const measureCell = useCallback((event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.height
    setCell((known) => (known === next ? known : next))
  }, [])

  // The value's line centred on the Copy button: its first line beside the
  // label, and its last, under the label, when stacked, at the line height
  // of the role the value is drawn in. A Tag taller than that line, beside a
  // value with a Copy button, lifts the value to its baseline, so the line
  // sits a little below the button's middle there.
  const inset = hasCopy ? Math.max(0, (cell - lineHeight) / 2) : 0
  const centred: undefined | ViewStyle =
    inset === 0
      ? undefined
      : stacked
        ? { paddingBottom: inset }
        : { paddingTop: inset }

  return (
    <View
      style={composeStyles<ViewStyle>(
        styles.pair,
        own.pair,
        stacked ? styles.pairStacked : styles.pairBeside,
      )}
      testID="key-value-list-pair"
    >
      <View
        accessible
        style={composeStyles<ViewStyle>(
          styles.item,
          stacked ? undefined : styles.itemBeside,
          stacked ? undefined : own.itemBeside,
          centred,
        )}
        testID="key-value-list-item"
      >
        <NativeText style={labelStyle} testID="key-value-list-label">
          {item.label}
        </NativeText>
        <View
          style={composeStyles<ViewStyle>(
            own.content,
            stacked ? undefined : own.contentBeside,
          )}
          testID="key-value-list-content"
        >
          <NativeText style={valueStyle} testID="key-value-list-value">
            {item.value}
          </NativeText>
          {item.tag}
        </View>
      </View>
      {hasCopy ? (
        <View
          onLayout={measureCell}
          style={styles.copy}
          testID="key-value-list-copy"
        >
          <PairCopy label={item.label} value={item.copyValue ?? ''} />
        </View>
      ) : null}
    </View>
  )
}

/** A pair's Copy button and, under React Native Web, its live region. */
function PairCopy({
  label,
  value,
}: {
  readonly label: string
  readonly value: string
}) {
  const messages = useMessages()
  const { confirmation, onPress } = useCopy({
    copiedLabel: messages.copied,
    value,
  })

  return (
    <>
      <CopyButton
        copied={confirmation !== undefined}
        copiedLabel={messages.copied}
        copyLabel={messages.copy}
        name={label}
        onPress={onPress}
      />
      <CopyAnnouncement
        confirmation={confirmation}
        copiedLabel={messages.copied}
      />
    </>
  )
}

/** A copy of a label the measure reads, on one line. */
function Ruled({
  children,
  index,
  onWidth,
  style,
}: {
  readonly children: string
  readonly index: number
  readonly onWidth: (index: number, width: number) => void
  readonly style: StyleProp<TextStyle>
}) {
  const measure = useCallback(
    (event: LayoutChangeEvent) => {
      onWidth(index, event.nativeEvent.layout.width)
    },
    [index, onWidth],
  )

  return (
    <NativeText
      onLayout={measure}
      style={style}
      testID={`key-value-list-ruler-${String(index)}`}
    >
      {children}
    </NativeText>
  )
}

// The widest of the measured labels, once every one of the `count` has been
// measured; `undefined` until then.
function widestOf(widths: readonly (number | undefined)[], count: number) {
  let widest = 0
  for (let index = 0; index < count; index += 1) {
    const width = widths[index]
    if (width === undefined) {
      return undefined
    }
    widest = Math.max(widest, width)
  }
  return widest
}

export { KeyValueList }
export type { KeyValueListItem, KeyValueListProps }
