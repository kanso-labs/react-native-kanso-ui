import type { ComponentRef, ReactNode, Ref, RefObject } from 'react'
import type { HostInstance, StyleProp, ViewStyle } from 'react-native'
import type { AnimatedStyle } from 'react-native-reanimated'
import type { Key } from 'react-stately'
import type { ListProps as StatelyListProps } from 'react-stately/useListState'
import type {
  ChangeValueType,
  SelectionMode,
  SelectState,
  ValueType,
} from 'react-stately/useSelectState'

import { useId, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { useSelectState } from 'react-stately/useSelectState'

import type { FieldTriggerProps, FieldVariant } from '../../field'
import type { ValidationResult } from '../../form'
import type { ResolvedTheme } from '../../theme/scope'

import { CollectionView, focusKeyOf } from '../../collection'
import {
  describedBy,
  FieldBox,
  FieldChevron,
  FieldMessage,
  FieldValue,
  warnFieldDeprecations,
} from '../../field'
import { useFieldValidation } from '../../form'
import { Ground } from '../../ground'
import { listFor } from '../../i18n'
import { useLocaleOf, useMessages } from '../../i18n/provider'
import { Overlay, useAnchoredPlacement } from '../../overlay'
import {
  DismissLayer,
  hiddenWhileLeaving,
  LEAVING,
  PANEL_ORIGINS,
  useBackToClose,
  useFocusOnPlaced,
  usePanelMotion,
  useReturnFocus,
} from '../../overlay/panel'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'

// kanso-ui's Select, Kanso's select: a field that opens a list rather than
// taking a keystroke. Everything above the list is Kanso's field, the chrome
// in src/field: the label above, the 48dp box with its 1dp `outline` border,
// the supporting line and the error every field here draws, with Kanso's
// 20dp chevron at the end in `ink`. The list is ListBox's, through
// src/collection, on Kanso's menu surface, `kanso-surface` with the
// `radius-md` corner and `shadow-kanso-2`, placed by src/overlay. What is
// here is React Stately's select state around the two, and the things that
// are this component's own, which are web's.
//
// **The list is React Stately's, not the platform's**, as web's is React
// Aria's, and that is a departure from Kanso's page, which draws a native
// `<select>` so the platform's picker opens. It is what lets an option hold
// more than a line of text, lets the list take the field's width and the
// theme's tokens, and keeps a Select inside a `Form` validating as every
// other field does.
//
// **The whole box opens the list.** The box is the control, a button a
// screen reader reads as the label and then the value, so its padding and
// its icons all open the list, as web's does. Web's names its button the
// value first, its label being outside it; here the name reads the label and
// then the value, the order the field draws them in, which is what WCAG's
// label in name asks for. The box keeps its focus ring while the list is
// open, since the field still has focus.
//
// **The chevron turns.** It points down while the list is closed and up
// while it is open, turned on the step the list arrives on, Material
// Design's turn, which Kanso keeps, as src/field's chevron turns for every
// field that opens a list.
//
// **The list is the field's width**, under the field, and above it where the
// window has no room below. It grows from the edge facing the field, as
// every anchored panel here does. A press outside it closes it, as do
// Android's back gesture and VoiceOver's escape gesture.
//
// **The options are menu rows,** as Menu's items are, so they are 48dp at
// the menu's 12dp inset, and a section's header sits at the same inset.
//
// **A screen reader is sent to the chosen option as the list opens**, or to
// the first option that takes a press where nothing is chosen, and back to
// the field as it closes. A list taller than its room opens scrolled to the
// chosen option.
//
// The value shown is each chosen option's `textValue`, its headline where
// that is a string, and the chosen options' values joined into a list in the
// locale's words where several are chosen. Where nothing is, the box shows
// `placeholder`, or "Select an item" in the locale's words, React Aria's.
//
// Two things web's has that this does not, each because React Native has no
// counterpart. A keyboard on web moves through the options and picks one by
// typing its first letters; on a phone the list is touched or read by a
// screen reader, which moves through it itself. And web's box tells a screen
// reader it opens a listbox; React Native has neither the popup property nor
// the listbox role, so the box is a button that says whether its list is
// expanded, and the options are buttons that say whether they are chosen.

type SelectListProps = {
  readonly anchor: RefObject<HostInstance | null>
  readonly isOpen: boolean
  readonly label: string
  readonly setPresent: (present: boolean) => void
  readonly state: SelectState<object, SelectionMode>
}

type SelectProps<M extends SelectionMode = 'single'> = {
  /**
   * Lets the list open with no options in it, showing its empty state.
   * Left off, a press on a select with no options does nothing.
   * @default false
   */
  readonly allowsEmptyCollection?: boolean
  /** Whether the list is open at first, when the select keeps its own. */
  readonly defaultOpen?: boolean
  /**
   * What is chosen at first, when the select keeps its own value: an
   * option's `id`, or a list of them with `selectionMode="multiple"`.
   */
  readonly defaultValue?: ValueType<M>
  /**
   * A hint shown under the field. Replaced by `error` when there is one, so
   * the two never stack.
   */
  readonly description?: string
  /** The `id`s of the options drawn disabled, which take no presses. */
  readonly disabledKeys?: Iterable<Key>
  /**
   * The problem with the current value, in words. Its presence is what puts
   * the field in its error state: the message, the error colours, and the
   * error a screen reader reads with the field all follow from it. The line
   * under the field arrives with the message, so the field grows when this
   * does, unless it is inside a `Form`, which keeps the line drawn. It wins
   * over what `validate` and the form say, and holds a `native` form back.
   */
  readonly error?: string
  /**
   * Whether the label floated in Material Design's text field. Kanso's label
   * sits above the box in every state, so this changes nothing and warns in
   * development.
   * @deprecated Kanso's label sits above the field in every state; leave the
   * prop out.
   */
  readonly floatingLabel?: boolean
  /**
   * Draws the field disabled: it takes no presses and its list never opens.
   * @default false
   */
  readonly isDisabled?: boolean
  /** Whether the list is open, when the call site holds it. */
  readonly isOpen?: boolean
  /**
   * Ends the label in an asterisk, as Kanso's field marks one that must be
   * filled. Inside a `native` form, a field left empty holds
   * the form back.
   * @default false
   */
  readonly isRequired?: boolean
  /**
   * What the field is for, and the name a screen reader reads for it before
   * its value. Required, since a select with no label is a box nobody can
   * name.
   */
  readonly label: string
  /**
   * An icon at the start of the box, before the value: Kanso's 20dp
   * icon, in `ink-muted`. The slot hands it that colour and size through
   * `useIconStyle()`.
   */
  readonly leadingIcon?: ReactNode
  /**
   * The name the value is submitted under by the `Form` around the field,
   * and the key its `validationErrors` reach the field by. A select with
   * nothing chosen submits an empty string, and one choosing several
   * submits the list of their `id`s.
   */
  readonly name?: string
  /**
   * Called with what is chosen whenever it changes: an option's `id`, or
   * the list of them with `selectionMode="multiple"`.
   */
  readonly onChange?: (value: ChangeValueType<M>) => void
  /** Called with whether the list is open whenever that changes. */
  readonly onOpenChange?: (isOpen: boolean) => void
  /**
   * The options, a `ListBox.Item` for each and `ListBox.Section` to group
   * them. The list is a ListBox's, and draws every slot one does. Give
   * every option an `id`, which is what the value holds.
   */
  readonly options?: ReactNode
  /**
   * What the box shows while nothing is chosen. Left out, it is "Select an
   * item" in the `I18nProvider`'s language, or the device's outside one.
   */
  readonly placeholder?: string
  readonly ref?: Ref<ComponentRef<typeof View>>
  /**
   * Whether one option is chosen, or several. A select choosing several
   * stays open as they are pressed.
   * @default 'single'
   */
  readonly selectionMode?: M
  /**
   * Whether a press on an option closes the list.
   * @default true with one option chosen, false with several
   */
  readonly shouldCloseOnSelect?: boolean
  /** Positions and sizes the field as a whole. */
  readonly style?: StyleProp<ViewStyle>
  /** The test id of the box, which is the control. */
  readonly testID?: string
  /**
   * Checks the value, and returns its problem in words, or several, where
   * there is one, and `true`, `null` or `undefined` where there is none.
   * Under the default `aria` validation the error shows as the value
   * changes; inside a `native` form it shows once a submission is tried, or
   * once something is chosen, and holds the form back.
   */
  readonly validate?: (value: ValueType<M>) => ValidationResult
  /** What is chosen, when the call site holds it. */
  readonly value?: ValueType<M>
  /**
   * Which of Material Design's two text fields to draw. Kanso has one, a
   * bordered box, which both values draw, so this changes nothing and warns
   * in development.
   * @deprecated Kanso has one field, a bordered box; leave the prop out.
   */
  // oxlint-disable-next-line typescript/no-deprecated -- the deprecated prop names the deprecated type
  readonly variant?: FieldVariant
}

// The list never grows past its room, and the rows scroll inside it.
const SHRINKS: ViewStyle = { flexGrow: 0 }

const stylesOf = themedStyles(({ colors, radii, shadows }: ResolvedTheme) =>
  StyleSheet.create({
    // Kanso's menu surface: `kanso-surface`, the `radius-md` corner and
    // `shadow-kanso-2`, clipping its rows to the corner.
    list: {
      backgroundColor: colors.kansoSurface,
      borderRadius: radii.kansoMd,
      boxShadow: shadows.kanso2,
      overflow: 'hidden',
    },
  }),
)

// The chevron, turned or not. A call rather than JSX written at the prop,
// which is what react-perf's jsx-no-jsx-as-prop is after; the React Compiler
// memoises the result on `isOpen`.
function chevronFor(isOpen: boolean) {
  return <FieldChevron isOpen={isOpen} />
}

// The keys a select's value holds, one or several, as a list.
function keysOf(value: Key | null | readonly Key[]): readonly Key[] {
  if (value === null) {
    return []
  }

  return typeof value === 'object' ? value : [value]
}

/**
 * A labelled field that opens a list to choose from. Pass `value` with
 * `onChange` to hold what is chosen, or `defaultValue` to let the select
 * keep its own. The value is an option's `id`, so give every option one;
 * with `selectionMode="multiple"` it is a list of them.
 *
 * ```tsx
 * <Select
 *   label="Label"
 *   options={[
 *     <ListBox.Item id="first" key="first">First item</ListBox.Item>,
 *     <ListBox.Item id="second" key="second">Second item</ListBox.Item>,
 *   ]}
 * />
 * ```
 *
 * The box, the label, the supporting line and the error are the field chrome
 * every field here draws; the list is a ListBox's, on the surface every
 * anchored panel here draws. `style` and `ref` are the field as a whole, and
 * `testID` the box.
 */
function Select<M extends SelectionMode = 'single'>({
  allowsEmptyCollection,
  defaultOpen,
  defaultValue,
  description,
  disabledKeys,
  error,
  // oxlint-disable-next-line typescript/no-deprecated -- read to warn
  floatingLabel,
  isDisabled = false,
  isOpen,
  isRequired = false,
  label,
  leadingIcon,
  name,
  onChange,
  onOpenChange,
  options,
  placeholder,
  ref,
  selectionMode,
  shouldCloseOnSelect,
  style,
  testID,
  validate,
  value,
  // oxlint-disable-next-line typescript/no-deprecated -- read to warn
  variant,
}: SelectProps<M>) {
  const id = useId()
  const box = useRef<HostInstance>(null)
  const [focused, setFocused] = useState(false)
  const messages = useMessages()
  const locale = useLocaleOf(undefined)
  const state = useSelectState<object, M>({
    allowsEmptyCollection,
    // Each option builds its own entry in the collection, as a ListBox's
    // does. The collection skips what is not an element, as a ReactNode may
    // be, and asks any element for its entry.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- see above
    children: options as StatelyListProps<object>['children'],
    defaultOpen,
    defaultValue,
    disabledKeys,
    isDisabled,
    isOpen,
    onChange: (changed) => {
      // A choice is made once, rather than typed, so it is committed as it
      // lands, as a checkbox group commits a tick.
      validation.onEdit()
      validation.onBlur()
      onChange?.(changed)
    },
    onOpenChange,
    selectionMode,
    shouldCloseOnSelect,
    value,
  })
  const chosen = keysOf(state.value)
  const several = state.selectionManager.selectionMode === 'multiple'
  const validation = useFieldValidation({
    control: box,
    error,
    isDisabled,
    isEmpty: chosen.length === 0,
    isReadOnly: false,
    isRequired,
    name,
    submitted: several ? chosen.map(String) : String(chosen[0] ?? ''),
    validate,
    value: state.value,
  })
  const shownError = validation.error
  const isPlaceholder = state.selectedItems.length === 0
  warnFieldDeprecations('Select', floatingLabel, variant)

  const shown = isPlaceholder
    ? (placeholder ?? messages.selectPlaceholder)
    : listFor(
        state.selectedItems.map((item) => item.textValue),
        locale,
      )

  return (
    <View ref={ref} style={style}>
      <FieldBox
        isDisabled={isDisabled}
        // The list takes the reader away from the box while it is open, so
        // the box is told it is focused then, and keeps its ring.
        isFocused={state.isOpen || focused}
        isInvalid={shownError !== undefined}
        isRequired={isRequired}
        label={label}
        leading={leadingIcon}
        ref={box}
        trailing={chevronFor(state.isOpen)}
        trigger={triggerFor(state, {
          described: describedBy(id, { description, error: shownError }),
          name: `${label} ${shown}`,
          setFocused,
          testID,
        })}
      >
        <FieldValue isPlaceholder={isPlaceholder}>{shown}</FieldValue>
      </FieldBox>
      <FieldMessage
        description={description}
        error={shownError}
        id={id}
        isDisabled={isDisabled}
      />
      <SelectPopup anchor={box} label={label} state={state} />
    </View>
  )
}

/**
 * The list, drawn in the overlay host above the screen and placed under the
 * box: as wide as the box, flipped above it at the edge of the window, and
 * scrolled to the option a screen reader is sent to once it has been placed.
 */
function SelectList({
  anchor,
  isOpen,
  label,
  setPresent,
  state,
}: SelectListProps) {
  const theme = useTheme()
  const styles = stylesOf(theme)
  const placement = useAnchoredPlacement({ align: 'start', anchor })
  const motion = usePanelMotion(isOpen, placement.placed, setPresent)
  const [panel, setPanel] = useState<HostInstance | null>(null)
  const [option, setOption] = useState<HostInstance | null>(null)
  // oxlint-disable-next-line typescript/unbound-method -- React Stately's `close` is a callback, and reads no `this`
  const close = state.close

  useBackToClose(close, isOpen)
  // Only while open: a choice moves the focus key to the option just chosen
  // as the list leaves, and the reader belongs back at the box by then.
  useFocusOnPlaced(isOpen && placement.placed, option ?? panel)

  return (
    <>
      {isOpen ? <DismissLayer onPress={close} /> : null}
      <Animated.View
        onAccessibilityEscape={close}
        {...hiddenWhileLeaving(isOpen)}
        onLayout={placement.onLayout}
        ref={setPanel}
        style={composeStyles<AnimatedStyle<ViewStyle>>(
          styles.list,
          { width: placement.anchorWidth },
          placement.style,
          { transformOrigin: PANEL_ORIGINS[placement.side] },
          motion,
          isOpen ? undefined : LEAVING,
        )}
      >
        <Ground fill={theme.colors.kansoSurface}>
          <CollectionView
            aria-label={label}
            focusKey={focusKeyOf(state)}
            kind="listbox"
            onFocusTarget={setOption}
            revealFocus={placement.placed}
            state={state}
            style={SHRINKS}
            variant="menu"
          />
        </Ground>
      </Animated.View>
    </>
  )
}

/**
 * The list while it is open and while its exit runs: mounted the moment the
 * select opens, and kept until the list has faded out. A screen reader goes
 * back to the box once it has gone.
 */
function SelectPopup({
  anchor,
  label,
  state,
}: Omit<SelectListProps, 'isOpen' | 'setPresent'>) {
  const [present, setPresent] = useState(state.isOpen)

  if (state.isOpen && !present) {
    setPresent(true)
  }

  useReturnFocus(present, false, anchor)

  if (!present) {
    return null
  }

  return (
    <Overlay>
      <SelectList
        anchor={anchor}
        isOpen={state.isOpen}
        label={label}
        setPresent={setPresent}
        state={state}
      />
    </Overlay>
  )
}

/**
 * The box as the select's control: named by its label and what it shows,
 * described by the line under it, saying whether its list is open, and
 * opening or closing the list when pressed. It tracks its own focus, for a
 * keyboard reaching it, which the box draws as it draws a focused field.
 */
function triggerFor(
  state: SelectState<object, SelectionMode>,
  {
    described,
    name,
    setFocused,
    testID,
  }: {
    readonly described: FieldTriggerProps['described']
    readonly name: string
    readonly setFocused: (focused: boolean) => void
    readonly testID: string | undefined
  },
): FieldTriggerProps {
  return {
    'aria-expanded': state.isOpen,
    'aria-label': name,
    described,
    onBlur: () => {
      setFocused(false)
    },
    onFocus: () => {
      setFocused(true)
    },
    onPress: () => {
      state.toggle()
    },
    testID,
  }
}

export { Select }
export type { SelectProps }
