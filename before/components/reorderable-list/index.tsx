import type { ComponentRef, Key, ReactNode, Ref, RefObject } from 'react'
import type {
  AccessibilityActionEvent,
  GestureResponderEvent,
  LayoutChangeEvent,
  PanResponderGestureState,
  PanResponderInstance,
  ScrollViewInstance,
  TextStyle,
  ViewProps,
  ViewStyle,
} from 'react-native'
import type { SharedValue } from 'react-native-reanimated'

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react'
import {
  AccessibilityInfo,
  Text as NativeText,
  PanResponder,
  Platform,
  StyleSheet,
  View,
} from 'react-native'
import Animated, {
  Easing,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'

import {
  ArrowDownwardGlyph,
  ArrowUpwardGlyph,
  DragIndicatorGlyph,
  SwapVertGlyph,
} from '../../glyphs'
import { IconStyleContext } from '../../glyphs/icon-style'
import { GROUP } from '../../group'
import { reorderPositionFor } from '../../i18n'
import { useLocaleOf, useMessages } from '../../i18n/provider'
import { useReducedMotion, useReduceMotion } from '../../motion'
import { TARGET_SIZE } from '../../press'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { useTypeRole, useWeightFace } from '../../typography/roles'
import { IconButton } from '../icon-button'

// Rows a reader puts in order, by dragging a handle or by pressing up and
// down buttons, as kanso-ui's ReorderableList draws them: the order of a
// playlist, of dashboard widgets, of tabs. No Material Design page draws
// one, so the measurements are the ones Kanso's design canvas draws its
// reorderable rows at, and the buttons are the library's IconButton.
//
// The list owns the rows rather than being a variant of ListItem: "3 of 5",
// which button is disabled at an end, where focus goes after a move, and the
// other rows sliding aside during a drag all need the whole order, which no
// single row has.
//
// - Each row is at least 64dp tall, the canvas's, with a 1dp `divider` above
//   it from the second on; the first row's border is there and transparent,
//   so a drag that draws the dividers in a new order changes colours and
//   never a row's height. In order, 4dp (`xs`) apart: the handle, the row's
//   glyph at 24dp, its name in `t-body-strong` with its place under it in
//   the meta line's 13/18 `ink-muted`, and the move up and move down
//   buttons. The library's 60dp row is for a static one; this one holds
//   three controls.
// - The arrows are the standard IconButton at `md`, a 40dp circle, each in a
//   48dp cell of its own, so its touch target is in the layout rather than a
//   `hitSlop` past its parent, which Android does not deliver, and the two
//   circles sit 8dp (`sm`) apart, as the canvas has them. The canvas draws
//   48dp circles; the target is the one it asks for, and the circle is the
//   one every other icon button in the library draws.
// - The first row's up button and the last row's down button are disabled,
//   in IconButton's disabled treatment, `ink` at 38%. The canvas draws them
//   in `outline`, which is 3.3:1 on paper and reads as a button that still
//   works.
// - **The lifted row**, while a finger drags it, is on `surface` with 16dp
//   corners (`radius-kanso-lg`) and the `kanso-2` shadow, a 2dp `accent`
//   outline inside its edge, and reaches 8dp past the list either side,
//   through a negative margin and an equal padding so its contents stay
//   where they were. Its line reads "3 of 5 · moving". The dividers follow
//   the order the rows are drawn in: none on the row drawn first, none on
//   the lifted row or on the row drawn just under it.
// - **The status line** under the rows says where the moving row is now, in
//   `t-body-small` and `ink` with the swap glyph at 18dp. It is always there
//   and empty at rest, so its first words are announced.
//
// **Dragging is a PanResponder on the handle**, which comes with React
// Native, so the list takes no gesture library. The handle answers a touch
// at once and becomes a drag once the finger has moved 4dp, so a tap is not
// a drag. While it lasts nothing moves in the tree: the lifted row follows
// the finger and the others slide aside to open the gap, all through
// transforms. Each move of the finger goes to the lifted row's shift alone,
// and React draws the list again only when the place the row would land
// changes, so a drag renders a few times however far it goes. A row passes
// a row below once its bottom edge is past that row's middle, and a row above once its top edge is, with the places
// measured as the drag began. A ScrollView around the list would take a
// vertical pan for its own on Android, so the handle claims the move in the
// capture phase, refuses to hand it over while it drags, and turns off the
// `scrollRef` scroll view's scrolling from the touch until the finger lifts.
// With that ref the list also scrolls it while the finger is within 48dp of
// its top or bottom edge, faster the closer it is, and keeps the row under
// the finger; without it, nothing scrolls. The platform taking the touch
// away puts the row back where it began. `onMove` is called once, on the
// drop, and only where the place changed.
//
// **On iOS and Android the handle is for a finger alone**: there is no
// Space key to pick a row up with, so it is hidden from assistive
// technology. The up and down buttons are the single-pointer alternative
// WCAG 2.2 asks for, and each row's name and place is one element carrying
// a `moveUp` and a `moveDown` accessibility action, labelled with the
// buttons' words and leaving out the one an end disables, so VoiceOver's
// actions rotor and TalkBack's actions menu move a row without finding the
// buttons. `instructions` and the `handle` and `useArrows` words describe
// the web's keyboard handle, so nothing here reads them; both are taken so
// the two libraries accept the same props.
//
// **Focus after a move**, through `sendAccessibilityEvent`, goes back to the
// button that moved the row once the product's new order has rendered, since
// the row may have moved in the tree; where that button is now disabled at
// an end, to the row's other arrow. After an accessibility action it goes to
// the row's own element. It waits for that one render: a product that keeps
// its order, or reorders later, leaves focus where the platform put it.
// After a move the list announces the row's new place once,
// "First item: now 3 of 5.", and a drag the platform cancels announces the
// place the row went back to. During a drag the status line is a polite
// live region on Android and under React Native Web; iOS has none, so the
// list announces each new place there, once per place.
//
// **Motion.** After a press of an arrow the rows that moved slide to their
// new places over the motion token's `short3` on the standard easing, and
// during a drag the rows opening the gap slide over the same. The lifted row
// follows the finger with no easing, and on a drop slides from where the
// finger left it into its place over the same `short3`; the other rows are
// already there. A shift set from JavaScript reaches the screen after the
// commit it is set in, so the rows a drop moves are drawn by new views in
// the commit that draws the new order, each starting at no shift and the
// dropped row where the finger left it: no frame shows a row at its new
// place with its old shift. Under reduced motion every row jumps to its
// place.
//
// Right to left, the row lays out by the direction, so the handle is at the
// right and the arrows at the left. None of the glyphs mirror: up and down do
// not flip, and the handle's dots and the swap are symmetric.

// The canvas's row; how far the lifted row reaches past the list either
// side; how far a finger travels before a touch on the handle is a drag; and
// how close to a scroller's edge a drag scrolls it, at most how far a frame.
const ROW = 64
const LIFT_REACH = 8
const DRAG_THRESHOLD = 4
const SCROLL_EDGE = 48
const SCROLL_STEP = 16
const LEADING = 24
const STATUS_GLYPH = 18

// What hides a part from a screen reader on every platform.
const HIDDEN = {
  accessibilityElementsHidden: true,
  'aria-hidden': true,
  importantForAccessibility: 'no-hide-descendants',
} as const

// A web-only live region, which React Native's types do not name.
const ATOMIC = { 'aria-atomic': true } as const

type Current = {
  readonly items: readonly ReorderableListItem[]
  readonly labels: ReorderableListLabels
  readonly onMove: (move: ReorderableListMove) => void
  readonly scrollRef: RefObject<null | ScrollViewInstance> | undefined
}

/**
 * A drag as React draws it: the places measured as it began, the row it
 * lifted and where that row would land. How far the finger has carried the
 * row is not here: it goes to the row's shift without a render.
 */
type Drag = {
  readonly heights: readonly number[]
  readonly index: number
  readonly to: number
  readonly tops: readonly number[]
}

/**
 * What a drop leaves for React to draw: the row it let go of and how far from
 * its place the finger left it, and how many times a drop has drawn each row
 * afresh, which is part of the row's key.
 */
type Drop = {
  readonly dropped: null | { readonly id: Key; readonly residual: number }
  readonly mounts: ReadonlyMap<Key, number>
}

type Focusable = ComponentRef<typeof View>

/** One row of a reorderable list: its identity, its name and its glyph. */
type ReorderableListItem = {
  /** The row's identity, the same across moves. */
  readonly id: Key
  /**
   * The row's name, drawn in `t-body-strong`, and the name every button,
   * action and announcement of the row says: "Move First item up".
   */
  readonly label: string
  /**
   * The row's glyph, drawn at 24dp between the handle and the name. It is
   * decoration: the name says what the row is, so hide an icon from
   * assistive technology.
   */
  readonly leading?: ReactNode
}

/**
 * The words a reorderable list writes, each one a function of the row's
 * name, and its place as `position` writes it, where it takes them.
 */
type ReorderableListLabels = {
  /**
   * The handle's name on the web, "Drag to reorder First item". The handle
   * is hidden from assistive technology on iOS and Android.
   */
  readonly handle: (name: string) => string
  /** What is announced once a row has moved or gone back, "First item: now 3 of 5." */
  readonly moved: (name: string, position: string) => string
  /** The down button's name and action, "Move First item down". */
  readonly moveDown: (name: string) => string
  /** The up button's name and action, "Move First item up". */
  readonly moveUp: (name: string) => string
  /** The word after a lifted row's place, "moving". */
  readonly moving: string
  /** A row's place, "3 of 5". */
  readonly position: (position: number, count: number) => string
  /** The status line while the keyboard moves a row, on the web. */
  readonly statusKeyboard: (name: string, position: string) => string
  /** The status line while a finger drags a row. */
  readonly statusPointer: (name: string, position: string) => string
  /**
   * What the web says to a screen reader's own press on a handle. Nothing
   * reads it on iOS and Android, where the handle is hidden from assistive
   * technology; it is here so both libraries take the same object.
   */
  readonly useArrows: (name: string) => string
}

/** A move the list asks the product to make. */
type ReorderableListMove = {
  /** Where the row was, from zero. */
  readonly from: number
  /** The row that moved. */
  readonly id: Key
  /** Every row's id in the new order, ready to store. */
  readonly keys: Key[]
  /** Where the row is to go, from zero. */
  readonly to: number
}

/** The props of a reorderable list: its rows, its name and what a move calls. */
type ReorderableListProps = Omit<ViewProps, 'children'> & {
  /** The list's name. Give it this or `aria-labelledby`. */
  readonly 'aria-label'?: string
  /** What names the list. */
  readonly 'aria-labelledby'?: string
  /**
   * What every handle is described by on the web. The handle is hidden from
   * assistive technology on iOS and Android, so nothing reads it there.
   */
  readonly instructions?: string
  /**
   * The rows, in their current order. The list never reorders them itself:
   * it calls `onMove` and draws the order it is given next.
   */
  readonly items: readonly ReorderableListItem[]
  /**
   * Replaces any of the words the list writes. Left out, each is the
   * library's own in the I18nProvider's locale.
   */
  readonly labels?: Partial<ReorderableListLabels>
  /**
   * Called once for each move: a press of an arrow, an accessibility action
   * or a drop that changed the row's place. Not called for a drag that ends
   * where it began, or one the platform cancels.
   */
  readonly onMove: (move: ReorderableListMove) => void
  readonly ref?: Ref<ComponentRef<typeof View>>
  /**
   * The ScrollView the list sits in, if any. A drag turns its scrolling off
   * until the finger lifts, so it cannot take the pan on Android, and
   * scrolls it while the finger is near its top or bottom edge. Without it
   * a drag never scrolls.
   *
   * While a finger is on a handle the list owns the scroll view's
   * `scrollEnabled`: it sets it to `false` at the touch and to `true` when
   * the finger lifts, whatever it was before. A scroll view whose scrolling
   * the product turns off itself is not one to hand the list.
   */
  readonly scrollRef?: RefObject<null | ScrollViewInstance>
}

type RowParts = {
  down: Focusable | null
  height: number
  item: Focusable | null
  /** The row's shift, which a drag writes to straight from the finger. */
  shift: null | SharedValue<number>
  up: Focusable | null
  y: number
}

type Scroll = {
  /** The scroll view's box on the screen. */
  readonly bottom: number
  /** The furthest it scrolls. */
  readonly max: number
  /** Where it is scrolled to now. */
  offset: number
  readonly top: number
}

type Which = 'down' | 'item' | 'up'

/**
 * The list's moving parts, outside React: where each row is laid out, the
 * drag as it goes, and where focus goes once the product's order renders.
 * Its handlers run from events and effects, never during a render. It hands
 * React the drag to draw through `setDrag`, only when the place the row
 * would land changes, and what a drop leaves through `setDrop`; the finger's
 * every move goes to the lifted row's shift alone.
 */
class Reorder {
  #current: Current
  #drag: Drag | null = null
  #drop: Drop = { dropped: null, mounts: new Map() }
  #dy = 0
  #focusAfter: null | {
    id: Key
    items: readonly ReorderableListItem[]
    which: Which
  } = null
  #frame: ReturnType<typeof requestAnimationFrame> | undefined
  #grabbed: Key | null = null
  #list: Focusable | null = null
  #listHeight = 0
  // How far the lifted row is drawn from its own place.
  #offset = 0
  #pageY = 0
  readonly #rerender: () => void
  readonly #rows = new Map<Key, RowParts>()
  readonly #say: (text: string) => void
  #scroll: null | Scroll = null
  #scrolled = 0
  readonly #setDrag: (drag: Drag | null) => void
  readonly #setDrop: (drop: Drop) => void
  readonly #setSlide: (slide: boolean) => void
  // The last place announced on iOS during a drag, so a place is said once.
  #spoken = -1

  constructor(
    current: Current,
    {
      rerender,
      say,
      setDrag,
      setDrop,
      setSlide,
    }: {
      readonly rerender: () => void
      readonly say: (text: string) => void
      readonly setDrag: (drag: Drag | null) => void
      readonly setDrop: (drop: Drop) => void
      readonly setSlide: (slide: boolean) => void
    },
  ) {
    this.#current = current
    this.#rerender = rerender
    this.#say = say
    this.#setDrag = setDrag
    this.#setDrop = setDrop
    this.#setSlide = setSlide
  }

  /** After every commit: the latest props, and focus where a move sent it. */
  afterRender(current: Current) {
    this.#current = current
    // A row that has left the list takes its place with it.
    const ids = new Set(current.items.map((item) => item.id))
    for (const id of this.#rows.keys()) {
      if (!ids.has(id)) {
        this.#rows.delete(id)
      }
    }
    const wanted = this.#focusAfter
    if (wanted === null) {
      return
    }
    // The first render after the press, which the press asks for: where the
    // product kept its order there is no move to follow.
    this.#focusAfter = null
    if (current.items === wanted.items) {
      return
    }
    const parts = this.#rows.get(wanted.id)
    const index = current.items.findIndex((item) => item.id === wanted.id)
    if (parts === undefined || index < 0) {
      return
    }
    const last = current.items.length - 1
    // The arrow that moved the row, or its other arrow where an end now
    // disables that one.
    let target: Focusable | null = parts.item
    if (wanted.which === 'up') {
      target = index > 0 ? parts.up : parts.down
    } else if (wanted.which === 'down') {
      target = index < last ? parts.down : parts.up
    }
    focus(target ?? parts.item)
  }

  /** An arrow's press, or an accessibility action: the row a place on. */
  arrow(id: Key, which: 'down' | 'up', from: Which = which) {
    const index = this.#current.items.findIndex((item) => item.id === id)
    if (index < 0 || this.#drag !== null) {
      return
    }
    this.#focusAfter = { id, items: this.#current.items, which: from }
    this.#setSlide(true)
    this.#rerender()
    this.#move(index, which === 'up' ? index - 1 : index + 1)
  }

  /** Stops a drag's scrolling as the list goes. */
  dispose() {
    if (this.#frame !== undefined) {
      cancelAnimationFrame(this.#frame)
    }
  }

  /** A finger lifted, or the platform took the touch away. */
  end(commit: boolean) {
    const drag = this.#drag
    this.#grabbed = null
    this.#lockScroll(false)
    this.dispose()
    this.#frame = undefined
    this.#scroll = null
    if (drag === null) {
      return
    }
    const { items } = this.#current
    const id = items.at(drag.index)?.id
    const moves = commit && drag.to !== drag.index
    const residual = residualOf(
      drag,
      this.#offset,
      moves ? drag.to : drag.index,
    )
    // The rows a drop moves are drawn by new views, in the commit that draws
    // the product's new order: a shift is written to the screen after the
    // commit it is set in, so a view drawn with the drag's shifts would show
    // the new order with the old shifts for a frame. A new view's first
    // frame is its own, drawn from the shift it starts at.
    const mounts = new Map(this.#drop.mounts)
    if (moves) {
      const low = Math.min(drag.index, drag.to)
      const high = Math.max(drag.index, drag.to)
      for (const [index, item] of items.entries()) {
        if (index >= low && index <= high) {
          mounts.set(item.id, (mounts.get(item.id) ?? 0) + 1)
        }
      }
    }
    this.#drop = {
      dropped: id === undefined || residual === 0 ? null : { id, residual },
      mounts,
    }
    this.#setDrop(this.#drop)
    this.#set(null)
    this.#setSlide(false)
    if (moves) {
      this.#move(drag.index, drag.to)
      return
    }
    const { labels } = this.#current
    this.#announce(
      labels.moved(
        items.at(drag.index)?.label ?? '',
        labels.position(drag.index + 1, items.length),
      ),
    )
  }

  /** A finger down on a row's handle. */
  grab(id: Key, pageY: number) {
    if (this.#drag !== null) {
      return
    }
    this.#grabbed = id
    this.#pageY = pageY
    this.#lockScroll(true)
  }

  /** Where a row is laid out, as it is laid out. */
  layOut(id: Key, y: number, height: number) {
    const parts = this.#partsOf(id)
    parts.y = y
    parts.height = height
  }

  /** The finger moving on a handle: a drag once it has moved 4dp. */
  pan(pageY: number, dy: number) {
    const id = this.#grabbed
    if (id === null) {
      return
    }
    this.#pageY = pageY
    this.#dy = dy
    if (this.#drag === null) {
      if (Math.abs(dy) < DRAG_THRESHOLD) {
        return
      }
      const index = this.#current.items.findIndex((item) => item.id === id)
      if (index < 0) {
        return
      }
      const boxes = this.#current.items.map((item) => this.#rows.get(item.id))
      this.#offset = 0
      this.#scrolled = 0
      this.#spoken = -1
      this.#setSlide(false)
      this.#set({
        heights: boxes.map((box) => box?.height ?? 0),
        index,
        to: index,
        tops: boxes.map((box) => box?.y ?? 0),
      })
      this.#measureScroll()
    }
    this.#follow()
  }

  /** The list's own view, as React attaches it. */
  setList(list: Focusable | null) {
    this.#list = list
  }

  /** The list's height, as it is laid out. */
  setListHeight(height: number) {
    this.#listHeight = height
  }

  /** Where one of a row's focusable parts is, as React attaches it. */
  setPart(id: Key, part: 'down' | 'item' | 'up', element: Focusable | null) {
    this.#partsOf(id)[part] = element
  }

  /**
   * A row's shift, as its view mounts, or `null` as it goes. A drop draws a
   * row by a new view, whose shift arrives before the old one leaves.
   */
  setShift(
    id: Key,
    shift: null | SharedValue<number>,
    was?: SharedValue<number>,
  ) {
    const parts = this.#partsOf(id)
    if (shift !== null || parts.shift === was) {
      parts.shift = shift
    }
  }

  // Says `text` once, politely: outright on iOS and Android, through the
  // list's live region under React Native Web.
  #announce(text: string) {
    if (Platform.OS === 'web') {
      this.#say(text)
    } else {
      AccessibilityInfo.announceForAccessibility(text)
    }
  }

  #follow() {
    const drag = this.#drag
    if (drag === null) {
      return
    }
    const start = drag.tops[drag.index] ?? 0
    const height = drag.heights[drag.index] ?? 0
    const offset = Math.min(
      Math.max(this.#dy + this.#scrolled, -start),
      Math.max(-start, this.#listHeight - start - height),
    )
    // The lifted row follows the finger through its shift alone; React
    // draws the drag again only when the row would land somewhere new.
    this.#offset = offset
    const lifted = this.#current.items.at(drag.index)
    if (lifted !== undefined) {
      this.#rows.get(lifted.id)?.shift?.set(offset)
    }
    const to = landing(drag, offset)
    if (to !== drag.to) {
      this.#set({ ...drag, to })
    }
    if (Platform.OS === 'ios' && to !== this.#spoken) {
      this.#spoken = to
      const { items, labels } = this.#current
      AccessibilityInfo.announceForAccessibility(
        labels.statusPointer(
          items.at(drag.index)?.label ?? '',
          labels.position(to + 1, items.length),
        ),
      )
    }
  }

  #lockScroll(locked: boolean) {
    this.#current.scrollRef?.current?.setNativeProps({
      scrollEnabled: !locked,
    })
  }

  // Where the scroll view is on the screen, how far it scrolls and where it
  // is scrolled to, read from the list's place in its content and on the
  // screen, since a ScrollView hands out no offset of its own.
  #measureScroll() {
    const scroller = this.#current.scrollRef?.current
    const list = this.#list
    if (scroller === null || scroller === undefined || list === null) {
      return
    }
    const content = scroller.getInnerViewRef()
    if (content === null) {
      return
    }
    scroller.measureInWindow((_x, top, _width, height) => {
      list.measureInWindow((_listX, listTop) => {
        list.measureLayout(content, (_contentX, contentY) => {
          content.measure((_a, _b, _c, contentHeight) => {
            this.#scroll = {
              bottom: top + height,
              max: Math.max(0, contentHeight - height),
              offset: top + contentY - listTop,
              top,
            }
            this.#frame = requestAnimationFrame(() => {
              this.#scrollFrame()
            })
          })
        })
      })
    })
  }

  #move(from: number, to: number) {
    const { items, labels, onMove } = this.#current
    const item = items.at(from)
    if (to === from || to < 0 || to >= items.length || item === undefined) {
      return
    }
    const keys = items.map(({ id }) => id)
    keys.splice(from, 1)
    keys.splice(to, 0, item.id)
    onMove({ from, id: item.id, keys, to })
    this.#announce(
      labels.moved(item.label, labels.position(to + 1, items.length)),
    )
  }

  #partsOf(id: Key): RowParts {
    let parts = this.#rows.get(id)
    if (parts === undefined) {
      parts = {
        down: null,
        height: 0,
        item: null,
        shift: null,
        up: null,
        y: 0,
      }
      this.#rows.set(id, parts)
    }
    return parts
  }

  #scrollFrame() {
    const scroll = this.#scroll
    const scroller = this.#current.scrollRef?.current
    if (
      this.#drag === null ||
      scroll === null ||
      scroller === null ||
      scroller === undefined
    ) {
      return
    }
    const step = scrollStep(this.#pageY, scroll)
    const next = Math.min(scroll.max, Math.max(0, scroll.offset + step))
    if (next !== scroll.offset) {
      this.#scrolled += next - scroll.offset
      scroll.offset = next
      scroller.scrollTo({ animated: false, y: next })
      this.#follow()
    }
    this.#frame = requestAnimationFrame(() => {
      this.#scrollFrame()
    })
  }

  #set(drag: Drag | null) {
    this.#drag = drag
    this.#setDrag(drag)
  }
}

