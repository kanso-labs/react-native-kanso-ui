import type { PressableProps } from 'react-native'

import { useCallback, useRef } from 'react'
import { Platform } from 'react-native'

import type { ResolvedTheme } from '../theme/scope'
import type { Palette } from './palettes'

import { themedStyles } from '../theme/styles'
import { palette } from './palettes'

// What makes a button unavailable, shared by Button and IconButton as web's
// src/button is: a button an action cannot be taken with for now, for a
// reason the component draws in words, Button after its label and
// IconButton in a tooltip of its own.
//
// **It is reached and read, and takes no press.** It reports itself
// disabled, and the components hand its Pressable no `onPress`, no
// `onLongPress` of the call site's, and no trigger's or link's either, so a
// press does nothing. What keeps it reachable differs by platform:
//
// - On iOS and Android a disabled button is already reached by VoiceOver and
//   TalkBack, so an unavailable one is the disabled state, said through
//   `aria-disabled`, which VoiceOver reads as dimmed and TalkBack as
//   disabled, with the reason as its hint. Android turns the view's enabled
//   state off for either, so a hardware keyboard passes over it as it passes
//   over a disabled one.
// - On the web React Native Web takes a disabled button out of the tab
//   order: it gives a disabled Pressable a `tabIndex` of -1, and for any
//   disabled state it is handed, `disabled` or `aria-disabled` alike, it
//   also writes the `<button>` element's own `disabled` attribute, which no
//   `tabIndex` brings back. So the Pressable is told nothing of the state,
//   and `useUnavailableMark` writes `aria-disabled="true"` onto the element
//   itself, which keeps its `tabIndex` of 0, as web's unavailable button
//   keeps its place in the tab order.
//
// **The reason describes the button.** On iOS and Android it is the
// accessibility hint, after any hint the call site or a Tooltip gives, which
// VoiceOver and TalkBack read after the name and the state: "Search, dimmed,
// button, Needs a connection". React Native Web drops the hint, so there the
// button points at the drawn reason with `aria-describedby`, after any id the
// call site names, as web's does. There the button also takes its name from
// its content, as web's does, with the reason hidden from it, rather than
// from an `aria-label`: a label that leaves out text drawn inside the button
// is what axe's `label-content-name-mismatch` refuses.
//
// **It is drawn one way for every variant**, as web's is: over no fill,
// inside a 1dp dashed `outline` edge, with its label and icon in
// `ink-muted`, and with no state layer or ripple, so the state rests on the
// edge's dashes as well as on colour. Under forced colours on the web the
// dashes stay, and the label, the icon and the edge take `GrayText`, as
// web's do. iOS and Android have no such mode.

/**
 * Whether a button is unavailable, and why. Written apart from the three
 * forms, which it crosses: a plain button and a link may be unavailable, and
 * a toggle may not. Each branch names what the other refuses, so a reason
 * beside `isDisabled`, `isPending` or a toggle's props is a compile error
 * rather than two states drawn at once. The reason may be `undefined`, so a
 * call site can pass one only while it holds: `offline ? reason :
 * undefined`.
 */
type ButtonAvailability =
  | {
      readonly defaultSelected?: never
      /** Refused beside `unavailableReason`: a button is one or the other. */
      readonly isDisabled?: false
      /** Refused beside `unavailableReason`: a button is one or the other. */
      readonly isPending?: false
      readonly isSelected?: never
      readonly onChange?: never
      /**
       * Why the button cannot be used for now, in words, such as "Needs a
       * connection". Given one, the button is unavailable rather than
       * disabled: a screen reader still reaches it, and so does the
       * keyboard, except a hardware keyboard on Android, which passes over
       * it as it passes over a disabled button. It is read with the reason
       * after its name, and it takes no press, so none of `onPress`,
       * `onLongPress`, `onPressIn` and `onPressOut` is called, a standard
       * ButtonGroup does not widen it, a submit button submits nothing and
       * a link goes nowhere. It is drawn over no fill
       * inside a dashed 1dp edge, with its label in `ink-muted`, so the
       * state does not rest on colour.
       *
       * Refused beside `isDisabled`, `isPending` and a toggle's props.
       */
      readonly unavailableReason?: string
    }
  | { readonly unavailableReason?: undefined }

