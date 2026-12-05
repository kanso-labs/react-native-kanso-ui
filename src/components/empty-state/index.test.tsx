import type { StyleProp, TextStyle, ViewStyle } from 'react-native'
import type { TestInstance } from 'test-renderer'

import { describe, expect, it, jest } from '@jest/globals'
import { checkPath } from '@kanso-labs/kanso-ui-core/glyphs'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { StyleSheet, View } from 'react-native'

import type { EmptyStateProps } from '.'

import { EmptyState } from '.'
import { useIconStyle } from '../../glyphs/icon-style'
import { ThemeScope } from '../../theme-scope'
import { scopeFor } from '../../theme/scope'

const { theme } = scopeFor('light', {})
const { colors, radii, sizing, typography } = theme

// An icon of the app's own, which writes out the colour and size its slot
// hands it.
function Probe() {
  const { color, size } = useIconStyle()

  return <View style={probeStyle(color, size)} testID="icon" />
}

function probeStyle(color: unknown, size: number): ViewStyle {
  return { borderColor: String(color), height: size }
}

const ICON = <Probe />

const ACTION = { label: 'Label', onPress: () => {} }

function child(node: TestInstance['children'][number] | undefined) {
  if (node === undefined || typeof node === 'string') {
    throw new TypeError('expected a view')
  }
  return node
}

// The inline mark around the icon probe.
function mark() {
  return child(
    screen.getByTestId('icon', { includeHiddenElements: true }).parent ??
      undefined,
  )
}

// The four status marks over a column layout's title.
function marks() {
  return child(root().children[0])
}

function paths(node: TestInstance): unknown[] {
  return [
    ...(node.type === 'RNSVGPath' ? [node.props.d as unknown] : []),
    ...node.children.flatMap((item) =>
      typeof item === 'string' ? [] : paths(item),
    ),
  ]
}

function probe() {
  return styleOf(screen.getByTestId('icon', { includeHiddenElements: true }))
}

// Renders a screen layout, `first` unless told otherwise, with every part.
async function renderState(
  props: Partial<Pick<EmptyStateProps, 'action'>> & {
    readonly kind?: 'first' | 'status'
  } = {},
) {
  return render(
    <ThemeScope>
      <EmptyState
        action={ACTION}
        description="Supporting line"
        testID="state"
        title="Headline"
        {...props}
      />
    </ThemeScope>,
  )
}

function root() {
  return screen.getByTestId('state')
}

function styleOf(element: {
  props: { style?: StyleProp<TextStyle | ViewStyle> }
}): TextStyle & ViewStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