const styles = StyleSheet.create({
  // The two arrows, each in its 48dp cell, so the circles sit 8dp apart.
  arrows: {
    flexDirection: 'row',
    flexShrink: 0,
  },
  // A control's 48dp cell, its touch target in the layout.
  cell: {
    alignItems: 'center',
    flexShrink: 0,
    height: TARGET_SIZE,
    justifyContent: 'center',
    width: TARGET_SIZE,
  },
  leading: {
    alignItems: 'center',
    flexShrink: 0,
    height: LEADING,
    justifyContent: 'center',
    width: LEADING,
  },
  // Under React Native Web, the region a move is said through, drawn
  // nowhere and still read.
  live: {
    height: 1,
    opacity: 0,
    overflow: 'hidden',
    pointerEvents: 'none',
    position: 'absolute',
    width: 1,
  },
  row: {
    alignItems: 'center',
    borderTopWidth: 1,
    flexDirection: 'row',
    minHeight: ROW,
  },
  status: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  text: {
    flexBasis: 0,
    flexGrow: 1,
    minWidth: 0,
  },
})

const stylesOf = themedStyles(({ colors, radii, shadows, spacing }) =>
  StyleSheet.create({
    lifted: {
      backgroundColor: colors.kansoSurface,
      borderRadius: radii.kansoLg,
      borderTopColor: 'transparent',
      boxShadow: shadows.kanso2,
      marginHorizontal: -LIFT_REACH,
      outlineColor: colors.accent,
      outlineOffset: -2,
      outlineStyle: 'solid',
      outlineWidth: 2,
      paddingHorizontal: LIFT_REACH,
      zIndex: 1,
    },
    name: {
      color: colors.ink,
    },
    position: {
      color: colors.inkMuted,
    },
    row: {
      borderTopColor: colors.divider,
      gap: spacing.kansoXs,
    },
    rowQuiet: {
      borderTopColor: 'transparent',
    },
    status: {
      color: colors.ink,
      flexShrink: 1,
    },
    statusLine: {
      gap: spacing.kansoSm,
      marginTop: spacing.kansoMd,
    },
    text: {
      gap: spacing.kanso2xs,
      paddingVertical: spacing.kansoSm,
    },
  }),
)

