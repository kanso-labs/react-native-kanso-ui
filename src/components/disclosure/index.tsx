import type { ComponentRef, ReactNode, Ref } from 'react'
import type { StyleProp, ViewStyle } from 'react-native'
import type { Key } from 'react-stately'
import type { DisclosureGroupState } from 'react-stately/useDisclosureGroupState'
import type { DisclosureState } from 'react-stately/useDisclosureState'

import { createContext, use, useId, useMemo, useState } from 'react'
import { Platform, Pressable, StyleSheet, View } from 'react-native'
import { useDisclosureState } from 'react-stately/useDisclosureState'

import type { ResolvedTheme } from '../../theme/scope'

import { DisclosureGroupStateContext } from '../../disclosure'
import { ExpandChevron } from '../../disclosure/chevron'
import { OpeningPanel } from '../../disclosure/panel'
import { useTitleName } from '../../modal'
import { usePressFeedback } from '../../press'
import { RowContent, rowContentColor, rowStyleOf, rowStyles } from '../../row'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'

// kanso-ui's Disclosure: a section that opens to show what is under it, and
// closes again. The header is the row every list here draws, src/row, shared
// with ListItem and every menu item, so its 56dp floor, 72dp with a
// supporting line, body-large headline, body-medium supporting line and
// state layers are that module's, and a header above a list cannot drift
// from the rows below it. A 24dp chevron in its trailing slot turns a quarter
// to point down once the section is open, over the short3 duration on the
// standard curve, as web's does, and mirrors under right-to-left. The panel
// holds its content 16dp in, lined up with the headline above it.
//
// **The header is a button and not a heading.** Web renders the button
// inside a heading at `headingLevel`; React Native's screen readers have no
// heading levels, so the prop is dropped, as AppBar drops it. The button
// reports whether the section is expanded.
//
// **The panel moves its height on Reanimated**, src/disclosure/panel's,
// from nothing to its content's own height and back, over the medium2
// duration on the emphasised curve, web's, and at once under reduced motion.
// Once closed, its content is laid out no longer, so nothing in it is reached
// by a press, a key or a screen reader.
//
// The state is React Stately's `useDisclosureState`, the one web's React Aria
// keeps, handed to the two parts through context. Inside a DisclosureGroup
// the group's keys say whether the section is open, under its `id`, and the
// group's `isDisabled` disables it as its own does, as React Aria's do.

const stylesOf = themedStyles(({ spacing }: ResolvedTheme) =>
  StyleSheet.create({
    inner: {
      paddingBottom: spacing.lg,
      paddingHorizontal: spacing.lg,
    },
  }),
)

type DisclosureContextValue = {
  readonly header: string
  readonly isDisabled: boolean
  /** The header's headline as text, which names the panel. */
  readonly name: string | undefined
  readonly setName: (name: string | undefined) => void
  readonly state: DisclosureState
}

type DisclosureHeaderProps = {
  /** The header's headline, what the section is about. */
  readonly children?: ReactNode
  /** Content before the headline: an avatar, an icon. */
  readonly leading?: ReactNode
  readonly ref?: Ref<ComponentRef<typeof View>>
  readonly style?: StyleProp<ViewStyle>
  /** A second line under the headline, in the muted role. */
  readonly supporting?: ReactNode
  readonly testID?: string
}

type DisclosurePanelProps = {
  /** What the section shows while it is open. */
  readonly children?: ReactNode
  readonly ref?: Ref<ComponentRef<typeof View>>
  /**
   * `region` names the panel as a landmark, for a section a reader should be
   * able to jump to, where `group` only gathers what is in it.
   * @default 'group'
   */
  readonly role?: 'group' | 'region'
  readonly style?: StyleProp<ViewStyle>
  readonly testID?: string
}

type DisclosureProps = {
  /** A `Disclosure.Header` and a `Disclosure.Panel`. */
  readonly children?: ReactNode
  /** Whether the section starts open, when it keeps its own state. */
  readonly defaultExpanded?: boolean
  /**
   * The section's key in a `DisclosureGroup`, which the group reports as
   * expanded. Outside a group it does nothing.
   */
  readonly id?: Key
  /**
   * Keeps the section from opening or closing, and draws its header
   * disabled.
   * @default false
   */
  readonly isDisabled?: boolean
  /** Whether the section is open, when the call site holds the state. */
  readonly isExpanded?: boolean
  /** Called with the new state as the section opens or closes. */
  readonly onExpandedChange?: (isExpanded: boolean) => void
  readonly ref?: Ref<ComponentRef<typeof View>>
  readonly style?: StyleProp<ViewStyle>
  readonly testID?: string
}

const DisclosureContext = createContext<DisclosureContextValue | null>(null)

// The chevron, turned or not. A call rather than JSX written at the prop,
// which is what react-perf's jsx-no-jsx-as-prop is after; the React Compiler
// memoises the result on `isExpanded`.
function chevronFor(isExpanded: boolean) {
  return <ExpandChevron isExpanded={isExpanded} />
}

