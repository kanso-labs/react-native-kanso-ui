import type { ComponentRef } from 'react'
import type { StyleProp, TextStyle, ViewStyle } from 'react-native'

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals'
import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
} from '@testing-library/react-native'
import { createRef } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { getAnimatedStyle } from 'react-native-reanimated'

import type { FabSize, FabTone, FabVariant } from '.'

import { Fab } from '.'
import { PlusGlyph } from '../../glyphs'
import { useIconStyle } from '../../glyphs/icon-style'
import { RouterProvider } from '../../router'
import { ThemeScope } from '../../theme-scope'
import { withOpacity } from '../../theme/color'
import { scopeFor } from '../../theme/scope'
import { Dialog } from '../dialog'
import { Popover } from '../popover'

const { theme } = scopeFor('light', {})
const { colors, radii, shadows, sizing, spacing, stateLayerOpacity } = theme
const { typography } = theme

const CALL_SITE = { marginTop: 4 }

// A press with no point on the page, on a control that measures nothing, so
// the ripple waits and the press is all a case sees.
const PRESS = {
  currentTarget: { measure: () => undefined },
  nativeEvent: {},
}

// Kanso's one FAB, 56dp at `radius-kanso-lg` with a 24dp icon, which the
// deprecated `lg` and `xl` draw too.
const SIZES: readonly FabSize[] = ['md', 'lg', 'xl']

// Each pair: its container and its content. The deprecated tones draw the
// Kanso tone nearest what they meant: `primary` the accent, and `secondary`
// and `tertiary` ink.
const PAIRS: readonly (readonly [FabVariant, FabTone, string, string])[] = [
  ['filled', 'ink', colors.ink, colors.onInk],
  ['filled', 'accent', colors.accent, colors.onAccent],
  ['tonal', 'ink', colors.container, colors.ink],
  ['tonal', 'accent', colors.accentSoft, colors.onAccentSoft],
  ['filled', 'primary', colors.accent, colors.onAccent],
  ['filled', 'secondary', colors.ink, colors.onInk],
  ['filled', 'tertiary', colors.ink, colors.onInk],
  ['tonal', 'primary', colors.accentSoft, colors.onAccentSoft],
  ['tonal', 'tertiary', colors.container, colors.ink],
]

async function advance(milliseconds: number) {
  await act(() => {
    jest.advanceTimersByTime(milliseconds)
  })
}

function childOf(
  element: ReturnType<typeof fab>,
  message: string,
): ReturnType<typeof fab> {
  const child = element.children.at(0)
  if (child === undefined || typeof child === 'string') {
    throw new TypeError(message)
  }
  return child
}

// The view the feedback clips to the corner, and the state layer inside it.
function clip() {
  return childOf(fab(), 'expected the feedback to sit in a view')
}

// Hidden from a screen reader while what it opens is open, so found with the
// hidden elements.
function fab() {
  return screen.getByTestId('fab', { includeHiddenElements: true })
}

// An icon of the app's own, which writes the colour and size its slot hands
// it, as `colour size`.
function IconProbe() {
  const { color, size } = useIconStyle()

  return <Text testID="icon">{`${String(color)} ${String(size)}`}</Text>
}

// Hoisted so it is one stable element per render, which is what react-perf's
// no-jsx-as-prop is after.
const ICON = <IconProbe />

function label() {
  return screen.getByText('Label')
}

function layer() {
  return childOf(
    childOf(clip(), 'expected the feedback to draw a surface'),
    'expected a state layer',
  )
}