describe('EmptyState', () => {
  describe('first', () => {
    it("is Kanso's centred column, 32dp above and below, 20dp at the sides, its parts 12dp apart", async () => {
      await renderState()

      expect(styleOf(root())).toMatchObject({
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 20,
        paddingVertical: 32,
      })
      expect(styleOf(root()).justifyContent).toBeUndefined()
      expect(styleOf(root()).flexGrow).toBeUndefined()
    })

    it('draws the four status marks, outlined, at their large size, 8dp more above the title', async () => {
      await renderState()

      expect(styleOf(marks())).toMatchObject({
        flexDirection: 'row',
        gap: 12,
        marginBottom: 8,
      })
      expect(marks().children).toHaveLength(4)
      expect(marks().props['aria-hidden']).toBe(true)
    })

    it('sets the title in t-section, in ink, as a heading', async () => {
      await renderState()

      const title = screen.getByRole('heading', { name: 'Headline' })

      expect(styleOf(title)).toMatchObject({
        color: colors.ink,
        fontSize: typography.tSectionSize,
        textAlign: 'center',
      })
    })

    it('sets the line in t-body on ink-muted, on a 22dp line, at most 320dp wide', async () => {
      await renderState()

      expect(styleOf(screen.getByText('Supporting line'))).toMatchObject({
        color: colors.inkMuted,
        fontSize: typography.tBodySize,
        lineHeight: 22,
        maxWidth: 320,
        textAlign: 'center',
      })
    })

    it('draws one accent button at 48dp that runs the action', async () => {
      const onPress = jest.fn()
      await renderState({ action: { label: 'Label', onPress } })

      const button = screen.getByRole('button', { name: 'Label' })

      expect(styleOf(button).backgroundColor).toBe(colors.accent)
      expect(styleOf(button).minHeight).toBe(48)

      await fireEvent.press(button)

      expect(onPress).toHaveBeenCalledTimes(1)
    })

    it('makes its button a link where the action has an href', async () => {
      await renderState({ action: { href: '/first', label: 'Label' } })

      expect(screen.getByRole('link', { name: 'Label' })).toBeTruthy()
    })

    it('draws only the parts it is given, the marks always', async () => {
      await render(
        <ThemeScope>
          <EmptyState description="Supporting line" testID="state" />
        </ThemeScope>,
      )

      expect(screen.queryByRole('heading')).toBeNull()
      expect(screen.queryByRole('button')).toBeNull()
      expect(root().children).toHaveLength(2)
    })

    it('draws no icon on a column layout, and warns in development that it is deprecated', async () => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
      await render(
        <ThemeScope>
          <EmptyState
            description="Supporting line"
            icon={ICON}
            testID="state"
          />
        </ThemeScope>,
      )

      expect(
        screen.queryByTestId('icon', { includeHiddenElements: true }),
      ).toBeNull()
      expect(warn.mock.calls.join(' ')).toMatch(
        /EmptyState's icon is deprecated/,
      )
      warn.mockRestore()
    })
  })

  describe('inline', () => {
    it("draws a 40dp container circle with a 20dp glyph in ink and the line alone, in the list's 72dp row", async () => {
      await render(
        <EmptyState
          description="Supporting line"
          icon={ICON}
          size="inline"
          testID="state"
        />,
      )

      expect(styleOf(root())).toMatchObject({
        alignItems: 'center',
        flexDirection: 'row',
        minHeight: sizing.rowMd,
      })
      expect(styleOf(mark())).toMatchObject({
        backgroundColor: colors.container,
        borderRadius: radii.kansoPill,
        height: 40,
        width: 40,
      })
      expect(probe()).toMatchObject({ borderColor: colors.ink, height: 20 })
      expect(mark().props['aria-hidden']).toBe(true)
      expect(screen.queryByRole('heading')).toBeNull()
      expect(screen.queryByRole('button')).toBeNull()
      expect(screen.getByText('Supporting line')).toBeTruthy()
    })
  })

  describe('done', () => {
    it("draws a 24dp check in ink and the line, in the list's 56dp row", async () => {
      await render(
        <EmptyState description="Supporting line" kind="done" testID="state" />,
      )

      const [check, line] = root().children.map(child)

      expect(styleOf(root())).toMatchObject({
        flexDirection: 'row',
        minHeight: sizing.rowSm,
      })
      expect(paths(check)).toEqual([checkPath])
      expect(check.props.color).toBe(colors.ink)
      expect([check.props.width, check.props.height]).toEqual([24, 24])
      expect(line.props.children).toBe('Supporting line')
      expect(styleOf(line).color).toBe(colors.inkMuted)
    })

    it('draws no title, no button and no mark', async () => {
      await render(
        <EmptyState description="Supporting line" kind="done" testID="state" />,
      )

      expect(screen.queryByRole('heading')).toBeNull()
      expect(screen.queryByRole('button')).toBeNull()
    })
  })

  describe('status', () => {
    it('draws the same column, with its marks and title', async () => {
      await renderState({ kind: 'status' })

      expect(styleOf(root()).paddingVertical).toBe(32)
      expect(marks().children).toHaveLength(4)
      expect(screen.getByRole('heading', { name: 'Headline' })).toBeTruthy()
    })

    // A retry is a way round what went wrong, not the one thing that needs
    // the person now, so it takes the tonal button rather than the accent.
    it('draws a tonal button at 48dp', async () => {
      await renderState({ kind: 'status' })

      const button = screen.getByRole('button', { name: 'Label' })

      expect(styleOf(button).backgroundColor).not.toBe(colors.accent)
      expect(styleOf(button).backgroundColor).toBe(colors.container)
      expect(styleOf(button).minHeight).toBe(48)
    })
  })
})
