/// <reference lib="dom" />
// Where keyboard focus goes as a dialog or a sheet opens on the web, as
// kanso-ui's src/overlay/initial-focus.ts places it. Internal: nothing here is
// exported from the package.
//
// React Native Web's `Modal` tries to focus its first focusable descendant
// as it mounts, while it is still hidden, so the attempt lands nowhere and
// focus stays on the button that opened it, outside the surface. And the
// `Modal`'s first focusable descendant is the scrim, which takes no focus
// from a keyboard but does from a script. So the surface places focus itself,
// once it is laid out, by Kanso's rules:
//
// - a control the call site focused itself, such as a field given
//   `autoFocus`, keeps it, and so does focus in a surface opened from inside
//   this one, such as a dialog drawn in a sheet's body;
// - an alert dialog focuses its footer's first action that is not
//   destructive, which is Cancel in Kanso's order;
// - a dialog or a sheet focuses the first control in its body, or else the
//   first in its footer that is not destructive;
// - a control is passed over while it is off screen, below a collapsed bottom
//   sheet's fold or past the end of a body that scrolls, which WCAG 2.4.11
//   asks; a collapsed sheet then focuses its handle, which is on screen;
// - with nothing to focus, the surface's own panel takes focus, so it is
//   never left on the page behind.
//
// The first is the call site's choice, so once it holds the surface stops
// placing focus for that opening. A destructive action is never chosen by the
// surface: a `critical` Button marks itself in the surface's
// `CriticalActionsContext`, which is the set this reads.
//
// On iOS and Android nothing here runs. There the screen reader is sent to
// the headline as the surface shows, which is the start of the question and
// never an action, and React Native moves no keyboard focus by itself.

/**
 * The parts of an open surface that decide where focus goes, as the nodes
 * their refs hold: DOM elements under React Native Web, and native views,
 * which nothing here reads, on iOS and Android.
 */
type PanelFocusParts = {
  readonly body: unknown
  readonly footer: unknown
  readonly handle: unknown
  /**
   * The windows of the surfaces opened from inside this one that are open,
   * such as a dialog or a picker drawn in a sheet's body, where focus is
   * theirs.
   */
  readonly nested?: readonly unknown[]
  readonly panel: unknown
  readonly role: 'alertdialog' | 'dialog'
  /**
   * How much of the panel shows from its top edge once it rests, where it
   * rests partly below the window, as a collapsed bottom sheet does; the
   * whole panel otherwise.
   */
  readonly shown?: number
}

const FOCUSABLE =
  'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])'

// What React Native Web draws a `Modal`'s window as.
const WINDOW = '[aria-modal="true"]'

// The DOM element React Native Web hands a ref, or nothing on iOS and
// Android, where a ref is a native view.
function elementOf(node: unknown): HTMLElement | null {
  return typeof HTMLElement !== 'undefined' && node instanceof HTMLElement
    ? node
    : null
}

// The controls inside `root` that a keyboard reaches, in document order.
function focusablesIn(root: HTMLElement | null): HTMLElement[] {
  if (root === null) {
    return []
  }

  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (element) =>
      !element.hasAttribute('disabled') &&
      element.closest('[aria-hidden="true"]') === null &&
      element.getClientRects().length > 0,
  )
}

/**
 * Whether focus is someone else's to keep: on a control inside the panel that
 * the surface did not put there, inside a surface opened from inside this
 * one, such as a dialog drawn in a sheet's body, which React Native Web draws
 * as a `Modal` of its own beside this one's rather than inside it, or inside
 * any modal window shown after this one's. React Native Web appends each
 * `Modal` to the document as it renders, so a later window is one above this
 * one, such as a picker opened in a sheet or a dialog the app draws beside
 * it. Focus in the surface this one was opened from, or in any window shown
 * before it, is not, so the dialog takes focus from the sheet whichever is
 * laid out first.
 */
function focusTakenFrom(
  panel: HTMLElement,
  nested: readonly unknown[],
  active: Element | null,
  placed: Element | null,
): boolean {
  if (active === null || active === panel || active === placed) {
    return false
  }

  return (
    [panel, ...nested.map(elementOf)].some(
      (root) => root?.contains(active) === true,
    ) || inLaterWindow(panel, active)
  )
}