/** Hands `node` to a call site's ref, of either kind. */
function assignRef<T>(ref: Ref<T> | undefined, node: null | T) {
  if (typeof ref === 'function') {
    ref(node)
  } else if (ref !== null && ref !== undefined) {
    ref.current = node
  }
}

/**
 * Fills a message's `{name}` and `{position}` in one pass, with the values
 * as written: a row's name is the product's, and neither a `$` in it nor a
 * `{position}` is read as anything but text.
 */
function fill(template: string, values: Readonly<Record<string, string>>) {
  return template.replaceAll(
    /\{(\w+)\}/gu,
    (whole, key: string) => values[key] ?? whole,
  )
}

/** Moves focus to `target`: a screen reader's on iOS and Android. */
function focus(target: Focusable | null) {
  if (target === null) {
    return
  }
  if (Platform.OS === 'web') {
    target.focus()
    return
  }
  AccessibilityInfo.sendAccessibilityEvent(target, 'focus')
}

/**
 * Where a row drawn `offset` from its own place lands among the others. It
 * has passed a row below once its bottom edge is past that row's middle, and
 * a row above once its top edge is, so a row dragged half a row's height
 * changes places, and held against either end of the list it lands there.
 */
function landing(drag: Drag, offset: number) {
  const { heights, index, tops } = drag
  const top = (tops[index] ?? 0) + offset
  const bottom = top + (heights[index] ?? 0)
  let to = index
  for (const [other, start] of tops.entries()) {
    const middle = start + (heights[other] ?? 0) / 2
    if (other > index && bottom > middle) {
      to += 1
    }
    if (other < index && top < middle) {
      to -= 1
    }
  }
  return to
}

