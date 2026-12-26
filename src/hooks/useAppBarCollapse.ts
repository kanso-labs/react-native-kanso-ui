import type { ComponentRef } from 'react'
import type {
  FlatList,
  LayoutChangeEvent,
  ScrollView,
  SectionList,
} from 'react-native'
import type {
  AnimatedRef,
  ScrollHandlerProcessed,
  SharedValue,
} from 'react-native-reanimated'

import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import {
  cancelAnimation,
  Easing,
  ReduceMotion,
  scrollTo,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated'
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets'

import { warnOnce } from '../deprecation'
import { useReducedMotion } from '../motion'
import { useTheme } from '../theme/scope'

// How an app bar's page head follows the scroll, which is Material Design's
// flexible app bars under Compose's `exitUntilCollapsedScrollBehavior`: the
// bar gives up its head pixel for pixel as the content scrolls, from the first
// one, and takes it back only once the content is at its top again.
//
// **The scroll view never changes size.** It is laid out at the height it has
// under the collapsed bar, the expanded bar is drawn over its top, and its
// content starts lower by the head. One native offset then moves both: the
// content by scrolling, the bar by a transform read from that offset on the
// UI thread. A scroll view that grew as the bar shrank would move the content
// twice, and on Android one that changes height under a finger goes back to
// an earlier offset, near 0, so a bar that collapsed under a drag pulled the
// content back to the top.
//
// Compose keeps the offset at 0 while the bar collapses, taking the scroll
// before the content does. Nothing on native can come between a finger and a
// scroll view that way, and a person sees no difference: the content stays
// right under the bar in both.

// How long after the finger lifts the bar waits for a fling, in ms. A fling
// says it has begun right after the drag ends, so this is a frame or two of
// slack and nothing a person waits for.
const FLING_WAIT = 50

// Within this many dp of an end the bar is at it. An offset comes back
// rounded to the screen's pixels.
const AT_REST = 0.5

/** What the bar reads from its screen's scroll. Pass it on untouched. */
type AppBarCollapse = {
  /** The offset the screen opened at. */
  readonly initialOffset: number
  /** The scroll view's offset, in dp, on the UI thread. */
  readonly offset: SharedValue<number>
  /** Told how tall the bar's page head is, in dp, before the bar is drawn. */
  readonly onHead: (head: number) => void
}

type AppBarCollapseOptions = {
  /**
   * The offset the scroll view opens at, in dp, counted from the top of its
   * content with `contentInset.top` in it, for a screen that opens already
   * scrolled, through `contentOffset`: the bar is then collapsed as it first
   * draws.
   * @default 0
   */
  readonly initialOffset?: number
}

type AppBarCollapseResult<T extends AppBarScroller> = {
  /** Props for the `AppBar`, spread onto it. */
  readonly bar: { readonly collapse: AppBarCollapse; readonly pinned: true }
  /**
   * The room the scroll view's content leaves, in dp, added to whatever
   * padding the screen gives it.
   *
   * `top` is the bar's page head, which is drawn over the top of the scroll
   * view: without it the bar hides the first content, and a development build
   * warns. It is a `RefreshControl`'s `progressViewOffset` too. `bottom` is 0
   * unless the content overflows by less than the head, when it is what lets
   * the screen scroll far enough to collapse the bar whole.
   */
  readonly contentInset: { readonly bottom: number; readonly top: number }
  /**
   * Props for the view that scrolls, spread onto it: one of Reanimated's,
   * such as `Animated.ScrollView` or `Animated.FlatList`, or one drawn with
   * them. A screen with an `onScroll` of its own composes the two with
   * Reanimated's `useComposedEventHandler`, and one with an `onLayout` or an
   * `onContentSizeChange` calls these from it.
   */
  readonly scrollView: {
    readonly onContentSizeChange: (width: number, height: number) => void
    readonly onLayout: (event: LayoutChangeEvent) => void
    readonly onScroll: ScrollHandlerProcessed
    readonly ref: AnimatedRef<T>
    readonly scrollEventThrottle: number
    readonly scrollIndicatorInsets: { readonly top: number }
  }
}

/** The views a bar can follow. */
type AppBarScroller = ComponentRef<typeof ScrollView> | FlatList | SectionList

// A view as the DOM API React Native and a browser share describes one.
type Element = {
  readonly firstElementChild?: Element | null
  readonly getBoundingClientRect?: () => {
    readonly height: number
    readonly top: number
  }
  readonly lastElementChild?: Element | null
}

// How tall the scroll view and its content are, in dp.
type Extent = { readonly content: number; readonly viewport: number }

// The host view under a scroll view's or a list's ref.
function nodeOf(scroller: unknown): Element | null {
  if (typeof scroller !== 'object' || scroller === null) {
    return null
  }
  if (
    'getNativeScrollRef' in scroller &&
    typeof scroller.getNativeScrollRef === 'function'
  ) {
    const native: unknown = Reflect.apply(
      scroller.getNativeScrollRef,
      scroller,
      [],
    )
    return typeof native === 'object' ? native : null
  }
  return scroller
}

/**
 * Makes a pinned `AppBar`'s page head follow the scroll of its screen: it
 * shrinks and grows with the content, on the UI thread, and settles at the
 * nearer end once the screen is let go halfway.
 *
 * ```tsx
 * const { bar, contentInset, scrollView } = useAppBarCollapse()
 *
 * <AppBar {...bar} headline="Headline" size="lg" />
 * <Animated.ScrollView
 *   {...scrollView}
 *   contentContainerStyle={{
 *     paddingBottom: contentInset.bottom,
 *     paddingTop: contentInset.top,
 *   }}
 *   refreshControl={
 *     <RefreshControl progressViewOffset={contentInset.top} … />
 *   }
 * >…</Animated.ScrollView>
 * ```
 *
 * The bar and the view that scrolls are drawn one after the other, in a
 * column the view fills the rest of. `contentInset` is not optional: the
 * expanded bar is drawn over the top of the scroll view, and the padding is
 * what keeps the first content out from under it. A `scrollTo` counts from
 * the top of the content with that padding in it.
 *
 * **Lists take the same two paddings** through their own
 * `contentContainerStyle`, `Animated.FlatList` as it is and `SectionList`
 * through `Animated.createAnimatedComponent(SectionList)`; name the view's
 * type for the ref, `useAppBarCollapse<FlatList<Item>>()`. A list that lays
 * its rows out itself counts the padding in: `getItemLayout`'s offsets start
 * at `contentInset.top`.
 *
 * **A sticky header needs nothing more.** The scroll view's top edge is the
 * collapsed bar's foot, so a header of `stickyHeaderIndices` or a section's
 * rises with the content and stops there, just as the bar finishes its
 * collapse.
 *
 * A screen whose content fits under the expanded bar does not scroll, so the
 * bar stays expanded. Under reduced motion the bar still follows the scroll,
 * and rests where it is let go rather than settling.
 */
function useAppBarCollapse<
  T extends AppBarScroller = ComponentRef<typeof ScrollView>,
>({ initialOffset = 0 }: AppBarCollapseOptions = {}): AppBarCollapseResult<T> {
  const { motion } = useTheme()
  const reduced = useReducedMotion()
  const ref = useAnimatedRef<T>()
  const [head, setHead] = useState(0)
  const [bottom, setBottom] = useState(0)
  // The view and its content without the room at the end, and that room as it
  // was last drawn, which is what a height the platform reports has in it.
  const extent = useRef<Extent>({ content: 0, viewport: 0 })
  const drawn = useRef(0)

  const offset = useSharedValue(initialOffset)
  const range = useSharedValue(0)
  // Where the settling scroll is, and the wait for a fling before it.
  const settled = useSharedValue(0)
  const wait = useSharedValue(0)
  const known = useSharedValue<Extent>({ content: 0, viewport: 0 })

  const [x1, y1, x2, y2] = motion.easingStandard
  const duration = motion.durationMedium1

  const settle = () => {
    'worklet'
    const at = offset.get()
    const end = range.get()
    if (reduced || at <= AT_REST || at >= end - AT_REST) {
      return
    }
    settled.set(at)
    settled.set(
      withTiming(at < end / 2 ? 0 : end, {
        duration,
        easing: Easing.bezier(x1, y1, x2, y2),
        reduceMotion: ReduceMotion.Never,
      }),
    )
  }

  // The bar is wherever the offset puts it, so it settles by scrolling.
  useAnimatedReaction(
    () => {
      'worklet'
      return settled.get()
    },
    (now, before) => {
      'worklet'
      if (before !== null && now !== before) {
        scrollTo(ref, 0, now, false)
      }
    },
  )

  useLayoutEffect(() => {
    drawn.current = bottom
  }, [bottom])

  // The room at the end, from what the scroll view last reported. Content
  // that fits under the expanded bar takes none, so it does not scroll; any
  // that does not is given what it lacks to scroll the whole head.
  const fit = useCallback(
    (next: Partial<Extent>) => {
      extent.current = { ...extent.current, ...next }
      const { content, viewport } = extent.current
      if (content === 0 || viewport === 0) {
        return
      }
      const lacks =
        content > viewport + AT_REST
          ? Math.max(0, viewport + head - content)
          : 0
      // Layouts round to pixels, which must not set the two chasing each
      // other.
      setBottom((now) => (Math.abs(lacks - now) > 1 ? lacks : now))
    },
    [head],
  )

  const onContentSizeChange = useCallback(
    (_width: number, height: number) => {
      fit({ content: height - drawn.current })
      warnUninset(ref.current, head)
    },
    [fit, head, ref],
  )

  const onLayout = useCallback(
    (event: LayoutChangeEvent) => {
      fit({ viewport: event.nativeEvent.layout.height })
    },
    [fit],
  )

  // The same from a scroll event, for a screen that hands the view an
  // `onLayout` or `onContentSizeChange` of its own in place of these.
  const onExtent = useCallback(
    (content: number, viewport: number) => {
      fit({ content: content - drawn.current, viewport })
    },
    [fit],
  )

  const onScroll = useAnimatedScrollHandler({
    onBeginDrag: () => {
      'worklet'
      cancelAnimation(wait)
      cancelAnimation(settled)
    },
    onEndDrag: () => {
      'worklet'
      wait.set(0)
      wait.set(
        withDelay(
          FLING_WAIT,
          withTiming(
            1,
            { duration: 0, reduceMotion: ReduceMotion.Never },
            (finished) => {
              'worklet'
              if (finished === true) {
                settle()
              }
            },
          ),
          ReduceMotion.Never,
        ),
      )
    },
    onMomentumBegin: () => {
      'worklet'
      cancelAnimation(wait)
    },
    onMomentumEnd: () => {
      'worklet'
      settle()
    },
    onScroll: ({ contentOffset, contentSize, layoutMeasurement }) => {
      'worklet'
      offset.set(contentOffset.y)
      const { content, viewport } = known.get()
      if (
        content !== contentSize.height ||
        viewport !== layoutMeasurement.height
      ) {
        known.set({
          content: contentSize.height,
          viewport: layoutMeasurement.height,
        })
        scheduleOnRN(onExtent, contentSize.height, layoutMeasurement.height)
      }
    },
  })

  // A head that changes height under a collapsed bar, as a headline that
  // takes a second line makes it, moves the content's start with it, so the
  // offset moves as far and what is on the screen stays where it is.
  useLayoutEffect(() => {
    scheduleOnUI(() => {
      'worklet'
      const before = range.get()
      const at = offset.get()
      range.set(head)
      if (before > 0 && head !== before && at >= before) {
        scrollTo(ref, 0, at + head - before, false)
      }
    })
  }, [head, offset, range, ref])

  return {
    bar: { collapse: { initialOffset, offset, onHead: setHead }, pinned: true },
    contentInset: { bottom, top: head },
    scrollView: {
      onContentSizeChange,
      onLayout,
      onScroll,
      ref,
      scrollEventThrottle: 16,
      scrollIndicatorInsets: { top: head },
    },
  }
}

// Says once in a development build that the first content starts under the
// bar, which nothing on the screen says: a screen that leaves `contentInset`
// out draws, scrolls, and hides its first `head` dp. It measures rather than
// reading the padding, so any way of leaving the room will do, and measures
// nothing where the views have no DOM API to ask.
function warnUninset(scroller: unknown, head: number) {
  if (!__DEV__ || head === 0) {
    return
  }
  // A refresh control comes before the content on iOS.
  const content = nodeOf(scroller)?.lastElementChild
  const start = content?.getBoundingClientRect?.()
  const first = content?.firstElementChild?.getBoundingClientRect?.()
  if (
    start !== undefined &&
    first !== undefined &&
    first.height > 0 &&
    first.top - start.top < head - 1
  ) {
    warnOnce(
      'useAppBarCollapse:contentInset',
      "useAppBarCollapse's screen starts its content under the AppBar, which hides it. Add `contentInset.top` to the `paddingTop` of the scroll view's `contentContainerStyle`, and `contentInset.bottom` to its `paddingBottom`.",
    )
  }
}

export { useAppBarCollapse }
export type {
  AppBarCollapse,
  AppBarCollapseOptions,
  AppBarCollapseResult,
  AppBarScroller,
}