/**
 * Where focus goes in a surface that has just been laid out, or nothing where
 * it stays: on a control the call site focused inside it already, or in
 * another surface. `placed` is where this put focus before, which is no call
 * site's choice, so a surface whose layout changed under it is placed again.
 */
function initialFocusOf(
  parts: PanelFocusParts,
  critical: ReadonlySet<unknown>,
  active: Element | null,
  placed: Element | null = null,
): HTMLElement | null {
  // A surface whose panel has left the document, as one closed mid-frame
  // has, places nothing.
  const panel = elementOf(parts.panel)
  if (panel === null || !panel.isConnected) {
    return null
  }

  if (focusTakenFrom(panel, parts.nested ?? [], active, placed)) {
    return null
  }

  const body = elementOf(parts.body)
  const footer = elementOf(parts.footer)
  const handle = elementOf(parts.handle)
  const panelBox = panel.getBoundingClientRect()
  // The part of the panel that shows once it rests, and never past the
  // window's bottom edge: a sheet still settling may not yet have the height
  // it rests at, and a control below the window is off screen whatever the
  // panel's measurements say.
  const shownBottom = Math.min(
    panelBox.top + (parts.shown ?? panelBox.height),
    window.innerHeight,
  )

  // On screen: inside the part of the panel that shows once it rests, and
  // inside the body's own box where the body scrolls past it.
  const onScreen = (element: HTMLElement) => {
    const box = element.getBoundingClientRect()
    if (box.bottom > shownBottom) {
      return false
    }
    if (body?.contains(element) === true) {
      const room = body.getBoundingClientRect()
      return box.top >= room.top && box.bottom <= room.bottom
    }
    return true
  }
  const safe = (element: HTMLElement) =>
    !critical.has(element) && onScreen(element)
  const firstSafe = (root: HTMLElement | null) =>
    focusablesIn(root).find(safe) ?? null

  if (parts.role === 'alertdialog') {
    return firstSafe(footer) ?? panel
  }

  const first = focusablesIn(body).at(0)
  if (first !== undefined && safe(first)) {
    return first
  }

  const action = firstSafe(footer)
  if (action !== null) {
    return action
  }

  return handle !== null && onScreen(handle) ? handle : panel
}

// Whether `active` is inside a modal window that comes after the one `panel`
// is in, which is one shown above it.
function inLaterWindow(panel: HTMLElement, active: Element) {
  const window = active.closest(WINDOW)
  if (window === null || window.contains(panel)) {
    return false
  }

  return (
    (panel.compareDocumentPosition(window) &
      Node.DOCUMENT_POSITION_FOLLOWING) !==
    0
  )
}

/**
 * Moves focus into a surface that has just been laid out on the web, by the
 * rules above, and hands back where it went, or nothing where focus is the
 * call site's or another surface's, which ends the placing for this opening.
 * Never scrolls the page or the body to reach the control.
 *
 * Whether the control shows its ring is the browser's `:focus-visible` rule:
 * focus moved by a script after a pointer press shows none, and after a key
 * shows one, so a surface opened with a pointer focuses without a ring, as
 * kanso-ui's does after React Aria's pointer modality.
 */
function placeInitialFocus(
  parts: PanelFocusParts,
  critical: ReadonlySet<unknown>,
  placed: Element | null = null,
): Element | null {
  if (typeof document === 'undefined') {
    return null
  }

  const target = initialFocusOf(parts, critical, document.activeElement, placed)
  if (target === null) {
    return null
  }

  target.focus({ preventScroll: true })
  return target
}

/**
 * The node a `ScrollView` scrolls, which is the element focus reads under
 * React Native Web, from the ref the `ScrollView` hands over.
 */
function scrollNodeOf(view: null | { getScrollableNode: () => unknown }) {
  return view === null ? null : view.getScrollableNode()
}

/**
 * The modal window a node is drawn in on the web, or nothing on iOS and
 * Android, where a ref is a native view.
 */
function windowOf(node: unknown): Element | null {
  return elementOf(node)?.closest(WINDOW) ?? null
}

export { initialFocusOf, placeInitialFocus, scrollNodeOf, windowOf }
export type { PanelFocusParts }
