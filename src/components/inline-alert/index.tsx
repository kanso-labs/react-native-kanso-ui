import type { ComponentRef, ReactNode, Ref } from 'react'
import type {
  ColorValue,
  HostInstance,
  StyleProp,
  TextStyle,
  ViewProps,
  ViewStyle,
} from 'react-native'

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  AccessibilityInfo,
  Text as NativeText,
  Platform,
  StyleSheet,
  View,
} from 'react-native'

import type { ResolvedTheme } from '../../theme/scope'
import type { EmptyStateAction } from '../empty-state'

import { useForcedColors } from '../../field/contrast'
import {
  CheckCircleGlyph,
  ErrorGlyph,
  InfoGlyph,
  WarningGlyph,
} from '../../glyphs'
import { IconStyleContext } from '../../glyphs/icon-style'
import { spokenTextOf } from '../../plain-text'
import { sendScreenReaderTo } from '../../screen-reader'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { nativeWeight, useTypeRole } from '../../typography/roles'
import { Button } from '../button'

// Kanso's inline alert (`k-alert`), as kanso-ui's InlineAlert draws it: a
// short message in the flow of a screen, beside what it is about, that says
// something is late, done, worth knowing or broken, and stays until that
// changes. Material Design has no inline alert; this follows Kanso's page,
// which takes Spectrum's in-line alert pattern: an icon, a bold lead, then
// plain text, so a reader who stops at the lead still knows what happened.
//
// The container is a soft tonal fill with `radius-kanso-md` corners, padded
// 12dp with 16 at the end, its parts 10dp apart, web's literal gap, which
// falls between two steps of Kanso's spacing, and the text in
// `t-body-small`. The icon is Kanso's 20dp medium icon. The lead is bold.
// Each tone is its soft fill under its `on-…-soft` text:
//
// - `caution`, for something late or needing attention, on `caution-soft`
//   with the warning icon in `caution`;
// - `positive`, for something done, on `positive-soft` with the check icon
//   in the text colour;
// - `info`, the default, for something worth knowing, on `accent-soft` with
//   the info icon in the text colour;
// - `critical`, for something that failed, on `critical-soft` with the error
//   icon in `critical`.
//
// The icon may be the bright colour because it is a graphic, held to 3:1
// rather than to text's 4.5:1; the words stay in the dark `on-…-soft`
// colour, which `caution` as text on its own fill would fall under. The
// icon's shape and the lead's words say the tone too, so it never rests on
// colour alone, and the icon is hidden from assistive technology. `icon`
// swaps it for a closer one in the same tone, handed the tone's colour and
// the 20dp size through the icon slot, as every icon slot here hands them.
//
// The one action is the library's Button, Kanso's ink button at its 32dp
// `xs` size, at the end of the line. It takes the `action` object Snackbar
// and EmptyState take, a link where it has an `href`. Kanso asks for a 48dp
// target on a phone, and the button's own `hitSlop` reaches 8dp past it
// above and below; its wrapper is laid out over that reach, 8dp of padding
// either side taken back by the same negative margin, so the slop lies inside
// its parent's bounds, where Android hit-tests it, and the alert's 12dp of
// padding holds it.
//
// If the action goes while it holds focus — the alert turning positive once it
// is fixed, say — focus moves to the alert's words rather than falling to the
// screen. Whether it held focus is read as the button leaves, when its
// wrapper's ref is handed `null`, which React does before it takes the element
// out. That is the ref's `null` rather than a cleanup it returns, since React
// Native Web's view merges the refs it is given and drops a cleanup. It is read
// on the web from the document's active element, as web's does. On iOS and
// Android no event says where a screen reader's cursor is, so the action counts
// as holding focus from a press, which a VoiceOver or TalkBack double-tap is,
// as well as while the keyboard's focus is on it. A press leaves the reader's
// cursor on the button, but a reader that moves on sends no blur, so the press
// counts only until the alert first answers it: the first commit after it that
// changes the alert's tone or its words, or takes the action out, ends it. The
// action's label is left out of that, since a call site that relabels the
// action while a retry runs, to "Trying…" say, leaves the cursor on the same
// button. An answer that takes a while, such as a retry over a slow network,
// still finds the cursor where the press left it. A press
// nothing answers is given up after `PRESS_CEILING`, so an action taken out
// long afterwards leaves the cursor wherever the reader has since put it. Web's
// alert moves focus to itself; here it moves to the words, which are one
// element on every platform, so a screen reader on iOS and Android, sent there,
// reads what the alert now says. That is sent a frame after the commit that
// takes the action out, once the reader has the new layout, so its own answer
// to the change does not land after the handoff and move the cursor again. On
// the web the words take `tabIndex={-1}` only for that handoff and give it up
// with focus, so a click on them otherwise moves focus nowhere. An alert that
// goes away whole cannot do this for itself, which is why the component's
// documentation asks the call site to.
//
// An alert there when the screen opens takes no role. One added afterwards
// is `live`: it takes `role="status"`, and a critical one `role="alert"`.
// Under React Native Web that is a live region, announced when what is in it
// changes, and one inserted already filled is not announced reliably, so a
// live alert mounts its region with the role and its words and action under
// `aria-hidden`, and lifts that a frame later, as web's does; it does the
// same for its words whenever its role changes. The action waits with them
// only as the region mounts: by a later change it may hold focus, and focus
// inside an element under `aria-hidden` is lost to a screen reader for that
// frame. The words stay on screen throughout, so the box keeps its size;
// only the accessibility tree waits. The region is `aria-atomic`, so a later
// change to the lead or the detail alone reads the whole alert. iOS and
// Android have no live region a reader can rely on for a view that arrives
// filled, so a live alert there says its words through the screen reader as
// it arrives, and again when its role or its words change, as Snackbar says
// its message. What it says is read off the lead and the detail, which have
// to be text for that: strings and numbers, fragments, and React Native's or
// the library's `Text`. Words drawn by any other component, such as a `Link`
// or a translation component, cannot be read off it, so such an alert says
// nothing there, and a development build warns.
//
// Under forced colours on the web the fill is painted over, so the container
// keeps a 1dp border in its place, in `ink`, which the mode recolours, as
// Card's boundary does, and its padding gives up what the border takes. iOS
// and Android keep the fill under their own contrast settings.