function styleOf(element: {
  props: { style?: StyleProp<TextStyle | ViewStyle> }
}): TextStyle | ViewStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe('Fab', () => {
  describe('structure', () => {
    it('is a button named by its aria-label', async () => {
      await render(<Fab aria-label="Label">{ICON}</Fab>)

      expect(screen.getByRole('button', { name: 'Label' })).toBeTruthy()
    })

    it('takes its name from the label in the extended form', async () => {
      await render(
        <Fab label="Label">
          <PlusGlyph />
        </Fab>,
      )

      expect(screen.getByRole('button', { name: 'Label' })).toBeTruthy()
    })

    // Greedy line breaking on Android, so a label as wide as the FAB keeps
    // its last word (#853).
    it('breaks its label greedily on Android', async () => {
      await render(
        <Fab label="Add an entry">
          <PlusGlyph />
        </Fab>,
      )

      expect(screen.getByText('Add an entry').props.textBreakStrategy).toBe(
        'simple',
      )
    })

    it('requires an aria-label without a label', async () => {
      // @ts-expect-error An icon alone gives the FAB no name.
      await render(<Fab testID="fab">{ICON}</Fab>)

      expect(fab().props['aria-label']).toBeUndefined()
    })

    it('takes no pending state', async () => {
      await render(
        // @ts-expect-error The pages give the FAB no pending state.
        <Fab aria-label="Label" isPending testID="fab">
          {ICON}
        </Fab>,
      )

      expect(screen.queryByRole('progressbar')).toBeNull()
    })

    it('calls onPress when pressed', async () => {
      const onPress = jest.fn()
      await render(
        <Fab aria-label="Label" onPress={onPress}>
          {ICON}
        </Fab>,
      )

      await fireEvent.press(screen.getByRole('button', { name: 'Label' }))

      expect(onPress).toHaveBeenCalledTimes(1)
    })

    it('is a link, and presses through the router after onPress', async () => {
      const calls: string[] = []
      const navigate = jest.fn((href: string) => {
        calls.push(href)
      })
      const onPress = jest.fn(() => {
        calls.push('press')
      })
      await render(
        <RouterProvider navigate={navigate}>
          <Fab aria-label="Label" href="/next" onPress={onPress}>
            {ICON}
          </Fab>
        </RouterProvider>,
      )

      await fireEvent.press(screen.getByRole('link', { name: 'Label' }))

      expect(calls).toEqual(['press', '/next'])
    })

    it('closes the dialog it is in given the close slot', async () => {
      const user = userEvent.setup({
        advanceTimers: (delay) => {
          jest.advanceTimersByTime(delay)
        },
      })
      const onOpenChange = jest.fn()
      await render(
        <Dialog defaultOpen onOpenChange={onOpenChange}>
          <Fab aria-label="Open">{ICON}</Fab>
          <Dialog.Content aria-label="Panel">
            <Fab aria-label="Close" slot="close">
              {ICON}
            </Fab>
          </Dialog.Content>
        </Dialog>,
      )

      await user.press(screen.getByRole('button', { name: 'Close' }))

      expect(onOpenChange).toHaveBeenLastCalledWith(false)
    })

    it('opens the popover it is the trigger of', async () => {
      await render(
        <ThemeScope>
          <Popover>
            <Fab aria-label="Open" testID="fab">
              {ICON}
            </Fab>
            <Popover.Content aria-label="Panel">
              <Text>Panel</Text>
            </Popover.Content>
          </Popover>
        </ThemeScope>,
      )
      expect(fab()).toBeCollapsed()

      await fireEvent.press(fab())

      expect(fab()).toBeExpanded()
    })

    it('puts the style, ref and testID on the pressable', async () => {
      const ref = createRef<ComponentRef<typeof View>>()
      await render(
        <Fab aria-label="Label" ref={ref} style={CALL_SITE} testID="fab">
          {ICON}
        </Fab>,
      )

      expect(styleOf(fab())).toMatchObject(CALL_SITE)
      expect(ref.current).not.toBeNull()
    })
  })

  describe('sizes', () => {
    // First in the file, since a size warns once in a session.
    it('warns in development about a deprecated size, and not about md', async () => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})

      await render(
        <Fab aria-label="Label" testID="fab">
          {ICON}
        </Fab>,
      )
      expect(warn).not.toHaveBeenCalled()

      await screen.rerender(
        <Fab aria-label="Label" size="xl" testID="fab">
          {ICON}
        </Fab>,
      )
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('Fab\'s size="xl" is deprecated'),
      )
    })

    it.each(SIZES)(
      'draws %s as Kanso’s 56dp square, at its corner, with its icon',
      async (size) => {
        jest.spyOn(console, 'warn').mockImplementation(() => {})
        await render(
          <Fab aria-label="Label" size={size} testID="fab">
            {ICON}
          </Fab>,
        )

        expect(styleOf(fab())).toMatchObject({
          borderRadius: radii.kansoLg,
          height: sizing.kansoControlXl,
          width: sizing.kansoControlXl,
        })
        expect(screen.getByTestId('icon')).toHaveTextContent(
          `${colors.onInk} ${String(sizing.kansoIconLg)}`,
        )
      },
    )

    it.each(SIZES)(
      'draws an extended %s at Kanso’s height, padding, gap and type',
      async (size) => {
        jest.spyOn(console, 'warn').mockImplementation(() => {})
        await render(
          <Fab label="Label" size={size} testID="fab">
            {ICON}
          </Fab>,
        )

        expect(styleOf(fab())).toMatchObject({
          borderRadius: radii.kansoLg,
          columnGap: spacing.kansoSm,
          minHeight: sizing.kansoControlXl,
          paddingEnd: spacing.kansoXl,
          paddingStart: spacing.kansoLg,
        })
        expect(styleOf(fab())).not.toHaveProperty('width')
        expect(styleOf(label())).toMatchObject({
          color: colors.onInk,
          fontSize: typography.tBodyStrongSize,
          letterSpacing: typography.tLabelStrongTracking,
          lineHeight: typography.tLabelStrongLineHeight,
        })
      },
    )

    it('draws a label alone when given no icon', async () => {
      await render(<Fab label="Label" testID="fab" />)

      expect(label()).toBeTruthy()
      expect(screen.queryByTestId('icon')).toBeNull()
    })

    // Only at rest: the FAB hands one animated style to both the Pressable
    // and the clip, and Reanimated's Jest mock keeps the test values of the
    // last view to attach it, the Pressable, so the clip's pressed corner
    // never reaches it here. On a device and on the web every view the style
    // is attached to follows it; the web Storybook shows the clip at 12px
    // under a held press.
    it('clips the press feedback to the same corner', async () => {
      await render(
        <Fab aria-label="Label" testID="fab">
          {ICON}
        </Fab>,
      )

      expect(styleOf(clip())).toMatchObject({
        borderRadius: radii.kansoLg,
        overflow: 'hidden',
      })
    })

    // Kanso's Fab page changes the FAB's shape as well as its tone while it
    // is pressed, so a press is seen under a finger as well as beside it.
    it('tightens its corner to radius-kanso-md while pressed, and eases back', async () => {
      await render(
        <Fab aria-label="Label" testID="fab">
          {ICON}
        </Fab>,
      )

      await fireEvent(fab(), 'pressIn', PRESS)
      await advance(1000)
      expect(getAnimatedStyle(fab()).borderRadius).toBe(radii.kansoMd)

      await fireEvent(fab(), 'pressOut', PRESS)
      await advance(1000)
      expect(getAnimatedStyle(fab()).borderRadius).toBe(radii.kansoLg)
    })
  })

  describe('colour', () => {
    it.each(PAIRS)(
      'draws %s %s on its pair',
      async (variant, tone, container, content) => {
        await render(
          <Fab aria-label="Label" testID="fab" tone={tone} variant={variant}>
            {ICON}
          </Fab>,
        )

        expect(styleOf(fab()).backgroundColor).toBe(container)
        expect(screen.getByTestId('icon')).toHaveTextContent(`${content} 24`)
      },
    )

    it('is Kanso’s ink FAB by default, filled', async () => {
      await render(
        <Fab aria-label="Label" testID="fab">
          {ICON}
        </Fab>,
      )

      expect(styleOf(fab()).backgroundColor).toBe(colors.ink)
    })

    it('draws its layer in the content colour, at Kanso’s hover opacity', async () => {
      await render(
        <Fab aria-label="Label" testID="fab" tone="accent">
          {ICON}
        </Fab>,
      )

      await fireEvent(fab(), 'hoverIn', {})

      expect(styleOf(layer())).toMatchObject({
        backgroundColor: colors.onAccent,
        opacity: stateLayerOpacity.kansoHover,
      })
    })

    it('reads its colours from the scheme around it', async () => {
      await render(
        <ThemeScope theme={RED_INK}>
          <Fab aria-label="Label" testID="fab">
            {ICON}
          </Fab>
        </ThemeScope>,
      )

      expect(styleOf(fab()).backgroundColor).toBe('#ff0000')
    })
  })

  describe('elevation and layers', () => {
    it('floats at shadow-kanso-2 in every state, lifting nothing under a pointer', async () => {
      await render(
        <Fab aria-label="Label" testID="fab">
          {ICON}
        </Fab>,
      )
      expect(styleOf(fab()).boxShadow).toBe(shadows.kanso2)

      await fireEvent(fab(), 'hoverIn', {})
      expect(styleOf(fab()).boxShadow).toBe(shadows.kanso2)

      await fireEvent(fab(), 'pressIn', PRESS)
      expect(styleOf(fab()).boxShadow).toBe(shadows.kanso2)

      await fireEvent(fab(), 'pressOut', PRESS)
      await fireEvent(fab(), 'hoverOut', {})
      expect(styleOf(fab()).boxShadow).toBe(shadows.kanso2)
    })

    it('shows Kanso’s focus ring when focus arrives from a key', async () => {
      await render(
        <Fab aria-label="Label" testID="fab">
          {ICON}
        </Fab>,
      )

      await fireEvent(fab(), 'focus', {})

      expect(styleOf(fab())).toMatchObject({
        outlineColor: colors.focusRing,
        outlineOffset: 2,
        outlineWidth: 2,
      })
      expect(styleOf(layer()).opacity).toBe(stateLayerOpacity.kansoFocus)
    })

    it('draws Kanso’s disabled look, with no shadow and no press', async () => {
      const onPress = jest.fn()
      await render(
        <Fab aria-label="Label" isDisabled onPress={onPress} testID="fab">
          {ICON}
        </Fab>,
      )

      await fireEvent(fab(), 'hoverIn', {})
      await fireEvent.press(fab())

      expect(styleOf(fab())).toMatchObject({
        backgroundColor: withOpacity(
          colors.ink,
          stateLayerOpacity.kansoDisabledContainer,
        ),
      })
      expect(styleOf(fab())).not.toHaveProperty('boxShadow')
      expect(screen.getByTestId('icon')).toHaveTextContent(
        `${withOpacity(colors.ink, stateLayerOpacity.kansoDisabledContent)} 24`,
      )
      expect(styleOf(layer()).opacity).toBe(0)
      expect(onPress).not.toHaveBeenCalled()
      expect(
        screen.getByRole('button', { disabled: true, name: 'Label' }),
      ).toBeTruthy()
    })
  })
})

const RED_INK = { '--kui-color-ink': '#ff0000' }