/**
 * Each row's place in the order a drag draws, and how far it is moved: the
 * lifted row's offset is the finger's, which its shift takes outside React.
 */
function placeOf(drag: Drag | null, index: number) {
  if (drag === null) {
    return { offset: 0, position: index }
  }
  const { index: from, to } = drag
  const height = drag.heights[from] ?? 0
  if (index === from) {
    return { offset: 0, position: to }
  }
  if (from < to && index > from && index <= to) {
    return { offset: -height, position: index - 1 }
  }
  if (to < from && index >= to && index < from) {
    return { offset: height, position: index + 1 }
  }
  return { offset: 0, position: index }
}

/**
 * Rows a reader puts in order, by dragging a row's handle or by pressing its
 * move up and move down buttons, and through each row's accessibility
 * actions. The list is controlled: it calls `onMove`, and the product
 * stores the new order.
 *
 * ```tsx
 * <ReorderableList
 *   aria-label="Order of widgets"
 *   items={rows}
 *   onMove={({ from, to }) => {
 *     setRows((current) => {
 *       const next = [...current]
 *       next.splice(to, 0, ...next.splice(from, 1))
 *       return next
 *     })
 *   }}
 * />
 * ```
 *
 * In a ScrollView, pass its ref as `scrollRef`, so a drag can hold the
 * scroll view still and scroll it at its edges. `style`, `ref` and `testID`
 * land on the root, which holds the rows and the status line.
 */