// Web's gap between the icon, the words and the action.
const GAP = 10

// The longest a press of the action counts as holding a screen reader's
// cursor on iOS and Android while nothing in the alert changes; see the
// comment at the top.
const PRESS_CEILING = 10_000

// The 48dp target's reach past the 32dp button, above and below.
const TARGET_REACH = 8

const FORCED_BORDER = 1

type Colors = ResolvedTheme['colors']

// The `action` object EmptyState and Snackbar take, the same type rather
// than a copy, so the two cannot drift.
type InlineAlertAction = EmptyStateAction

type InlineAlertProps = Omit<ViewProps, 'children' | 'role' | 'style'> & {
  /**
   * The one action that fixes what the alert says, drawn as the ink button
   * at the end of the line, as Snackbar and EmptyState take theirs.
   */
  readonly action?: InlineAlertAction | undefined
  /**
   * The detail, after the lead: what happened and how to fix it. A `live`
   * alert says its lead and detail on iOS and Android, which reads them as
   * text: strings and numbers, fragments, and React Native's or the
   * library's `Text`. Words another component draws, such as a `Link`'s, are
   * not read there, and a development build warns.
   */
  readonly children?: ReactNode
  /**
   * An icon in place of the tone's, for a closer one in the same tone. It is
   * handed the tone's colour and 20dp size through the icon slot, and hidden
   * from assistive technology as the tone's is.
   */
  readonly icon?: ReactNode
  /**
   * Whether the alert was added after the screen opened, so assistive
   * technology hears it: it takes `role="status"`, or `role="alert"` when
   * `tone` is `critical`. Leave it off for an alert that is there on load.
   */
  readonly live?: boolean | undefined
  readonly ref?: Ref<ComponentRef<typeof View>>
  readonly style?: StyleProp<ViewStyle>
  /**
   * The lead, in bold: the situation in a word or a short sentence, such as
   * "Late" or "Couldn't save the file."
   */
  readonly title?: ReactNode
  /**
   * What the alert says: `caution`, `positive`, `info`, the default, or
   * `critical`, for something that failed. The icon comes with the tone.
   */
  readonly tone?: InlineAlertTone | undefined
}

type InlineAlertTone = 'caution' | 'critical' | 'info' | 'positive'

