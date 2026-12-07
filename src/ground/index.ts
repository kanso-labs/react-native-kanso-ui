import type { ColorValue } from 'react-native'

import { createContext } from 'react'

// The colour of the ground a component is drawn on, where the component
// cannot see it: a style does not cascade on native, so the view under a
// badge cannot tell the badge what it is filled with. Web reads it from a
// custom property, `--kui-ring`, which a call site sets on the element the
// badge sits in; here the surfaces the content family draws provide it to
// what they hold instead. A Card provides its fill, a selected List or Table
// row its `accent-soft`, a List its own ground, and NavigationBar and
// NavigationRail theirs, so a badge on any of them takes a ring of the right
// colour without the call site saying so.
//
// Undefined is no ground provided, which the badge takes to be the theme's
// `ring`, and a list or table its `paper`. Not a part of the library's API, and
// not exported from the package.

/** The colour of the ground what is drawn inside sits on. */
const GroundContext = createContext<ColorValue | undefined>(undefined)

export { GroundContext }
