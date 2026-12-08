// Which swiped row is open, for every SwipeActions on the screen to share:
// one row is open at a time, and a touch anywhere else closes it.
//
// The outermost ThemeScope's overlay host hears every touch that begins on
// the screen, which a tap, a scroll and another row's swipe all begin with,
// and tells this module through `touchedScreen`. A touch on the open row's
// own actions is heard there too, since it bubbles up through the host, so
// the actions' panel says so first, through `touchedActions`, as the touch
// passes it on its way up, and that touch leaves the row open for the
// action's press to close. Not a part of the library's API, and not
// exported from the package.

/** A row that can be open, as the module holds it. */
type SwipeEntry = {
  /** Closes the row, as a touch elsewhere does. */
  readonly close: () => void
}

let open: null | SwipeEntry = null

// Whether the touch now bubbling up began on the open row's actions. Set as
// it passes the actions' panel, read and cleared as it reaches the host, and
// cleared after the touch's events in any case, so a screen with no host
// leaves nothing behind for the next touch.
let onActions = false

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

/** A touch began on an open row's actions, on its way up to the host. */
function touchedActions() {
  onActions = true
  setTimeout(() => {
    onActions = false
  }, 0)
}

/**
 * A touch began on the screen: the open row closes, unless the touch began
 * on its actions.
 */
function touchedScreen() {
  if (onActions) {
    onActions = false
    return
  }
  open?.close()
}

export { closeOthers, swipeClosed, swipeOpened, touchedActions, touchedScreen }
export type { SwipeEntry }
