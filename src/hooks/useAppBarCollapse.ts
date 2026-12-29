import type { ComponentRef } from 'react'
import type {
  FlatList,
  GestureResponderEvent,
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
import { Platform } from 'react-native'
import {
  cancelAnimation,
  Easing,
  ReduceMotion,
  scrollTo,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useDerivedValue,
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

// How long a page that got shorter than the head waits for the room at its end
// before it settles without it, in ms. That is two renders of the screen, which
// a slow device takes some frames over.
const ROOM_WAIT = 500

const NO_HEAD: Head = { grew: false, height: 0, laidOut: false }

// Within this many dp of an end the bar is at it. An offset comes back
// rounded to the screen's pixels.
const AT_REST = 0.5

// How far off the room at the end may be, in dp, before it is drawn again.
const ROOM_SLACK = 1

/** What the bar reads from its screen's scroll. Pass it on untouched. */
type AppBarCollapse = {
  /** The offset the screen opened at. */
  readonly initialOffset: number
  /** The scroll view's offset, in dp, on the UI thread. */
  readonly offset: SharedValue<number>
  /**
   * Told how tall the bar's page head is, in dp, before the bar is drawn, and
   * whether that has been laid out rather than worked out.
   */
  readonly onHead: (height: number, laidOut: boolean) => void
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
   * Reanimated's `useComposedEventHandler`, and one with another of these
   * handlers of its own calls this one from it.
   */
  readonly scrollView: {
    readonly onContentSizeChange: (width: number, height: number) => void
    readonly onLayout: (event: LayoutChangeEvent) => void
    readonly onScroll: ScrollHandlerProcessed
    readonly onTouchCancel: () => void
    readonly onTouchEnd: (event: GestureResponderEvent) => void
    readonly onTouchStart: () => void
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
  readonly lastElementChild?: Element | null
  readonly offsetHeight?: number
  readonly offsetTop?: number
}

// How tall the scroll view and its content are, in dp.
type Extent = { readonly content: number; readonly viewport: number }

// The bar's page head as it was last told, in dp.
type Head = {
  /** Whether the head it replaces had been laid out. */
  readonly grew: boolean
  readonly height: number
  readonly laidOut: boolean
}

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
  const [page, setPage] = useState<Head>(NO_HEAD)
  const head = page.height
  const onHead = useCallback((height: number, laidOut: boolean) => {
    setPage((now) =>
      now.height === height && (now.laidOut || !laidOut)
        ? now
        : { grew: now.laidOut, height, laidOut: now.laidOut || laidOut },
    )
  }, [])
  const [bottom, setBottom] = useState(0)
  // The view and its content without the room at the end, and that room as it
  // was last drawn, which is what a height the platform reports has in it.
  const extent = useRef<Extent>({ content: 0, viewport: 0 })
  const drawn = useRef(0)
  // The whole height last reported, and the one reported before the room last
  // changed, which can arrive again after it.
  const reported = useRef(0)
  const late = useRef<number>(undefined)

  const offset = useSharedValue(initialOffset)
  const range = useSharedValue(0)
  // Where the settling scroll is, and the wait for a fling before it.
  const settled = useSharedValue(0)
  const settling = useSharedValue(false)
  const wait = useSharedValue(0)
  const known = useSharedValue<Extent>({ content: 0, viewport: 0 })
  // How tall the content is as last laid out. Android tells no scroll event of
  // the room drawn at its end, and `known` hears of nothing else.
  const laid = useSharedValue(0)
  // Whether a page that got shorter is still to be given that room.
  const awaitsRoom = useSharedValue(false)
  // Whether a finger is scrolling, or is down without having moved.
  const dragging = useSharedValue(false)
  const held = useSharedValue(false)

  const [x1, y1, x2, y2] = motion.easingStandard
  const duration = motion.durationMedium1

  // Whether the bar takes the settling offset itself. A settling scroll moves
  // the content from within Reanimated's update, and the event it answers with
  // waits for the next one, so a bar that waits for it trails by a frame.
  // Android can run the scroll itself a frame late, where the bar would lead
  // the content by an uneven gap, so there it follows the events.
  const leads = Platform.OS !== 'android'

  // Whether a page that gets shorter waits for the room at its end. On the web
  // it settles by what the scroll event says it has left.
  const waits = Platform.OS !== 'web'

  const settle = () => {
    'worklet'
    const at = offset.get()
    const end = range.get()
    if (
      reduced ||
      held.get() ||
      dragging.get() ||
      at <= AT_REST ||
      at >= end - AT_REST
    ) {
      return
    }
    // A page can scroll by less than the head, as one that scrolls only while
    // the keyboard is open does. It settles open: the content would stop short
    // of a bar that collapsed.
    const reach = laid.get() - known.get().viewport
    const to =
      at < end / 2 || reach < end - ROOM_SLACK ? 0 : Math.min(end, reach)
    settled.set(at)
    settling.set(leads)
    settled.set(
      withTiming(
        to,
        {
          duration,
          easing: Easing.bezier(x1, y1, x2, y2),
          reduceMotion: ReduceMotion.Never,
        },
        (finished) => {
          'worklet'
          if (finished === true && leads) {
            // The event for the last step is still to come.
            offset.set(to)
            settling.set(false)
          }
        },
      ),
    )
  }

  // Settles once a finger has lifted, unless a fling has taken over by then.
  const rest = (after = FLING_WAIT) => {
    'worklet'
    const from = offset.get()
    wait.set(0)
    wait.set(
      withDelay(
        after,
        withTiming(
          1,
          { duration: 0, reduceMotion: ReduceMotion.Never },
          (finished) => {
            'worklet'
            if (finished === true && offset.get() === from) {
              settle()
            }
          },
        ),
        ReduceMotion.Never,
      ),
    )
  }

  const hold = () => {
    'worklet'
    held.set(true)
    settling.set(false)
    cancelAnimation(settled)
  }

  const release = () => {
    'worklet'
    if (held.get()) {
      held.set(false)
      rest()
    }
  }

  // Where the content is, for the bar.
  const place = useDerivedValue(() => {
    'worklet'
    return settling.get() ? settled.get() : offset.get()
  })

  // The bar settles by scrolling the content.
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
    if (drawn.current !== bottom) {
      late.current = reported.current
      drawn.current = bottom
    }
  }, [bottom])

  // The room at the end, from what the scroll view last reported. Content
  // that fits under the expanded bar takes none, so it does not scroll; any
  // that does not is given what it lacks to scroll the whole head.
  const fit = useCallback(
    (viewport: number, total?: number) => {
      // A height from before the room was drawn has none of it to take off.
      if (total !== undefined && total !== late.current) {
        late.current = undefined
        reported.current = total
        extent.current = { content: total - drawn.current, viewport }
      } else {
        extent.current = { ...extent.current, viewport }
      }
      const { content } = extent.current
      if (content === 0 || viewport === 0) {
        return
      }
      const lacks =
        content > viewport + AT_REST
          ? Math.max(0, viewport + head - content)
          : 0
      // Layouts round to pixels, which must not set the two chasing each
      // other.
      setBottom((now) => (Math.abs(lacks - now) > ROOM_SLACK ? lacks : now))
    },
    [head],
  )

  const lay = (height: number) => {
    'worklet'
    laid.set(height)
    if (
      awaitsRoom.get() &&
      height - known.get().viewport >= range.get() - ROOM_SLACK
    ) {
      awaitsRoom.set(false)
      rest()
    }
  }

  const onContentSizeChange = (_width: number, height: number) => {
    fit(extent.current.viewport, height)
    if (waits) {
      scheduleOnUI(lay, height)
    }
    warnUninset(ref.current, head)
  }

  const onLayout = useCallback(
    (event: LayoutChangeEvent) => {
      fit(event.nativeEvent.layout.height)
    },
    [fit],
  )

  // The same from a scroll event, for a screen that hands the view an
  // `onLayout` or `onContentSizeChange` of its own in place of these.
  const onExtent = useCallback(
    (content: number, viewport: number) => {
      fit(viewport, content)
    },
    [fit],
  )

  const onScroll = useAnimatedScrollHandler({
    onBeginDrag: () => {
      'worklet'
      dragging.set(true)
      held.set(false)
      settling.set(false)
      cancelAnimation(settled)
    },
    onEndDrag: () => {
      'worklet'
      dragging.set(false)
      held.set(false)
      rest()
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
        laid.set(contentSize.height)
        scheduleOnRN(onExtent, contentSize.height, layoutMeasurement.height)
        // A page that gets shorter is brought back to its new end, with no
        // finger to lift after it and maybe halfway up the head. One that can
        // still scroll by some of the head is about to be given the rest.
        if (contentSize.height < content) {
          const reach = contentSize.height - layoutMeasurement.height
          const lacks =
            waits && reach > AT_REST && reach < range.get() - ROOM_SLACK
          awaitsRoom.set(lacks)
          rest(lacks ? ROOM_WAIT : FLING_WAIT)
        }
      }
    },
  })

  // A scroll view that stands still says nothing of a finger put down on it,
  // so the bar hears of one from its touches. A drag takes the finger over.
  const onTouchStart = () => {
    scheduleOnUI(hold)
  }
  const onTouchCancel = () => {
    scheduleOnUI(release)
  }
  const onTouchEnd = (event: GestureResponderEvent) => {
    if (event.nativeEvent.touches.length === 0) {
      scheduleOnUI(release)
    }
  }

  // A head that changes height under a collapsed bar, as a headline that
  // takes a second line or a bar that becomes large makes it, moves the
  // content's start with it, so the offset moves as far and what is on the
  // screen stays where it is. The first height laid out is no change: the
  // offset the screen opened at counts it in already.
  useLayoutEffect(() => {
    const { grew, height } = page
    scheduleOnUI(() => {
      'worklet'
      const before = range.get()
      const at = offset.get()
      range.set(height)
      if (grew && height !== before && at >= Math.max(before, AT_REST)) {
        const to = at + height - before
        // No scroll is reported between two of these in one commit, as a new
        // bar's worked out height and its measured one are.
        offset.set(to)
        scrollTo(ref, 0, to, false)
      }
    })
  }, [offset, page, range, ref])

  return {
    bar: { collapse: { initialOffset, offset: place, onHead }, pinned: true },
    contentInset: { bottom, top: head },
    scrollView: {
      onContentSizeChange,
      onLayout,
      onScroll,
      onTouchCancel,
      onTouchEnd,
      onTouchStart,
      ref,
      // Every event, as Reanimated's own scroll views ask for: React Native
      // Web drops one that comes sooner after the last than this says, and the
      // bar would stand still for it.
      scrollEventThrottle: 1,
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
  const first = nodeOf(scroller)?.lastElementChild?.firstElementChild
  const { offsetHeight = 0, offsetTop = 0 } = first ?? {}
  if (offsetHeight > 0 && offsetTop < head - 1) {
    warnOnce(
      'useAppBarCollapse:contentInset',
      "useAppBarCollapse's screen starts its content under the AppBar, which hides it. Add `contentInset.top` to the `paddingTop` of the scroll view's `contentContainerStyle`, and `contentInset.bottom` to its `paddingBottom`.",
    )
  }
}

export { AT_REST, useAppBarCollapse }
export type {
  AppBarCollapse,
  AppBarCollapseOptions,
  AppBarCollapseResult,
  AppBarScroller,
}
