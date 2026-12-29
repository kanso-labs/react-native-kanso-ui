import type {
  ColorValue,
  LayoutChangeEvent,
  TextLayoutEvent,
  ViewStyle,
} from 'react-native'
import type { SharedValue } from 'react-native-reanimated'

import { useId, useLayoutEffect, useRef, useState } from 'react'
import { processColor, StyleSheet, View } from 'react-native'
import { useAnimatedReaction, useSharedValue } from 'react-native-reanimated'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'

import type { Box, Ends, Given, Lines, Patch, Travel } from './travel'

import { HIDDEN } from '../../glyphs/hidden'
import { AT_REST } from '../../hooks/useAppBarCollapse'
import { composeStyles } from '../../theme/styles'
import { isMirroredBy, linesOf, travelBetween } from './travel'

// What a bar whose headline travels keeps of where its two ends were drawn, and
// the way between them on the UI thread. See travel.ts.

type BoxName = {
  [Name in keyof Ends]-?: Ends[Name] extends Box | undefined ? Name : never
}[keyof Ends]

type TextName = {
  [Name in keyof Ends]-?: Ends[Name] extends Lines | undefined ? Name : never
}[keyof Ends]

type TravelOptions = Given & {
  /** The offset the screen opened at. */
  readonly initialOffset: number
  /** Whether the headline may travel at all. */
  readonly mayTravel: boolean
  /** Whether the platform says where its texts are drawn. */
  readonly measures: boolean
  /** How far the page has scrolled, on the UI thread. */
  readonly offset: SharedValue<number>
}

// How far the soft edge goes under what comes after it, so no hair of the words
// shows where the two meet between pixels.
const LAP = 1

const styles = StyleSheet.create({
  // As tall as the headline, and by the gap to the lines around it more, for
  // what hangs out of its line.
  patch: {
    bottom: -2,
    position: 'absolute',
    top: -2,
  },
})

function hasBoth({ copy, large, smallLines }: Ends): boolean {
  return copy !== undefined && large !== undefined && smallLines !== undefined
}

function isSame(now: object | undefined, next: object | undefined): boolean {
  if (now === undefined || next === undefined) {
    return now === next
  }
  const before = new Map<string, unknown>(Object.entries(now))
  return Object.entries(next).every(([key, value]) => before.get(key) === value)
}

/** Whether what is behind a colour shows through it, or may. */
function isSheer(color: ColorValue): boolean {
  const processed = processColor(color)
  // Signed on Android, which the shift makes unsigned.
  return typeof processed !== 'number' || processed >>> 24 < 255
}

/**
 * The patch over the words of a headline that go past the room, in the colour of
 * the bar. A gradient of the colour to itself clear, since React Native has no
 * mask, as src/scroll-fade draws it.
 */
function SoftEdge({
  color,
  isMirrored,
  soft,
  start,
  width,
}: Patch & { readonly color: ColorValue }) {
  const id = `soft${useId()}`

  return (
    <>
      <View
        style={composeStyles<ViewStyle>(styles.patch, {
          start,
          width: soft,
        })}
      >
        <Svg
          {...HIDDEN}
          height="100%"
          style={StyleSheet.absoluteFill}
          width="100%"
        >
          <Defs>
            <LinearGradient
              id={id}
              x1={isMirrored ? 1 : 0}
              x2={isMirrored ? 0 : 1}
              y1={0}
              y2={0}
            >
              <Stop offset={0} stopColor={color} stopOpacity={0} />
              <Stop offset={1} stopColor={color} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect fill={`url(#${id})`} height="100%" width="100%" />
        </Svg>
      </View>
      <View
        style={composeStyles<ViewStyle>(styles.patch, {
          backgroundColor: color,
          start: start + soft - LAP,
          width: width - soft + LAP,
        })}
      />
    </>
  )
}

/**
 * Keeps where the bar's two titles are drawn, from the events of the views it
 * hands `boxAt` and `linesAt` to, and the way from one to the other as `travel`, on
 * the UI thread, or `null` there while the two fade across.
 */
function useTravel({
  initialOffset,
  mayTravel,
  measures,
  offset,
  ...given
}: TravelOptions) {
  const { head } = given
  const [ends, setEnds] = useState<Ends>({})
  const way = mayTravel ? travelBetween(ends, given) : undefined

  // Kept as they are told, and rendered for once both titles have been: a bar
  // that has yet to be drawn, or never says where, renders nothing for them.
  const told = useRef<Ends>({})
  const keep = <Name extends keyof Ends>(name: Name, next: Ends[Name]) => {
    const before = told.current
    if (isSame(before[name], next)) {
      return
    }
    told.current = { ...before, [name]: next }
    if (hasBoth(told.current) || hasBoth(before)) {
      setEnds(told.current)
    }
  }
  // Kept for a bar whose headline may not travel as well: a view and a text say
  // where they are drawn once, and nothing again when that is the same, so a bar
  // that loses its `collapsedHeadline` would never hear of most of them.
  const boxAt = (name: BoxName) =>
    measures
      ? ({ nativeEvent }: LayoutChangeEvent) => {
          const { height, width, x, y } = nativeEvent.layout
          keep(name, { height, width, x, y })
        }
      : undefined
  const linesAt = (name: TextName) =>
    measures
      ? ({ nativeEvent }: TextLayoutEvent) => {
          keep(name, linesOf(nativeEvent.lines))
        }
      : undefined

  // The bar goes from the fade to the travel, and back, only where the two draw
  // the same, which is at either end. The UI thread says when, since it knows
  // where the page is, and changes all that is drawn at once. A way that is only
  // measured anew is taken up at any place, and so is the first on a screen that
  // opened halfway and has stood still since: it is still arriving, and would
  // otherwise fade until it is next at an end.
  const wanted = useSharedValue<null | Travel>(null)
  const travel = useSharedValue<null | Travel>(null)
  const isArriving = useSharedValue(true)
  useLayoutEffect(() => {
    wanted.set(way ?? null)
  }, [wanted, way])
  useAnimatedReaction(
    () => {
      'worklet'
      const by = offset.get()
      return {
        hasMoved: Math.abs(by - initialOffset) > AT_REST,
        isAtEnd: by <= AT_REST || by >= head - AT_REST,
        next: wanted.get(),
      }
    },
    ({ hasMoved, isAtEnd, next }) => {
      'worklet'
      if (hasMoved) {
        isArriving.set(false)
      }
      const now = travel.get()
      if (
        next !== now &&
        (isAtEnd || isArriving.get() || (next === null) === (now === null))
      ) {
        travel.set(next)
      }
    },
  )

  return {
    boxAt,
    isMirrored: isMirroredBy(ends),
    isUnderLabels: way?.isUnderLabels ?? false,
    /** How many lines the page head's headline takes. */
    lines: ends.large?.count ?? 1,
    linesAt,
    patch: way?.patch,
    rowHeight: ends.row?.height ?? 0,
    /** How far down the page head its lines start. */
    top: ends.lines?.y ?? 0,
    travel,
  }
}

export { isSheer, SoftEdge, useTravel }
