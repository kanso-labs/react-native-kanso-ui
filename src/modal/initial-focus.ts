/// <reference lib="dom" />
// Where keyboard focus goes as a dialog or a sheet opens on the web, as
// kanso-ui's src/overlay/initial-focus.ts places it. Internal: nothing here is
// exported from the package.
//
// React Native Web's `Modal` tries to focus its first focusable descendant
// as it mounts, while it is still hidden, so the attempt lands nowhere and
// focus stays on the button that opened it, outside the surface. And its
// first focusable descendant is the scrim, which takes no focus from a
// keyboard but does from a script. So the surface places focus itself, once
// it is laid out, by Kanso's rules:
//
// - a control the call site focused itself, such as a field given
//   `autoFocus`, keeps it;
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
// A destructive action is never chosen: a `critical` Button marks itself in
// the surface's `CriticalActionsContext`, which is the set this reads.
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
 * Where focus goes in a surface that has just been laid out, or nothing where
 * it stays: on a control the call site focused inside it already.
 */
function initialFocusOf(
  parts: PanelFocusParts,
  critical: ReadonlySet<unknown>,
  active: Element | null,
): HTMLElement | null {
  const panel = elementOf(parts.panel)
  if (panel === null) {
    return null
  }

  if (active !== null && active !== panel && panel.contains(active)) {
    return null
  }

  const body = elementOf(parts.body)
  const footer = elementOf(parts.footer)
  const handle = elementOf(parts.handle)
  const panelBox = panel.getBoundingClientRect()
  const shownBottom = panelBox.top + (parts.shown ?? panelBox.height)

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

/**
 * Moves focus into a surface that has just been laid out on the web, by the
 * rules above. Never scrolls the page or the body to reach the control.
 */
function placeInitialFocus(
  parts: PanelFocusParts,
  critical: ReadonlySet<unknown>,
) {
  if (typeof document === 'undefined') {
    return
  }

  initialFocusOf(parts, critical, document.activeElement)?.focus({
    preventScroll: true,
  })
}

/**
 * The node a `ScrollView` scrolls, which is the element focus reads under
 * React Native Web, from the ref the `ScrollView` hands over.
 */
function scrollNodeOf(view: null | { getScrollableNode: () => unknown }) {
  return view === null ? null : view.getScrollableNode()
}

export { initialFocusOf, placeInitialFocus, scrollNodeOf }
export type { PanelFocusParts }