// Each tone's fill and words, and the icon's colour where it is not the
// words'.
const TONES = {
  caution: ['cautionSoft', 'onCautionSoft', 'caution'],
  critical: ['criticalSoft', 'onCriticalSoft', 'critical'],
  info: ['accentSoft', 'onAccentSoft', 'onAccentSoft'],
  positive: ['positiveSoft', 'onPositiveSoft', 'onPositiveSoft'],
} as const satisfies Record<
  InlineAlertTone,
  readonly [keyof Colors, keyof Colors, keyof Colors]
>

const GLYPHS = {
  caution: WarningGlyph,
  critical: ErrorGlyph,
  info: InfoGlyph,
  positive: CheckCircleGlyph,
} as const

const styles = StyleSheet.create({
  action: {
    alignSelf: 'center',
    flexShrink: 0,
    marginStart: 'auto',
    marginVertical: -TARGET_REACH,
    paddingVertical: TARGET_REACH,
  },
  body: {
    flexBasis: 0,
    flexGrow: 1,
    minWidth: 0,
  },
  icon: {
    alignItems: 'center',
    flexShrink: 0,
    justifyContent: 'center',
  },
})

const stylesOf = themedStyles(
  ({ colors, radii, sizing, spacing, typography }) =>
    StyleSheet.create({
      forced: {
        borderColor: colors.ink,
        borderWidth: FORCED_BORDER,
        paddingBottom: spacing.kansoMd - FORCED_BORDER,
        paddingEnd: spacing.kansoLg - FORCED_BORDER,
        paddingStart: spacing.kansoMd - FORCED_BORDER,
        paddingTop: spacing.kansoMd - FORCED_BORDER,
      },
      icon: {
        height: sizing.kansoIconMd,
        width: sizing.kansoIconMd,
      },
      root: {
        alignItems: 'flex-start',
        borderRadius: radii.kansoMd,
        flexDirection: 'row',
        gap: GAP,
        minWidth: 0,
        paddingBottom: spacing.kansoMd,
        paddingEnd: spacing.kansoLg,
        paddingStart: spacing.kansoMd,
        paddingTop: spacing.kansoMd,
      },
      title: {
        fontWeight: nativeWeight(typography.weightBold),
      },
    }),
)

// What the alert reads of a web element: React Native Web's views are the
// DOM's own elements, which the library's types, written for iOS and
// Android, do not describe.
type WebElement = {
  addEventListener: (
    type: 'blur',
    listener: () => void,
    options: { once: boolean },
  ) => void
  contains: (other: unknown) => boolean
  focus: (options: { preventScroll: boolean }) => void
  hasAttribute: (name: string) => boolean
  removeAttribute: (name: string) => void
  setAttribute: (name: string, value: string) => void
}

// The action's button, a link when it has an `href`, as EmptyState draws
// its own. A press counts as focus as well as the keyboard's focus does —
// see the comment at the top.
function AlertButton({
  action,
  onFocusChange,
  onPressed,
}: {
  readonly action: InlineAlertAction
  readonly onFocusChange: (focused: boolean) => void
  readonly onPressed: () => void
}) {
  const own = {
    onBlur: () => {
      onFocusChange(false)
    },
    onFocus: () => {
      onFocusChange(true)
    },
    onPress: () => {
      onPressed()
      action.onPress?.()
    },
  }

  return action.href === undefined ? (
    <Button {...own} size="xs" variant="filled">
      {action.label}
    </Button>
  ) : (
    <Button {...own} href={action.href} size="xs" variant="filled">
      {action.label}
    </Button>
  )
}

function fillOf(color: ColorValue): ViewStyle {
  return { backgroundColor: color }
}

function inkOf(color: ColorValue): TextStyle {
  return { color }
}

/**
 * A short message beside what it is about, saying something is late, done,
 * worth knowing or broken: an icon naming the tone, a bold lead, the detail,
 * and at most one action that fixes it. The component writes the space
 * between the lead and the detail.
 *
 * ```tsx
 * <InlineAlert
 *   action={{ label: 'Try again', onPress: retry }}
 *   title="Couldn't save the file."
 *   tone="critical"
 * >
 *   Check the connection and try again.
 * </InlineAlert>
 * ```
 *
 * An alert ends by going away or by turning positive. Turning positive is
 * the form that keeps a reader's place: when the action goes while it holds
 * focus, the alert's words take focus. An alert that is removed whole
 * cannot, so a call site removing one whose action had focus moves focus
 * somewhere sensible itself, such as the control the alert was about.
 */
