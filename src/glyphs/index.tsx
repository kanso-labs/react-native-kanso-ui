import type { ReactNode } from 'react'
import type { ColorValue, StyleProp, ViewStyle } from 'react-native'

import {
  arrowBackPath,
  arrowDownwardPath,
  arrowDropDownPath,
  arrowUpwardPath,
  calendarPath,
  checkCirclePath,
  checkPath,
  chevronDownPath,
  chevronEndPath,
  clockPath,
  closePath,
  errorPath,
  gridSize,
  infoPath,
  keyboardPath,
  minusPath,
  personPath,
  plusPath,
  searchPath,
  warningPath,
} from '@kanso-labs/kanso-ui-core/glyphs'
import { I18nManager, StyleSheet } from 'react-native'
import Svg, { Path } from 'react-native-svg'

import { HIDDEN } from './hidden'
import { useIconStyle } from './icon-style'
import { glyphStyles } from './styles'

// The glyphs the library's own controls draw, the same set kanso-ui draws on
// web: the check and the dash a checkbox shows, the plus and minus a number
// field's steppers show, the magnifier and cross a search field shows, and the
// rest named beside each one. Private to the library, as on web: a call site
// with icons of its own passes them to the slots that take a node, and reads
// the slot's colour and size through `useIconStyle()`.
//
// The paths are @kanso-labs/kanso-ui-core's, the ones kanso-ui draws too:
// Material Symbols on their 24-unit grid, which is what the checkbox page draws
// at 18dp, the icon buttons page at 20 and the search, menus, date picker and
// time picker pages at 24. The package is a devDependency, so the build writes
// them into dist. The pause a progress ring draws, and the handle and the swap
// a reorderable list draws, are the exceptions, written here as kanso-ui
// writes them until kanso-ui-core carries them; see `PAUSE_PATH`,
// `DRAG_INDICATOR_PATH` and `SWAP_VERT_PATH`.

type GlyphProps = {
  /** The fill. Defaults to the colour of the slot the glyph sits in. */
  readonly color?: ColorValue
  /** The square's side in dp. Defaults to the size of the slot. */
  readonly size?: number
  readonly style?: StyleProp<ViewStyle>
  readonly testID?: string
}

// What a search view's back button draws, pointing at the page it returns to.
// It says "back" rather than "to the left", so it mirrors under a right-to-left
// layout.
function ArrowBackGlyph(props: GlyphProps) {
  return (
    <Glyph {...props} mirrored>
      <Path d={arrowBackPath} />
    </Glyph>
  )
}

// Which way a sorted column is ordered. Up is ascending and down is
// descending. Neither mirrors under a right-to-left layout: they say "up" and
// "down" rather than "onward", and those do not flip.
function ArrowDownwardGlyph(props: GlyphProps) {
  return (
    <Glyph {...props}>
      <Path d={arrowDownwardPath} />
    </Glyph>
  )
}

// What a menu button draws after its label, pointing at the list it opens.
// Down is down in either writing direction, so it does not mirror.
function ArrowDropDownGlyph(props: GlyphProps) {
  return (
    <Glyph {...props}>
      <Path d={arrowDropDownPath} />
    </Glyph>
  )
}

function ArrowUpwardGlyph(props: GlyphProps) {
  return (
    <Glyph {...props}>
      <Path d={arrowUpwardPath} />
    </Glyph>
  )
}

// What the date picker's trigger draws: the calendar a date is picked from.
function CalendarGlyph(props: GlyphProps) {
  return (
    <Glyph {...props}>
      <Path d={calendarPath} />
    </Glyph>
  )
}

// What a meter drawn positive leads its value with, and what a positive
// inline alert leads with: a check in a filled circle, the same outline as
// the error glyph with a different mark inside, so the two differ by more
// than their colour.
function CheckCircleGlyph(props: GlyphProps) {
  return (
    <Glyph {...props}>
      <Path d={checkCirclePath} />
    </Glyph>
  )
}

function CheckGlyph(props: GlyphProps) {
  return (
    <Glyph {...props}>
      <Path d={checkPath} />
    </Glyph>
  )
}

// Points down at the menu a split button's second half opens, and at the
// list a select opens.
function ChevronDownGlyph(props: GlyphProps) {
  return (
    <Glyph {...props}>
      <Path d={chevronDownPath} />
    </Glyph>
  )
}

// Points at the submenu a menu item opens. It says "further in" rather than
// "to the right", so it mirrors under a right-to-left layout.
function ChevronEndGlyph(props: GlyphProps) {
  return (
    <Glyph {...props} mirrored>
      <Path d={chevronEndPath} />
    </Glyph>
  )
}

// What the time picker's trigger draws, and the button that takes its keyboard
// entry back to the dial: the clock a time is picked from.
function ClockGlyph(props: GlyphProps) {
  return (
    <Glyph {...props}>
      <Path d={clockPath} />
    </Glyph>
  )
}

function CloseGlyph(props: GlyphProps) {
  return (
    <Glyph {...props}>
      <Path d={closePath} />
    </Glyph>
  )
}

// What a snackbar reporting a failure leads with: an exclamation mark in a
// filled circle, so the failure differs from a confirmation by a mark as well
// as by its colour.
function ErrorGlyph(props: GlyphProps) {
  return (
    <Glyph {...props}>
      <Path d={errorPath} />
    </Glyph>
  )
}

/**
 * The svg every glyph draws: the 24-unit grid its path is on, a square of the
 * slot's size filled in the slot's colour, and nothing a screen reader
 * announces, since the control around a glyph carries the name. A glyph whose
 * direction means "onward" or "back" passes `mirrored`, which turns it over
 * under a right-to-left layout as `:dir(rtl)` does on web.
 */
