import type { ReactNode } from 'react'
import type { ColorValue } from 'react-native'

import { createContext, useMemo } from 'react'

// The ground a component is drawn on, where the component cannot see it: a
// style does not cascade on native, so the view under a badge cannot tell
// the badge what it is filled with. Web reads it from custom properties that
// a container sets on its element; here every container with a fill of its
// own provides it to what it holds instead, through `Ground`: a Card its
// fill, a selected List or Table row its `accent-soft`, a List its own
// ground, NavigationBar, the rail and NavigationPane theirs, Toolbar its
// container, and every overlay surface, Dialog, Sheet, Menu, Select,
// ComboBox, Popover, SearchView and the pickers' surface, its own fill.
//
// A ground is one value: the fill a badge's ring is drawn in, and the colours
// of the mark on it. `Ground` hands on its fill alone, so a container that
// provides one sets the mark back to the badge's own `ink` and `on-ink`.
// SpotlightCard provides the one ground with a mark of its own: its `spotlight`
// fill is `ink` itself in the light scheme, so it inverts the mark to
// `on-spotlight` with its count in `spotlight`. That matters because a context,
// unlike a style, reaches through a `Modal`: Dialog, Sheet, SearchView, a modal
// Popover and the modal picker draw in one where they are rendered, so without
// a ground of their own they would draw a badge in the colours of the container
// that opened them. The anchored surfaces draw in the overlay host of the
// outermost ThemeScope, which reaches no context set around the control that
// opened them, and they provide their own ground all the same, since their fill
// is their own either way.
//
// Undefined is no ground provided, which the badge takes to be the theme's
// `ring`, and a list or table its `paper`. A ThemeScope with a scheme of its
// own provides it, since it paints over whatever fill is around it. Not a
// part of the library's API, and not exported from the package.

/** The ground what is drawn inside sits on. */
type GroundValue = {
  /** The ground's fill, which a badge's ring is drawn in. */
  readonly fill: ColorValue
  /**
   * The mark's fill and its count's colour on this ground, for a ground an
   * `ink` mark sinks into. Left out, the mark is `ink` and its count
   * `on-ink`.
   */
  readonly mark?: { readonly count: ColorValue; readonly fill: ColorValue }
}

const GroundContext = createContext<GroundValue | undefined>(undefined)

type GroundProps = {
  readonly children?: ReactNode
  /** The fill of the container drawing what this holds. */
  readonly fill: ColorValue
}

/**
 * The ground of a container with a fill of its own, handed to what it
 * holds: its fill for a badge's ring, and the badge's own `ink` mark.
 */
function Ground({ children, fill }: GroundProps) {
  const value = useMemo(() => ({ fill }), [fill])

  return <GroundContext value={value}>{children}</GroundContext>
}

export type { GroundValue }

export { Ground, GroundContext }