function InlineAlert({
  action,
  children,
  icon,
  live = false,
  ref,
  style,
  title,
  tone = 'info',
  ...props
}: InlineAlertProps) {
  const theme = useTheme()
  const own = stylesOf(theme)
  const bodyRole = useTypeRole('tBodySmall')
  const forced = useForcedColors()
  const [fill, words, mark] = TONES[tone]
  const Glyph = GLYPHS[tone]
  const hasAction = action !== undefined
  const role = live ? (tone === 'critical' ? 'alert' : 'status') : undefined
  const web = Platform.OS === 'web'
  // The role the words were last revealed under on the web; a live alert's
  // words stay hidden from assistive technology for a frame under a new role
  // — see the comment at the top.
  const [revealedFor, setRevealedFor] = useState<typeof role>(undefined)
  const hidden =
    web && role !== undefined && revealedFor !== role ? true : undefined
  // The action waits only as the region first mounts — see the comment at
  // the top.
  const actionHidden =
    hidden === true && revealedFor === undefined ? true : undefined
  const [body, setBody] = useState<HostInstance | null>(null)
  const spoken = useMemo(() => {
    const parts = [spokenTextOf(title), spokenTextOf(children)]
    return parts.some((part) => part === undefined)
      ? undefined
      : parts.filter((part) => part !== '').join(' ')
  }, [children, title])
  // What the alert says and whether it offers an action, a change to which
  // answers a press. The action's label is left out, since relabelling it
  // leaves the cursor on the same button, and so are words that cannot be
  // read off the alert, since they are drawn anew on every render whether
  // they changed or not.
  const content = [tone, hasAction ? 'action' : '', spoken ?? ''].join('\u0000')
  // Whether the button holds focus on iOS and Android, by the keyboard or a
  // press, what the alert was as it was pressed, and whether the action held
  // focus as it left — see the comment at the top.
  const actionFocused = useRef(false)
  const actionPressed = useRef(false)
  const pressedOn = useRef<string | undefined>(undefined)
  const pressCeiling = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  )
  const latestContent = useRef(content)
  const actionHadFocus = useRef(false)
  const endPress = useCallback(() => {
    actionPressed.current = false
    pressedOn.current = undefined
    clearTimeout(pressCeiling.current)
  }, [])
  const onActionFocus = useCallback(
    (focused: boolean) => {
      actionFocused.current = focused
      // A blur says focus has gone elsewhere, a press's included.
      if (!focused) {
        endPress()
      }
    },
    [endPress],
  )
  const onActionPressed = useCallback(() => {
    actionPressed.current = true
    pressedOn.current = latestContent.current
    clearTimeout(pressCeiling.current)
    pressCeiling.current = setTimeout(endPress, PRESS_CEILING)
  }, [endPress])

  // The first commit that changes the alert after a press answers it, and
  // ends the press. The action's ref has already read the press by then
  // where that commit takes the action out.
  useLayoutEffect(() => {
    latestContent.current = content
    if (pressedOn.current !== undefined && pressedOn.current !== content) {
      endPress()
    }
  }, [content, endPress])

  useEffect(
    () => () => {
      clearTimeout(pressCeiling.current)
    },
    [],
  )

  const actionWrapper = useRef<HostInstance | null>(null)
  const actionRef = useCallback(
    (wrapper: HostInstance | null) => {
      if (wrapper !== null) {
        actionWrapper.current = wrapper
        return
      }
      const element = webElementOf(actionWrapper.current)
      actionHadFocus.current =
        element === undefined
          ? actionFocused.current || actionPressed.current
          : element.contains(pageFocus()?.active)
      actionFocused.current = false
      endPress()
      actionWrapper.current = null
    },
    [endPress],
  )

  useEffect(() => {
    if (!web || role === undefined) {
      return undefined
    }
    const frame = requestAnimationFrame(() => {
      setRevealedFor(role)
    })
    return () => {
      cancelAnimationFrame(frame)
    }
  }, [role, web])

  const native = Platform.OS === 'ios' || Platform.OS === 'android'
  if (__DEV__ && native && role !== undefined && spoken === undefined) {
    warnUnreadWords()
  }

  // iOS and Android say a live alert's words as it arrives, and again when
  // its role or its words change.
  useEffect(() => {
    if (role !== undefined && spoken !== undefined && spoken !== '' && native) {
      AccessibilityInfo.announceForAccessibilityWithOptions(spoken, {
        queue: true,
      })
    }
  }, [native, role, spoken])

  // Focus moves to the alert only when it has fallen to the screen with the
  // action, never away from somewhere a reader has since put it.
  useLayoutEffect(() => {
    if (hasAction || !actionHadFocus.current) {
      return undefined
    }
    actionHadFocus.current = false
    const element = webElementOf(body)
    if (element === undefined) {
      if (body === null) {
        return undefined
      }
      const frame = requestAnimationFrame(() => {
        sendScreenReaderTo(body)
      })
      return () => {
        cancelAnimationFrame(frame)
      }
    }
    const page = pageFocus()
    if (
      page !== undefined &&
      page.active !== null &&
      page.active !== page.body
    ) {
      return undefined
    }
    if (!element.hasAttribute('tabindex')) {
      element.setAttribute('tabindex', '-1')
      element.addEventListener(
        'blur',
        () => {
          element.removeAttribute('tabindex')
        },
        { once: true },
      )
    }
    element.focus({ preventScroll: true })
    return undefined
  }, [body, hasAction])

  const iconColor = theme.colors[mark]
  const slot = useMemo(
    () => ({ color: iconColor, size: theme.sizing.kansoIconMd }),
    [iconColor, theme.sizing.kansoIconMd],
  )
  const lead = isEmpty(title) ? null : (
    <NativeText style={own.title}>{title}</NativeText>
  )

  return (
    <View
      {...props}
      aria-atomic={web && role !== undefined ? true : undefined}
      ref={ref}
      role={role}
      style={composeStyles<ViewStyle>(
        own.root,
        fillOf(theme.colors[fill]),
        forced ? own.forced : undefined,
        style,
      )}
    >
      <View aria-hidden style={composeStyles<ViewStyle>(styles.icon, own.icon)}>
        {isEmpty(icon) ? (
          <Glyph color={iconColor} size={theme.sizing.kansoIconMd} />
        ) : (
          <IconStyleContext value={slot}>{icon}</IconStyleContext>
        )}
      </View>
      <NativeText
        aria-hidden={hidden}
        ref={setBody}
        style={composeStyles<TextStyle>(
          bodyRole,
          inkOf(theme.colors[words]),
          styles.body,
        )}
      >
        {lead}
        {lead !== null && !isEmpty(children) ? ' ' : null}
        {children}
      </NativeText>
      {hasAction ? (
        <View aria-hidden={actionHidden} ref={actionRef} style={styles.action}>
          <AlertButton
            action={action}
            onFocusChange={onActionFocus}
            onPressed={onActionPressed}
          />
        </View>
      ) : null}
    </View>
  )
}