function Glyph({
  children,
  color,
  mirrored = false,
  size,
  style,
  testID,
}: GlyphProps & { readonly children: ReactNode; readonly mirrored?: boolean }) {
  const slot = useIconStyle()
  const side = size ?? slot.size
  return (
    <Svg
      {...HIDDEN}
      color={color ?? slot.color}
      fill="currentColor"
      height={side}
      style={StyleSheet.compose(
        mirrored && I18nManager.isRTL ? glyphStyles.mirrored : undefined,
        style,
      )}
      testID={testID}
      viewBox={`0 0 ${gridSize} ${gridSize}`}
      width={side}
    >
      {children}
    </Svg>
  )
}

// What an inline alert that informs leads with: a lowercase i in a filled
// circle.
function InfoGlyph(props: GlyphProps) {
  return (
    <Glyph {...props}>
      <Path d={infoPath} />
    </Glyph>
  )
}

// What the time picker's dial draws on the button that switches it to typed
// entry.
function KeyboardGlyph(props: GlyphProps) {
  return (
    <Glyph {...props}>
      <Path d={keyboardPath} />
    </Glyph>
  )
}

// The same rule stands for a partly selected checkbox and for a stepper's
// decrement; the two names say which is meant at the call site.
function MinusGlyph(props: GlyphProps) {
  return (
    <Glyph {...props}>
      <Path d={minusPath} />
    </Glyph>
  )
}

const IndeterminateGlyph = MinusGlyph

// What a reorderable list's handle draws: two columns of three dots. Drawn
// here until kanso-ui-core carries the path, as kanso-ui draws it; Material
// Symbols' drag indicator on the same grid. It is symmetric, so it does not
// mirror.
const DRAG_INDICATOR_PATH =
  'M9 20q-.825 0-1.412-.587T7 18t.588-1.412T9 16t1.413.588T11 18t-.587 1.413T9 20m6 0q-.825 0-1.412-.587T13 18t.588-1.412T15 16t1.413.588T17 18t-.587 1.413T15 20m-6-6q-.825 0-1.412-.587T7 12t.588-1.412T9 10t1.413.588T11 12t-.587 1.413T9 14m6 0q-.825 0-1.412-.587T13 12t.588-1.412T15 10t1.413.588T17 12t-.587 1.413T15 14M9 8q-.825 0-1.412-.587T7 6t.588-1.412T9 4t1.413.588T11 6t-.587 1.413T9 8m6 0q-.825 0-1.412-.587T13 6t.588-1.412T15 4t1.413.588T17 6t-.587 1.413T15 8'

function DragIndicatorGlyph(props: GlyphProps) {
  return (
    <Glyph {...props}>
      <Path d={DRAG_INDICATOR_PATH} />
    </Glyph>
  )
}

// What a paused progress ring draws before its word: two upright bars. Drawn
// here until kanso-ui-core carries the path, as kanso-ui draws it; it is
// Material Symbols' filled pause on the same grid.
const PAUSE_PATH = 'M14 19V5h4v14h-4Zm-8 0V5h4v14H6Z'

function PauseGlyph(props: GlyphProps) {
  return (
    <Glyph {...props}>
      <Path d={PAUSE_PATH} />
    </Glyph>
  )
}

// What a reorderable list's status line draws while a row moves: an arrow up
// beside an arrow down. Drawn here until kanso-ui-core carries the path, as
// kanso-ui draws it; Material Symbols' swap vert on the same grid. Up and
// down do not flip, so it does not mirror.
const SWAP_VERT_PATH =
  'M8 13V5.825L5.425 8.4L4 7l5-5l5 5l-1.425 1.4L10 5.825V13zm7 9l-5-5l1.425-1.4L14 18.175V11h2v7.175l2.575-2.575L20 17z'

// What an avatar with no name to take initials from draws: Material Design's
// anonymous person, a head over shoulders.
function PersonGlyph(props: GlyphProps) {
  return (
    <Glyph {...props}>
      <Path d={personPath} />
    </Glyph>
  )
}

function PlusGlyph(props: GlyphProps) {
  return (
    <Glyph {...props}>
      <Path d={plusPath} />
    </Glyph>
  )
}

function SearchGlyph(props: GlyphProps) {
  return (
    <Glyph {...props}>
      <Path d={searchPath} />
    </Glyph>
  )
}

function SwapVertGlyph(props: GlyphProps) {
  return (
    <Glyph {...props}>
      <Path d={SWAP_VERT_PATH} />
    </Glyph>
  )
}

// What an inline alert that warns leads with: an exclamation mark in a
// filled triangle, an outline of its own, so it differs from the error glyph
// by its shape as well as by its colour.
function WarningGlyph(props: GlyphProps) {
  return (
    <Glyph {...props}>
      <Path d={warningPath} />
    </Glyph>
  )
}

export {
  ArrowBackGlyph,
  ArrowDownwardGlyph,
  ArrowDropDownGlyph,
  ArrowUpwardGlyph,
  CalendarGlyph,
  CheckCircleGlyph,
  CheckGlyph,
  ChevronDownGlyph,
  ChevronEndGlyph,
  ClockGlyph,
  CloseGlyph,
  DragIndicatorGlyph,
  ErrorGlyph,
  IndeterminateGlyph,
  InfoGlyph,
  KeyboardGlyph,
  MinusGlyph,
  PauseGlyph,
  PersonGlyph,
  PlusGlyph,
  SearchGlyph,
  SwapVertGlyph,
  WarningGlyph,
}
export type { GlyphProps }
