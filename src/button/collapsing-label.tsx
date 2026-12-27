import type { ComponentRef, ReactNode } from 'react'
import type {
  LayoutChangeEvent,
  LayoutRectangle,
  ViewStyle,
} from 'react-native'
import type { AnimatedStyle } from 'react-native-reanimated'

import { useId, useLayoutEffect, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle } from 'react-native-reanimated'

import type { ButtonLabels } from './slots'

import { domElementOf } from '../dom-element'
import { COLLAPSED_BLOCK_SIZE } from '../hooks/useAppBarScroll'
import { heightOf, widthOf } from '../press/width'
import { composeStyles } from '../theme/styles'

// The label of a button that gives up the label while the app bar
// it sits in is collapsed: `collapsesLabel` in Button. The label is never taken
// out. The box around it closes from its width to none and fades, and what it
// holds stays laid out on one line at its own width, so it neither wraps nor
// changes the button's height on the way in.
//
// The box closes in height too, where the text is large enough for the label to
// be what makes the button tall, so the icon alone is as tall as it is wide. A
// label that makes the button taller than the bar's row is at its least keeps
// its height instead: it is what makes the row tall, and the row, with the page
// under it, stays where it is as a label goes.
//
// All of the width that goes is in two views, the room before the icon and the
// label's own box, with the gap before the label and the room after it. What
// stays is the icon with the same room on either side.

type CollapsingLabelProps = {
  /** The button's padding above the label, and below it, in dp. */
  readonly block: number
  /** The label, as the button draws it. */
  readonly children: ReactNode
  /** The gap between the icon and the label, in dp. */
  readonly gap: number
  readonly labels: ButtonLabels
  /** The room at either end that goes with the label, in dp. */
  readonly lead: number
  /** Hears the words the page draws, on the web, which tells of no text. */
  readonly onWords?: ((words: string | undefined) => void) | undefined
}

type Size = Pick<LayoutRectangle, 'height' | 'width'>

const UNMEASURED: Size = { height: 0, width: 0 }

const styles = StyleSheet.create({
  box: {
    alignItems: 'flex-start',
    flexShrink: 0,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  line: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  // Wider than any label, so one line of it is as wide as its words however
  // little of it the box shows. Out of the box's own layout, which would
  // otherwise lay the label out in no more height than the box has, and tell
  // that as the label's.
  room: {
    flexDirection: 'row',
    position: 'absolute',
    width: 4000,
  },
})

function CollapsingLabel({
  block,
  children,
  gap,
  labels,
  lead,
  onWords,
}: CollapsingLabelProps) {
  const { at, open, register, rest } = labels
  const id = useId()
  const line = useRef<ComponentRef<typeof View>>(null)
  const [{ height, width }, setSize] = useState(UNMEASURED)
  // The height the box has with the label gone.
  const least = height + 2 * block > COLLAPSED_BLOCK_SIZE ? height : 0

  // Before the first paint where the platform can say, as the bar measures its
  // own, and by the layout event otherwise.
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- any render can change the label's width, and one that did not sets nothing
  useLayoutEffect(() => {
    const now = { height: heightOf(line.current), width: widthOf(line.current) }
    if (now.width > 0) {
      setSize((before) => settledAt(before, now))
    }
  })
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- a component in the label can draw other words on any render, and the same ones set nothing
  useLayoutEffect(() => {
    const element = domElementOf(line.current)
    if (element !== undefined) {
      onWords?.(textIn(element))
    }
  })
  useLayoutEffect(() => {
    register(id, width === 0 ? 0 : width + lead)
    return () => {
      register(id, 0)
    }
  }, [id, lead, register, width])

  const box = useAnimatedStyle(() => {
    'worklet'
    const share = at ?? open.get()
    // Until it is measured the label is as wide as it is, or not there.
    return width === 0 && share > 0
      ? { opacity: share }
      : {
          // Written where it stays the same too, since a height left out leaves
          // the one before it, from before the label was measured.
          height: least + share * (height - least),
          opacity: share,
          width: share * width,
        }
  })
  // What the first animated value is drawn over by, which was worked out
  // before the label was measured.
  const now = at ?? rest
  const resting: ViewStyle =
    width === 0 && now > 0
      ? {}
      : {
          height: least + now * (height - least),
          opacity: now,
          width: now * width,
        }

  return (
    <Animated.View
      style={composeStyles<AnimatedStyle<ViewStyle>>(styles.box, box, resting)}
      testID="button-label-box"
    >
      <View style={width === 0 && now > 0 ? undefined : styles.room}>
        <View
          onLayout={sizeTo((next) => {
            setSize((before) => settledAt(before, next))
          })}
          ref={line}
          style={composeStyles<ViewStyle>(styles.line, {
            paddingEnd: lead,
            paddingStart: gap,
          })}
          testID="button-label-line"
        >
          {children}
        </View>
      </View>
    </Animated.View>
  )
}

// The room before the icon, drawn anew where `at` changes so it starts right: a
// view of its own rather than the icon's padding,
// since Reanimated writes a style straight to the page on the web, where a
// padding at the start is no CSS property.
function LabelLead({
  labels: { at, open },
  lead,
}: Pick<CollapsingLabelProps, 'labels' | 'lead'>) {
  const style = useAnimatedStyle(() => {
    'worklet'
    return { width: (at ?? open.get()) * lead }
  })

  return <Animated.View style={style} testID="button-label-lead" />
}

// The size a layout event tells stands until it changes by more than what a
// whole number rounds.
function settledAt(before: Size, { height, width }: Size): Size {
  return Math.abs(before.width - width) <= 0.5 &&
    Math.abs(before.height - height) <= 0.5
    ? before
    : { height, width }
}

function sizeTo(report: (size: Size) => void) {
  return (event: LayoutChangeEvent) => {
    report(event.nativeEvent.layout)
  }
}

// The words of the label's first text, past a toggle's copy that holds its bold
// width.
function textIn(line: HTMLElement): string | undefined {
  const text = line.querySelector<HTMLElement>('[dir]') ?? line
  return text.textContent.trim() || undefined
}

export { CollapsingLabel, LabelLead }
