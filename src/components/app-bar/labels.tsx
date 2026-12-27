import type { ContextType, ReactElement, ReactNode } from 'react'
import type { ViewStyle } from 'react-native'
import type { AnimatedStyle, SharedValue } from 'react-native-reanimated'

import { use, useCallback, useMemo, useState } from 'react'
import { StyleSheet } from 'react-native'
import Animated, { useAnimatedStyle } from 'react-native-reanimated'

import type { ButtonLabels } from '../../button/slots'
import type { Room } from './fit'

import { ButtonTooltipContext } from '../../button/slots'
import { refsOf } from '../../ref'
import { composeStyles } from '../../theme/styles'
import { Tooltip } from '../tooltip'

// What an app bar needs for the buttons in its trailing slot that give up their
// label while it is collapsed: `collapsesLabel` in Button.
//
// **The title's room is the one the buttons leave as their icons, at every
// moment.** A view beside the slot takes back, with a negative margin, the
// width the labels have, frame for frame, so a slot with its labels reaches
// over the empty middle of the top bar rather than narrowing it. The title is
// then laid out and fitted once, and no frame of a label going or coming back
// lays it out again.
//
// **The label goes and comes in one timed motion**, `duration-medium1`, as the
// two headlines start to change over, rather than by the scroll's own step: a
// label half shown is no state to rest in. Compose's extended FAB is one state
// or the other as well. The row's headline comes in only once the label has
// gone, and a label comes back only where that headline is clear, since a
// figure part covered reads as another figure.

type Labels = {
  /** What the bar tells its buttons. */
  readonly context: ButtonLabels
  /** Whether there is a label to give up. */
  readonly some: boolean
}

type LabelsOptions = {
  /** Whether the bar has a page head to collapse. */
  readonly collapses: boolean
  /** Whether the bar has collapsed far enough for the labels to go. */
  readonly isPast: boolean
  /** Whether a change moves; one that does not is drawn at once. */
  readonly moves: boolean
  readonly open: SharedValue<number>
  readonly room: Room
  /** Where the labels' widths are kept: `useLabelWidths`. */
  readonly widths: LabelWidths
}

type LabelWidths = {
  readonly register: (id: string, width: number) => void
  /** The labels' widths together, in dp. */
  readonly total: number
}

const NONE: ReadonlyMap<string, number> = new Map()

const styles = StyleSheet.create({
  reach: { pointerEvents: 'none' },
})

function isTightFor(total: number, room: Room): boolean {
  return total > 0 && room.isCurrent && room.width > 0 && total > room.width
}

// A tooltip around the button already, which the call site gives, stays the
// one that opens unless it is disabled. Both keep the button's node, whichever
// opens, since they can change places.
function KeepTooltip({
  children,
  value,
}: {
  readonly children: ReactNode
  readonly value: ContextType<typeof ButtonTooltipContext>
}) {
  const own = use(ButtonTooltipContext)
  const both = useMemo(() => {
    const opens = value?.onLongPress === undefined ? own : value
    return opens === null
      ? null
      : { ...opens, ref: refsOf(value?.ref, own?.ref) }
  }, [own, value])
  return <ButtonTooltipContext value={both}>{children}</ButtonTooltipContext>
}

function nameButton(
  button: ReactElement,
  name: string | undefined,
  isIcon: boolean,
) {
  return (
    <Named isIcon={isIcon} name={name}>
      {button}
    </Named>
  )
}

function Named({
  children,
  isIcon,
  name,
}: {
  readonly children: ReactNode
  readonly isIcon: boolean
  readonly name: string | undefined
}) {
  const around = use(ButtonTooltipContext)
  return (
    <Tooltip
      isDisabled={
        !isIcon || name === undefined || around?.onLongPress !== undefined
      }
      label={name ?? ''}
    >
      <KeepTooltip value={around}>{children}</KeepTooltip>
    </Tooltip>
  )
}

/**
 * Takes the width of the labels back from the slot after it, and its own share
 * of the row's gap. Half of it at each side, so it is the same in either
 * direction of layout. Drawn anew, with a key, as `total` or `at` changes.
 */
function Reach({
  at,
  gap,
  open,
  total,
}: Pick<ButtonLabels, 'at' | 'open'> & {
  readonly gap: number
  readonly total: number
}) {
  const style = useAnimatedStyle((): ViewStyle => {
    'worklet'
    const margin = -((at ?? open.get()) * total + gap) / 2
    return { marginLeft: margin, marginRight: margin }
  })

  return (
    <Animated.View
      style={composeStyles<AnimatedStyle<ViewStyle>>(styles.reach, style)}
      testID="app-bar-reach"
    />
  )
}

function useLabels({
  collapses,
  isPast,
  moves,
  open,
  room,
  widths: { register, total },
}: LabelsOptions): Labels {
  // A row with no room for the labels on one line even at the top, as large
  // text in a narrow window may leave it, has the buttons as their icons there
  // too: a label that wrapped would make the bar taller with it than without.
  const isTight = isTightFor(total, room)
  const isCollapsed = collapses && (isPast || isTight)
  const settled = isCollapsed ? 0 : 1
  const [held, setHeld] = useState({ isTight, rest: settled, total })
  if (held.isTight !== isTight || held.total !== total) {
    setHeld({ isTight, rest: settled, total })
  }

  return {
    context: {
      at: moves && !isTight ? null : settled,
      collapses,
      isCollapsed,
      name: nameButton,
      open,
      register,
      rest: held.rest,
    },
    some: total > 0,
  }
}

/**
 * How wide the labels of the slot's buttons are. `onRegister` hears of each
 * button that is there, before the width it tells is kept.
 */
function useLabelWidths(onRegister?: () => void): LabelWidths {
  const [widths, setWidths] = useState(NONE)
  const register = useCallback(
    (id: string, width: number) => {
      onRegister?.()
      setWidths((now) => {
        if ((now.get(id) ?? 0) === width) {
          return now
        }
        const next = new Map(now)
        if (width === 0) {
          next.delete(id)
        } else {
          next.set(id, width)
        }
        return next
      })
    },
    [onRegister],
  )

  return {
    register,
    total: [...widths.values()].reduce((sum, width) => sum + width, 0),
  }
}

export { isTightFor, Reach, useLabels, useLabelWidths }
