import type { ReactNode } from 'react'
import type {
  StyleProp,
  TextLayoutEvent,
  TextStyle,
  ViewProps,
  ViewStyle,
} from 'react-native'

import { useState } from 'react'
import {
  Text as NativeText,
  Platform,
  useWindowDimensions,
  View,
} from 'react-native'

import { FieldMessageText } from '../field'
import { useTheme } from '../theme/scope'
import { composeStyles } from '../theme/styles'
import { useTypeRole } from '../typography/roles'
import { controlStylesOf, LAYER_SIZE } from './styles'

type ControlLabelProps = {
  /** The label's text. Nothing renders when there is none. */
  readonly children?: ReactNode
  /**
   * Fades the label to the disabled content colour.
   * @default false
   */
  readonly isDisabled?: boolean
  /** Where the label's first line is set, from {@link useControlLine}. */
  readonly line?: ControlLine
}

/**
 * Where a control and its label's first line sit, so the one is centred on
 * the other, from the line as it is drawn.
 */
type ControlLine = {
  /** The control's offset, once the line is taller than the layer. */
  readonly control: undefined | ViewStyle
  /** The label's padding, half of what the layer has spare over its line. */
  readonly label: TextStyle
  /** Takes the first line's height as the label lays it out. */
  readonly onTextLayout: (event: TextLayoutEvent) => void
}

type ControlMessageProps = {
  /** The hint, which the error replaces while there is one. */
  readonly description?: string | undefined
  /** The problem with the control's value, in words. */
  readonly error?: string | undefined
  /** The id the control names the message by under React Native Web. */
  readonly id: string
  /**
   * Whether the control is disabled, which fades the hint with the label.
   * @default false
   */
  readonly isDisabled?: boolean
  /**
   * Over the line's own style, for a control wider than the 40dp layer the
   * line is set past by default: a switch's 52dp track and its 12dp gap.
   */
  readonly style?: StyleProp<ViewStyle>
}

/** How the control names the line under it to a screen reader. */
type DescribedBy = Pick<ViewProps, 'accessibilityHint'> & {
  readonly 'aria-describedby'?: string
}

// What hides the line under a control on iOS and Android, where the control
// reads it out as its hint.
const HIDDEN: ViewProps = {
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
}

/**
 * The label beside a selection control, set in Kanso's `t-body`. Renders nothing
 * without children, which is what a control labelled some other way, by
 * `aria-label` or a group's label, needs.
 */
function ControlLabel({
  children,
  isDisabled = false,
  line,
}: ControlLabelProps) {
  const theme = useTheme()
  const own = controlStylesOf(theme)
  const role = useTypeRole('tBody')

  if (children === undefined) {
    return null
  }

  return (
    <NativeText
      onTextLayout={line?.onTextLayout}
      style={composeStyles<TextStyle>(
        role,
        own.label,
        line?.label,
        isDisabled ? own.labelDisabled : undefined,
      )}
    >
      {children}
    </NativeText>
  )
}

/**
 * The line under a selection control's label: the error while there is one,
 * otherwise the description, so the two never stack. Renders nothing when
 * there is neither. Hand the control `describedBy(id, message)` with the same
 * `id`, so a screen reader reads the line with the control.
 */
function ControlMessage({
  description,
  error,
  id,
  isDisabled = false,
  style,
}: ControlMessageProps) {
  const theme = useTheme()
  const own = controlStylesOf(theme)
  const message = messageOf(description, error)

  if (message === undefined) {
    return null
  }

  return (
    <View
      {...(Platform.OS === 'web' ? undefined : HIDDEN)}
      style={composeStyles<ViewStyle>(own.messages, style)}
    >
      <FieldMessageText
        id={id}
        isDisabled={isDisabled}
        isError={error !== undefined}
      >
        {message}
      </FieldMessageText>
    </View>
  )
}

function describedBy(id: string, message: string | undefined): DescribedBy {
  return Platform.OS === 'web'
    ? { 'aria-describedby': message === undefined ? undefined : id }
    : { accessibilityHint: message }
}

/**
 * What the line under a control says: the error while there is one,
 * otherwise the description, and nothing for an empty string.
 */
function messageOf(description: string | undefined, error: string | undefined) {
  const message = error ?? description
  return message === '' ? undefined : message
}

/**
 * How a control is described by the line under it, to spread onto the
 * control. On iOS and Android the message is the control's accessibility
 * hint, which VoiceOver and TalkBack read after its name and state, and
 * `ControlMessage` hides the line itself from them so it is not read twice.
 * React Native Web drops the hint, so there the control points at the line
 * with `aria-describedby`, as web's controls do.
 */
/**
 * Centres a control's label's first line on its 40dp layer, from the line as
 * the platform draws it rather than the theme's line height: the label pads
 * half of what the layer has spare over the line, and a line taller than the
 * layer, as a large OS text size makes it, moves the control down half of
 * what the line has spare over the layer instead. Android scales a large
 * text size's line height by less than the scale, so the line is measured;
 * until it is, it is the theme's line height at the OS text size.
 */
function useControlLine(): ControlLine {
  const { typography } = useTheme()
  const { fontScale } = useWindowDimensions()
  const [drawn, setDrawn] = useState<number | undefined>(undefined)
  const height = drawn ?? typography.tBodyLineHeight * fontScale

  return {
    control:
      height > LAYER_SIZE
        ? { marginTop: (height - LAYER_SIZE) / 2 }
        : undefined,
    label: { paddingVertical: Math.max(0, (LAYER_SIZE - height) / 2) },
    onTextLayout: (event) => {
      const first = event.nativeEvent.lines.at(0)

      if (first !== undefined) {
        setDrawn(first.height)
      }
    },
  }
}

export {
  ControlLabel,
  ControlMessage,
  describedBy,
  LAYER_SIZE,
  messageOf,
  useControlLine,
}
export type { ControlLabelProps, ControlLine, ControlMessageProps }
