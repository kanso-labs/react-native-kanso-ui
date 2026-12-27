import type { ReactElement, Ref, RefObject } from 'react'
import type { GestureResponderEvent, HostInstance } from 'react-native'
import type { SharedValue } from 'react-native-reanimated'

import { createContext } from 'react'

/**
 * What an AppBar tells the buttons in its trailing slot that give up their
 * label while it is collapsed: `collapsesLabel` in Button.
 */
type ButtonLabels = {
  /**
   * How much of the labels shows where nothing moves it, 0 or 1, and `null`
   * where `open` says.
   */
  readonly at: null | number
  /** Whether the bar is one that collapses; in another a label stays. */
  readonly collapses: boolean
  /** Whether the buttons are their icons alone, or on their way to it. */
  readonly isCollapsed: boolean
  /**
   * Puts a button in the tooltip that shows its name while its label is gone,
   * and in one that never opens while it has its label or without a name, so it
   * stays the same element. The bar brings it, since a Button elsewhere has no
   * use for its weight.
   */
  readonly name: (
    button: ReactElement,
    name: string | undefined,
    isIcon: boolean,
  ) => ReactElement
  /** How much of the labels shows, from 1 to 0, on the UI thread. */
  readonly open: SharedValue<number>
  /** Tells the bar how much width a label takes, in dp, and 0 as it goes. */
  readonly register: (id: string, width: number) => void
  /** What `open` was at rest as the labels were last measured. */
  readonly rest: number
}

/**
 * What a button does past its own press when it sits in an overlay's trigger
 * or content, as web's React Aria hands the same through a button's `slot`:
 * the default slot opens the overlay, which a button inside `Dialog`,
 * `Popover` or `Sheet` and outside its content takes, and `close` closes it,
 * which one given `slot="close"` inside the content takes. The overlay
 * provides the slots it fills, and resets the default one inside its content,
 * so a button there opens nothing.
 */
type ButtonSlots = {
  readonly close?: (event: GestureResponderEvent) => void
  readonly default?: (event: GestureResponderEvent) => void
  /**
   * What the button filling the default slot takes on beside its press, for
   * an overlay drawn beside it.
   */
  readonly trigger?: ButtonSlotTrigger
}

/**
 * What a button filling the default slot takes on for an overlay drawn beside
 * it: its node, which the overlay is placed against, whether the overlay is
 * open, which a screen reader announces, and the hover and long press a
 * hovered popover opens on. The handlers run after the button's own.
 */
type ButtonSlotTrigger = {
  /** How long a press is held before it is a long press, in milliseconds. */
  readonly delayLongPress?: number
  /** Whether the overlay the button opens is open. */
  readonly expanded: boolean
  readonly onHoverIn?: () => void
  readonly onHoverOut?: () => void
  readonly onLongPress?: () => void
  /** Where the button's node is kept, for the overlay to be placed against. */
  readonly ref: RefObject<HostInstance | null>
}

/**
 * What a component drawn on Button or IconButton lays over the button's own
 * look, as kanso-ui's `ButtonStylesContext` does: Snackbar draws its action
 * and its close button on ink, EmptyState its action at 48dp, and
 * SpotlightCard its actions in the card's own fills. Internal: nothing here
 * is exported from the package, so a call site styles a button through its
 * props and `style`.
 */
type ButtonStyles = {
  /** The label's, the icon's and the state layers' colour. */
  readonly color?: string
  /**
   * The colour of a 1dp edge, drawn inside the button's size as an outlined
   * button's is: the padding gives the edge's width back. An outlined
   * button's edge takes it in place of its own.
   */
  readonly edge?: string
  /** The container's fill, in place of the variant's. */
  readonly fill?: string
  /**
   * The height the button is drawn at, in place of its size's, and an icon
   * button's width. Its target still reaches 48dp, through `hitSlop`, so a
   * component that draws one shorter keeps that room clear around it.
   */
  readonly height?: number
  /**
   * The padding either side of the label, in place of the size's, an edge
   * included.
   */
  readonly inlinePadding?: number
  /** The focus ring's colour, where the theme's would not read. */
  readonly ring?: string
}

/**
 * What a button takes on inside a `Tooltip`, whichever slot it fills: its node,
 * which the tooltip is placed against, the tooltip's label as its accessibility
 * hint where the tooltip is a hint, and the pointer and the held press that
 * open and close the tooltip. The handlers run after the button's own and an
 * overlay trigger's. Kept apart from the slots so that a tooltip and the
 * overlay a button opens can wrap it in either order, and a close button and a
 * link take one too.
 */
type ButtonTooltip = {
  /**
   * How long a press is held before it opens the tooltip, in milliseconds.
   * Left out, the platform's long-press time.
   */
  readonly delayLongPress?: number
  /**
   * The tooltip's label as the button's accessibility hint, read after its
   * name, for a tooltip whose `purpose` is `hint`. Left out for one that
   * shows the button's name, which the button already says.
   */
  readonly hint?: string | undefined
  readonly onHoverIn?: (() => void) | undefined
  readonly onHoverOut?: (() => void) | undefined
  /** Left out by a tooltip that is disabled, which only keeps the node. */
  readonly onLongPress?: (() => void) | undefined
  readonly onPressIn?: (() => void) | undefined
  readonly onPressOut?: (() => void) | undefined
  /** Where the button's node is kept, for the tooltip to be placed against. */
  readonly ref: Ref<HostInstance>
}

/**
 * Where a modal surface keeps the actions drawn in it, so it never opens with
 * focus on a destructive one: a Button marks its node here while it is drawn,
 * with whether it is `critical`, and the mark is taken away by the function
 * `mark` returns. Kanso's
 * Dialog page asks that a destructive dialog never open with focus on its
 * destructive button. kanso-ui reads a `data-critical` attribute in the DOM
 * for the same; React Native has no attributes to read, so the Button tells
 * the surface itself, on every platform.
 */
type CriticalActions = {
  readonly mark: (node: HostInstance, critical: boolean) => () => void
}

const ButtonLabelsContext = createContext<ButtonLabels | null>(null)
const ButtonSlotContext = createContext<ButtonSlots | null>(null)
const ButtonStylesContext = createContext<ButtonStyles | null>(null)
const ButtonTooltipContext = createContext<ButtonTooltip | null>(null)
const CriticalActionsContext = createContext<CriticalActions | null>(null)

export {
  ButtonLabelsContext,
  ButtonSlotContext,
  ButtonStylesContext,
  ButtonTooltipContext,
  CriticalActionsContext,
}
export type {
  ButtonLabels,
  ButtonSlots,
  ButtonSlotTrigger,
  ButtonStyles,
  ButtonTooltip,
  CriticalActions,
}