/** What describes an unavailable button, to spread onto its Pressable. */
type UnavailableProps = Pick<PressableProps, 'accessibilityHint'> & {
  readonly 'aria-describedby'?: string
  readonly 'aria-disabled'?: true
}

// The dashed edge, the same 1dp as an outlined button's.
const DASHED = 'dashed'

/**
 * The unavailable look, in the palette's shape, so a component draws it as it
 * draws any other container: no fill, the dashed `outline` edge, and content
 * in `ink-muted`. The edge's width is the component's, which gives it back
 * out of the padding as an outlined button's is.
 */
const unavailablePaletteOf = themedStyles(({ colors }) =>
  palette(colors.inkMuted, {
    backgroundColor: 'transparent',
    borderColor: colors.outline,
    borderStyle: DASHED,
  }),
)

/**
 * The ids that describe the button already, which the web's description of an
 * unavailable one follows. `aria-describedby` is not in React Native's types,
 * so it is read off the rest props as React Native Web reads it.
 */
function describedByOf(props: object): string | undefined {
  const value: unknown = Reflect.get(props, 'aria-describedby')
  return typeof value === 'string' ? value : undefined
}

/** The same look under forced colours on the web; see the header. */
const forcedUnavailablePalette = palette('GrayText', {
  backgroundColor: 'transparent',
  borderColor: 'GrayText',
  borderStyle: DASHED,
})

// Whether a node is a DOM element, as React Native Web's host nodes are.
function isElement(node: unknown): node is Element {
  return (
    typeof node === 'object' &&
    node !== null &&
    'setAttribute' in node &&
    typeof node.setAttribute === 'function'
  )
}

function joined(
  first: string | undefined,
  second: string,
  separator: string,
): string {
  return first === undefined || first === ''
    ? second
    : `${first}${separator}${second}`
}

/** The unavailable look, in `GrayText` under forced colours on the web. */
function unavailablePalette(theme: ResolvedTheme, forced: boolean): Palette {
  return forced ? forcedUnavailablePalette : unavailablePaletteOf(theme)
}

/**
 * What a button with a reason hands its Pressable: the reason as its
 * description, after the hint or the ids that already describe it, and,
 * while it is unavailable rather than disabled, its state; see the header.
 * `reasonId` is the id of the drawn reason, which the web points at. A
 * selecting ButtonGroup's button with a reason is disabled instead, and is
 * still described by it, as web's is.
 */
function unavailableProps(
  reason: string,
  reasonId: string,
  {
    accessibilityHint,
    'aria-describedby': describedBy,
  }: {
    readonly accessibilityHint: string | undefined
    readonly 'aria-describedby': string | undefined
  },
  isUnavailable: boolean,
): UnavailableProps {
  if (Platform.OS === 'web') {
    return {
      accessibilityHint,
      'aria-describedby': joined(describedBy, reasonId, ' '),
    }
  }

  return {
    accessibilityHint: joined(accessibilityHint, reason, ', '),
    ...(isUnavailable ? { 'aria-disabled': true } : undefined),
  }
}

/**
 * A ref for an unavailable button's node, which writes `aria-disabled` onto
 * the element on the web while the button is unavailable, and takes it off
 * again when it no longer is; see the header. It touches the attribute only
 * while it set it, so a disabled button's own, which React writes, is left
 * alone. iOS and Android take the state from `unavailableProps`.
 */
function useUnavailableMark(isUnavailable: boolean) {
  const marked = useRef<Element | null>(null)

  return useCallback(
    (node: unknown) => {
      if (Platform.OS !== 'web') {
        return
      }
      marked.current?.removeAttribute('aria-disabled')
      marked.current = null
      if (isUnavailable && isElement(node)) {
        node.setAttribute('aria-disabled', 'true')
        marked.current = node
      }
    },
    [isUnavailable],
  )
}

export {
  describedByOf,
  unavailablePalette,
  unavailableProps,
  useUnavailableMark,
}
export type { ButtonAvailability, UnavailableProps }