function ReorderableList({
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  instructions: _instructions,
  items,
  labels: ownLabels,
  onMove,
  ref,
  scrollRef,
  ...props
}: ReorderableListProps) {
  const theme = useTheme()
  const own = stylesOf(theme)
  const messages = useMessages()
  const locale = useLocaleOf(undefined)
  const reduceMotion = useReducedMotion()
  const motionMode = useReduceMotion()
  const bodySmall = useTypeRole('tBodySmall')
  const [drag, setDrag] = useState<Drag | null>(null)
  const [drop, setDrop] = useState<Drop>({ dropped: null, mounts: new Map() })
  const [slide, setSlide] = useState(false)
  const [moved, setMoved] = useState<null | { count: number; text: string }>(
    null,
  )

  const labels = useMemo<ReorderableListLabels>(
    () => ({
      handle: (name) => fill(messages.reorderHandle, { name }),
      moved: (name, position) =>
        fill(messages.reorderMoved, { name, position }),
      moveDown: (name) => fill(messages.moveDown, { name }),
      moveUp: (name) => fill(messages.moveUp, { name }),
      moving: messages.reorderMoving,
      position: (position, count) =>
        reorderPositionFor(position, count, locale),
      statusKeyboard: (name, position) =>
        fill(messages.reorderStatusKeyboard, { name, position }),
      statusPointer: (name, position) =>
        fill(messages.reorderStatusPointer, { name, position }),
      useArrows: (name) => fill(messages.reorderUseArrows, { name }),
      ...ownLabels,
    }),
    [locale, messages, ownLabels],
  )

  // What a move says under React Native Web, through the list's live region.
  const say = useCallback((text: string) => {
    setMoved((known) => ({ count: (known?.count ?? 0) + 1, text }))
  }, [])

  // A render the list asks for after a press, so focus follows the move
  // whether or not anything else changed.
  const [, setTick] = useState(0)

  const [reorder] = useState(
    () =>
      new Reorder(
        { items, labels, onMove, scrollRef },
        {
          rerender: () => {
            setTick((tick) => tick + 1)
          },
          say,
          setDrag,
          setDrop,
          setSlide,
        },
      ),
  )

  useLayoutEffect(() => {
    reorder.afterRender({ items, labels, onMove, scrollRef })
  })

  useEffect(
    () => () => {
      reorder.dispose()
    },
    [reorder],
  )

  // The root, which the call site's `ref` reaches too, is what a drag
  // measures its scroller's offset by.
  const setRoot = useCallback(
    (root: Focusable | null) => {
      reorder.setList(root)
      assignRef(ref, root)
    },
    [ref, reorder],
  )

  const measureList = useCallback(
    (event: LayoutChangeEvent) => {
      reorder.setListHeight(event.nativeEvent.layout.height)
    },
    [reorder],
  )

  const count = items.length
  const moving = drag === null ? undefined : items.at(drag.index)
  const status =
    drag === null || moving === undefined
      ? ''
      : labels.statusPointer(moving.label, labels.position(drag.to + 1, count))
  const motion = useMemo(
    () => ({
      duration: theme.motion.durationShort3,
      easing: Easing.bezier(...theme.motion.easingStandard),
      reduceMotion: motionMode,
    }),
    [motionMode, theme.motion.durationShort3, theme.motion.easingStandard],
  )
  const layout =
    slide && !reduceMotion
      ? LinearTransition.duration(motion.duration)
          .easing(motion.easing)
          .reduceMotion(motion.reduceMotion)
      : undefined

  return (
    <View {...props} ref={setRoot}>
      <View
        {...GROUP}
        aria-label={ariaLabel === '' ? undefined : ariaLabel}
        aria-labelledby={ariaLabelledBy === '' ? undefined : ariaLabelledBy}
        onLayout={measureList}
        role="list"
        testID="reorderable-list-rows"
      >
        {items.map((item, index) => (
          <Row
            count={count}
            drag={drag}
            dropped={
              drop.dropped?.id === item.id ? drop.dropped.residual : undefined
            }
            index={index}
            item={item}
            key={`${String(drop.mounts.get(item.id) ?? 0)}:${String(item.id)}`}
            labels={labels}
            layout={layout}
            motion={motion}
            reduceMotion={reduceMotion}
            reorder={reorder}
          />
        ))}
      </View>
      <View
        style={composeStyles<ViewStyle>(
          styles.status,
          status === '' ? undefined : own.statusLine,
        )}
        testID="reorderable-list-status"
      >
        {status === '' ? null : (
          <View {...HIDDEN}>
            <SwapVertGlyph color={theme.colors.ink} size={STATUS_GLYPH} />
          </View>
        )}
        <NativeText
          accessibilityLiveRegion="polite"
          role="status"
          style={composeStyles<TextStyle>(bodySmall, own.status)}
          testID="reorderable-list-status-text"
        >
          {status}
        </NativeText>
      </View>
      {Platform.OS === 'web' ? (
        <View aria-live="polite" {...ATOMIC} style={styles.live}>
          {moved === null ? null : (
            <NativeText key={moved.count}>{moved.text}</NativeText>
          )}
        </View>
      ) : null}
    </View>
  )
}