/**
 * A section that opens to show what is under it. Pass `isExpanded` with
 * `onExpandedChange` to hold whether it is open, or `defaultExpanded` to let
 * it keep its own.
 *
 * ```tsx
 * <Disclosure>
 *   <Disclosure.Header>Headline</Disclosure.Header>
 *   <Disclosure.Panel>
 *     <Text>Supporting line</Text>
 *   </Disclosure.Panel>
 * </Disclosure>
 * ```
 *
 * The header is the row every list here draws, so a section above a list of
 * rows lines up with them. The panel opens to whatever height its content
 * reports, and opens and closes at once under reduced motion.
 *
 * Inside a `DisclosureGroup`, give it an `id`, the key the group reports.
 *
 * `style`, `ref` and `testID` land on the section's own view, as they do on
 * each part's.
 */
function Disclosure({
  children,
  defaultExpanded,
  id,
  isDisabled = false,
  isExpanded,
  onExpandedChange,
  ref,
  style,
  testID,
}: DisclosureProps) {
  const group = use(DisclosureGroupStateContext)
  const fallback = useId()
  const key = id ?? fallback
  const state = useDisclosureState({
    defaultExpanded,
    isExpanded: group === null ? isExpanded : group.expandedKeys.has(key),
    onExpandedChange: expandedChangeOf(group, key, onExpandedChange),
  })
  const header = useId()
  const [name, setName] = useState<string | undefined>(undefined)
  const disabled = isDisabled || (group?.isDisabled ?? false)
  const value = useMemo<DisclosureContextValue>(
    () => ({ header, isDisabled: disabled, name, setName, state }),
    [disabled, header, name, state],
  )

  return (
    <DisclosureContext value={value}>
      <View ref={ref} style={style} testID={testID}>
        {children}
      </View>
    </DisclosureContext>
  )
}

/**
 * The row that opens and closes the section: a button announced as expanded
 * or collapsed, drawing the shared row's slots with a chevron in the
 * trailing one.
 */
function DisclosureHeader({
  children,
  leading,
  ref,
  style,
  supporting,
  testID,
}: DisclosureHeaderProps) {
  const { header, isDisabled, setName, state } =
    useDisclosure('Disclosure.Header')
  const theme = useTheme()
  const feedback = usePressFeedback({
    color: rowContentColor(theme, { isDisabled }),
    disabled: isDisabled,
  })

  useTitleName(setName, children)

  return (
    <Pressable
      aria-expanded={state.isExpanded}
      id={header}
      onPress={toggleOf(state)}
      ref={ref}
      role="button"
      testID={testID}
      {...feedback.handlers}
      disabled={isDisabled}
      style={composeStyles<ViewStyle>(
        rowStyleOf(theme, { supporting }),
        feedback.ring,
        feedback.ring === undefined ? undefined : rowStyles.ring,
        style,
      )}
    >
      {feedback.layer}
      <RowContent
        isDisabled={isDisabled}
        leading={leading}
        supporting={supporting}
        trailing={chevronFor(state.isExpanded)}
      >
        {children}
      </RowContent>
    </Pressable>
  )
}

/**
 * What the section shows while it is open. Its content sits 16dp in, lined
 * up with the headline above it, and it is named by the header.
 *
 * Android only links the views `aria-labelledby` names, and fills the name of
 * a view with a role and no label from the text of what it holds, so the
 * panel was named by its whole body. The header's headline, when it is text,
 * is the panel's label on iOS and Android, as a modal surface takes its
 * title's; on web `aria-labelledby` names it.
 */
function DisclosurePanel({
  children,
  ref,
  role = 'group',
  style,
  testID,
}: DisclosurePanelProps) {
  const { header, name, state } = useDisclosure('Disclosure.Panel')
  const own = stylesOf(useTheme())

  return (
    <OpeningPanel
      contentStyle={own.inner}
      isExpanded={state.isExpanded}
      label={Platform.OS === 'web' ? undefined : name}
      labelledBy={header}
      ref={ref}
      role={role}
      style={style}
      testID={testID}
    >
      {children}
    </OpeningPanel>
  )
}

// What a section calls as it opens or closes: inside a group, the group's
// toggle of its key first, then the call site's own handler either way.
function expandedChangeOf(
  group: DisclosureGroupState | null,
  key: Key,
  onExpandedChange: ((isExpanded: boolean) => void) | undefined,
) {
  return (expanded: boolean) => {
    group?.toggleKey(key)
    onExpandedChange?.(expanded)
  }
}

// A press's toggle. Built by a call rather than declared in the component,
// which is what react-perf's jsx-no-new-function-as-prop is after; the React
// Compiler memoises the result on its input.
function toggleOf(state: DisclosureState) {
  return () => {
    state.toggle()
  }
}

function useDisclosure(part: string): DisclosureContextValue {
  const value = use(DisclosureContext)
  if (value === null) {
    throw new Error(`${part} is drawn inside Disclosure.`)
  }
  return value
}

Disclosure.Header = DisclosureHeader
Disclosure.Panel = DisclosurePanel

export { Disclosure, DisclosureHeader, DisclosurePanel }
export type { DisclosureHeaderProps, DisclosurePanelProps, DisclosureProps }