// Whether `warnUnreadWords` has warned, so it warns once per module.
let warnedUnreadWords = false

function isEmpty(node: ReactNode) {
  return node === undefined || node === null || typeof node === 'boolean'
}

// The web page's focused element and its body, or nothing off the web.
function pageFocus(): undefined | { active: unknown; body: unknown } {
  const page: unknown = Reflect.get(globalThis, 'document')

  if (
    typeof page !== 'object' ||
    page === null ||
    !('activeElement' in page) ||
    !('body' in page)
  ) {
    return undefined
  }
  return { active: page.activeElement, body: page.body }
}

/**
 * Warns once in a development build that a live alert's words cannot be read
 * off its lead and detail, so on iOS and Android it says nothing as it
 * arrives.
 */
function warnUnreadWords() {
  if (!warnedUnreadWords) {
    warnedUnreadWords = true
    console.warn(
      "react-native-kanso-ui: a live InlineAlert's lead or detail draws words that cannot be read off it, so on iOS and Android it says nothing as it arrives. Write them as text: strings, fragments and Text.",
    )
  }
}

// The element under a view on the web, for focus; nothing on iOS and
// Android, where a view is no element.
function webElementOf(node: unknown): undefined | WebElement {
  return Platform.OS === 'web' &&
    typeof node === 'object' &&
    node !== null &&
    'contains' in node &&
    'focus' in node &&
    'setAttribute' in node
    ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- see WebElement
      (node as WebElement)
    : undefined
}

export type { InlineAlertAction, InlineAlertProps, InlineAlertTone }

export { InlineAlert }
