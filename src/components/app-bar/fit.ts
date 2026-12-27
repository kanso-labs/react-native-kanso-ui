import type { ComponentRef, RefObject } from 'react'
import type { HostInstance, LayoutChangeEvent, Text } from 'react-native'

import { useLayoutEffect, useRef, useState } from 'react'
import { Platform } from 'react-native'

// Keeps the short headline of a collapsed bar whole in the one line it has,
// and says when that cannot be done, as kanso-ui's `useFigureRoom` does. Where
// it is wider than the room between the slots, its type gives up what it takes
// to fit, down to the smallest the bar allows. Where even that is too wide the
// bar shows other words, since a figure without its last digits reads as
// another figure and cut words still read as cut words. UIKit does both: a
// label shrinks to a smallest size (`adjustsFontSizeToFitWidth`,
// `minimumScaleFactor`), and a Back button too wide for its title takes
// another one (`UINavigationItem.BackButtonDisplayMode`).
//
// A copy of the words, out of sight and as wide as they are at their own size,
// is what is measured, whatever the line shows. So what is found depends on
// the room and the words alone, and one answer cannot undo the last.
//
// React Native's `adjustsFontSizeToFit` alone would do the first half, but it
// says neither how far it went, which the subtitle follows, nor that it
// stopped at `minimumFontScale` with the words still cut. The line has it as
// well, with no smallest size: words that change by themselves, or a window
// that turns, are laid out a frame before their new width is told, and it
// keeps them whole in that frame. React Native Web has no such prop, and a
// browser that rounds the width of each letter draws smaller type wider than
// its size says, so there the line is asked whether it cuts the words, before
// it is painted, and gives up a little more for as long as it does.

type Fit = {
  /** Whether the words do not fit at the smallest share. */
  readonly isTooWide: boolean
  readonly onRoomLayout: (event: LayoutChangeEvent) => void
  readonly onWordsLayout: (event: LayoutChangeEvent) => void
  /** How much of its own size the line's type takes, 1 at the most. */
  readonly share: number
  /** The copy of the words. */
  readonly wordsRef: RefObject<ComponentRef<typeof Text> | null>
}

type FitOptions = {
  /** Whether there are words to fit at all. */
  readonly fits: boolean
  /** The smallest share of its size the type may take. */
  readonly least: number
  /** The view between the slots, as wide as the room they leave. */
  readonly roomRef: RefObject<HostInstance | null>
}

type Widths = { readonly room: number; readonly words: number }

// What the words are kept clear of the end by, in dp, since a width measured
// before the first paint is a whole number.
const SPARE = 1

// The least of its size the type gives up at a time where the web's line still
// cuts the words.
const TRIM = 0.97

const NO_WIDTHS: Widths = { room: 0, words: 0 }

// A width that could not be asked for leaves the one a layout event told.
function settled(now: number, next: number): number {
  return next === 0 || Math.abs(now - next) <= 0.5 ? now : next
}

// How much of the short words the web's line shows, 1 where it cuts none of
// them or shows none, as while the focus is in the whole headline.
function shownOf(room: HostInstance | null): number {
  if (typeof HTMLElement === 'undefined' || !(room instanceof HTMLElement)) {
    return 1
  }
  const line = room.firstElementChild
  return line?.firstElementChild?.getAttribute('aria-hidden') === 'true' &&
    line.scrollWidth > line.clientWidth
    ? line.clientWidth / line.scrollWidth
    : 1
}

function useFit({ fits, least, roomRef }: FitOptions): Fit {
  const wordsRef = useRef<ComponentRef<typeof Text>>(null)
  const [widths, setWidths] = useState<Widths>()

  // Measured as the bar is committed, before it is painted, where the platform
  // can. A layout event then says each width exactly, and stands until it
  // changes by more than the rounding.
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- any render can change either width, and widths that did not change set nothing
  useLayoutEffect(() => {
    if (fits) {
      const room = widthOf(roomRef.current)
      const words = widthOf(wordsRef.current)
      setWidths((now = NO_WIDTHS) => withWidths(now, { room, words }))
    }
  })

  // What was given up on the web past what the widths say, for as long as they
  // are the same.
  const [trim, setTrim] = useState({ by: 1, room: 0, words: 0 })

  // Nothing is known on a server alone, where the web shows the headline until
  // its code runs, rather than a figure that may be cut.
  const { room, words } = widths ?? NO_WIDTHS
  const trimmed = trim.room === room && trim.words === words ? trim.by : 1
  const share =
    trimmed *
    (room === 0 || words + SPARE <= room
      ? 1
      : Math.max(room - SPARE, 0) / words)

  // It ends, since below the smallest share the line shows other words.
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- any render can change how the line is drawn
  useLayoutEffect(() => {
    const shown = fits && share >= least ? shownOf(roomRef.current) : 1
    if (shown < 1) {
      setTrim({ by: trimmed * Math.min(shown, TRIM), room, words })
    }
  })

  return {
    isTooWide:
      fits && (widths === undefined ? Platform.OS === 'web' : share < least),
    onRoomLayout: ({ nativeEvent }) => {
      const { width } = nativeEvent.layout
      setWidths((now = NO_WIDTHS) => ({ ...now, room: width }))
    },
    onWordsLayout: ({ nativeEvent }) => {
      const { width } = nativeEvent.layout
      setWidths((now = NO_WIDTHS) => ({ ...now, words: width }))
    },
    share: fits ? Math.min(Math.max(share, least), 1) : 1,
    wordsRef,
  }
}

// A view's width as it is committed, or 0 where it has no DOM API to ask. The
// layout's own, as the head's height is, so a panel that opens from a smaller
// scale changes nothing.
function widthOf(view: null | object): number {
  return view !== null &&
    'offsetWidth' in view &&
    typeof view.offsetWidth === 'number'
    ? view.offsetWidth
    : 0
}

function withWidths(now: Widths, next: Widths): Widths {
  const room = settled(now.room, next.room)
  const words = settled(now.words, next.words)
  return now !== NO_WIDTHS && room === now.room && words === now.words
    ? now
    : { room, words }
}

export { useFit }