/**
 * How far from its place among the others, once landed at `to`, the lifted
 * row of `drag`, drawn `offset` from its own place, is: the distance a drop
 * slides it.
 */
function residualOf(drag: Drag, offset: number, to: number) {
  const { heights, index, tops } = drag
  const height = heights[index] ?? 0
  const landed =
    to > index ? (tops[to] ?? 0) + (heights[to] ?? 0) - height : (tops[to] ?? 0)
  return (tops[index] ?? 0) + offset - landed
}

/** One row: the handle, the glyph, the name and place, and the arrows. */
function Row({
  count,
  drag,
  dropped,
  index,
  item,
  labels,
  layout,
  motion,
  reduceMotion,
  reorder,
}: {
  readonly count: number
  readonly drag: Drag | null
  /** How far from its place the finger let this row go, if it was dropped. */
  readonly dropped: number | undefined
  readonly index: number
  readonly item: ReorderableListItem
  readonly labels: ReorderableListLabels
  readonly layout: ReturnType<typeof LinearTransition.duration> | undefined
  readonly motion: {
    readonly duration: number
    readonly easing: ReturnType<typeof Easing.bezier>
  }
  readonly reduceMotion: boolean
  readonly reorder: Reorder
}) {
  const theme = useTheme()
  const own = stylesOf(theme)
  const nameRole = useTypeRole('tBodyStrong')
  const labelRole = useTypeRole('tLabel')
  const regular = useWeightFace('tLabel', theme.typography.weightRegular)
  const { id } = item
  const { offset, position } = placeOf(drag, index)
  const isLifted = drag?.index === index
  const written = labels.position(position + 1, count)

  // The rows opening the gap slide to their places; the lifted row follows
  // the finger, which the list writes to its shift straight from each move.
  // A drop draws every row it moved by a new view, in the commit that draws
  // the product's new order, so each starts with no shift where it was
  // shifted to, and the dropped row starts where the finger left it and
  // slides in from there. A row the drop leaves in place keeps its view.
  const shift = useSharedValue(reduceMotion ? 0 : (dropped ?? 0))
  useLayoutEffect(() => {
    reorder.setShift(id, shift)
    return () => {
      reorder.setShift(id, null, shift)
    }
  }, [id, reorder, shift])
  useLayoutEffect(() => {
    if (drag === null) {
      shift.set(
        dropped === undefined || reduceMotion ? 0 : withTiming(0, motion),
      )
    } else if (isLifted) {
      // The list writes the finger's offset here, outside React.
    } else if (reduceMotion) {
      shift.set(offset)
    } else {
      shift.set(withTiming(offset, motion))
    }
  }, [drag, dropped, isLifted, motion, offset, reduceMotion, shift])
  const shifted = useAnimatedStyle(() => ({
    transform: [{ translateY: shift.get() }],
  }))

  const [responder] = useState<PanResponderInstance>(() =>
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_event, gesture) =>
        Math.abs(gesture.dy) >= DRAG_THRESHOLD,
      onPanResponderGrant: (event: GestureResponderEvent) => {
        reorder.grab(id, event.nativeEvent.pageY)
      },
      onPanResponderMove: (
        _event: GestureResponderEvent,
        gesture: PanResponderGestureState,
      ) => {
        reorder.pan(gesture.moveY, gesture.dy)
      },
      onPanResponderRelease: () => {
        reorder.end(true)
      },
      onPanResponderTerminate: () => {
        reorder.end(false)
      },
      onPanResponderTerminationRequest: () => false,
      onStartShouldSetPanResponder: () => true,
    }),
  )

  const onLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const { height, y } = event.nativeEvent.layout
      reorder.layOut(id, y, height)
    },
    [id, reorder],
  )
  const onUp = useCallback(() => {
    reorder.arrow(id, 'up')
  }, [id, reorder])
  const onDown = useCallback(() => {
    reorder.arrow(id, 'down')
  }, [id, reorder])
  const onAction = useCallback(
    (event: AccessibilityActionEvent) => {
      const { actionName } = event.nativeEvent
      if (actionName === 'moveUp' || actionName === 'moveDown') {
        reorder.arrow(id, actionName === 'moveUp' ? 'up' : 'down', 'item')
      }
    },
    [id, reorder],
  )

  // The dividers by the order the rows are drawn in; see the comment at the
  // top.
  const quiet =
    drag === null
      ? index === 0
      : isLifted || position === 0 || position === drag.to + 1
  const actions = useMemo(
    () => [
      ...(index > 0
        ? [{ label: labels.moveUp(item.label), name: 'moveUp' }]
        : []),
      ...(index < count - 1
        ? [{ label: labels.moveDown(item.label), name: 'moveDown' }]
        : []),
    ],
    [count, index, item.label, labels],
  )
  const iconStyle = useMemo(
    () => ({ color: theme.colors.ink, size: LEADING }),
    [theme.colors.ink],
  )
  const rowStyle = useMemo(
    () => [
      styles.row,
      own.row,
      quiet ? own.rowQuiet : undefined,
      isLifted ? own.lifted : undefined,
      shifted,
    ],
    [isLifted, own, quiet, shifted],
  )
  const setItem = useCallback(
    (element: Focusable | null) => {
      reorder.setPart(id, 'item', element)
    },
    [id, reorder],
  )
  const setUp = useCallback(
    (element: Focusable | null) => {
      reorder.setPart(id, 'up', element)
    },
    [id, reorder],
  )
  const setDown = useCallback(
    (element: Focusable | null) => {
      reorder.setPart(id, 'down', element)
    },
    [id, reorder],
  )

  return (
    <Animated.View
      layout={layout}
      onLayout={onLayout}
      role="listitem"
      style={rowStyle}
      testID="reorderable-list-row"
    >
      <View
        {...HIDDEN}
        {...responder.panHandlers}
        style={styles.cell}
        testID="reorderable-list-handle"
      >
        <DragIndicatorGlyph color={theme.colors.ink} size={LEADING} />
      </View>
      {item.leading === undefined ? null : (
        <View style={styles.leading} testID="reorderable-list-leading">
          <IconStyleContext value={iconStyle}>{item.leading}</IconStyleContext>
        </View>
      )}
      <View
        accessibilityActions={actions}
        accessible
        onAccessibilityAction={onAction}
        ref={setItem}
        style={composeStyles<ViewStyle>(styles.text, own.text)}
        testID="reorderable-list-item"
      >
        <NativeText
          style={composeStyles<TextStyle>(nameRole, own.name)}
          testID="reorderable-list-name"
        >
          {item.label}
        </NativeText>
        <NativeText
          style={composeStyles<TextStyle>(labelRole, regular, own.position)}
          testID="reorderable-list-position"
        >
          {isLifted ? `${written} · ${labels.moving}` : written}
        </NativeText>
      </View>
      <View style={styles.arrows}>
        <View style={styles.cell}>
          <IconButton
            aria-label={labels.moveUp(item.label)}
            isDisabled={index === 0}
            onPress={onUp}
            ref={setUp}
          >
            <ArrowUpwardGlyph />
          </IconButton>
        </View>
        <View style={styles.cell}>
          <IconButton
            aria-label={labels.moveDown(item.label)}
            isDisabled={index === count - 1}
            onPress={onDown}
            ref={setDown}
          >
            <ArrowDownwardGlyph />
          </IconButton>
        </View>
      </View>
    </Animated.View>
  )
}

/** How far to scroll in a frame for a finger at `y` in a scroller's box. */
function scrollStep(y: number, box: { bottom: number; top: number }) {
  const above = box.top + SCROLL_EDGE - y
  const below = y - (box.bottom - SCROLL_EDGE)
  const depth = Math.min(Math.max(above, below), SCROLL_EDGE)
  if (depth <= 0) {
    return 0
  }
  const step = Math.ceil((depth / SCROLL_EDGE) * SCROLL_STEP)
  return above > 0 ? -step : step
}

export { landing, ReorderableList, scrollStep }
export type {
  ReorderableListItem,
  ReorderableListLabels,
  ReorderableListMove,
  ReorderableListProps,
}
