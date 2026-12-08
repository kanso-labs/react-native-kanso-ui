// Which swiped row is open, for every SwipeActions on the screen to share:
// one row is open at a time, and a touch anywhere else closes it.
//
// The outermost ThemeScope's overlay host hears every touch that begins on
// the screen, which a tap, a scroll and another row's swipe all begin with,
// and tells this module through `touchedScreen`. A touch on the open row
// itself is heard there too, since it bubbles up through the host, so the row
// says so first, through `touchedRow`, as the touch passes it on its way up,
// and that touch leaves the row to its own handlers: an action's press, the
// cover's, or the pan. A touch can pass more than one host, as one inside a
// dialog does, so each host reads that mark without clearing it. Not a part
// of the library's API, and not exported from the package.

/** A row that can be open, as the module holds it. */
type SwipeEntry = {
  /** Closes the row, as a touch elsewhere does. */
  readonly close: () => void
}

let open: null | SwipeEntry = null

// Whether the touch now bubbling up began on the open row. Set as it passes
// the row, read by each host it reaches, and cleared once the touch's events
// have run, so the next touch starts afresh.
let onRow = false

/** Closes whichever row is open, unless it is `entry`. */
function closeOthers(entry: SwipeEntry) {
  if (open !== null && open !== entry) {
    open.close()
  }
}

/** `entry` has closed, or left the screen. */
function swipeClosed(entry: SwipeEntry) {
  if (open === entry) {
    open = null
  }
}

/** `entry` is open: whichever row was open before it closes. */
function swipeOpened(entry: SwipeEntry) {
  closeOthers(entry)
  open = entry
}

/** A touch began on the open row, on its way up to the hosts. */
function touchedRow() {
  onRow = true
  setTimeout(() => {
    onRow = false
  }, 0)
}

/**
 * A touch began on the screen: the open row closes, unless the touch began
 * on the row itself.
 */
function touchedScreen() {
  if (!onRow) {
    open?.close()
  }
}

export { closeOthers, swipeClosed, swipeOpened, touchedRow, touchedScreen }
export type { SwipeEntry }
