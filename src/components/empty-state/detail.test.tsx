import type { ReactNode } from 'react'
import type { StyleProp, TextStyle, ViewStyle } from 'react-native'

import { describe, expect, it, jest } from '@jest/globals'
import { render, screen, userEvent } from '@testing-library/react-native'
import { StyleSheet, View } from 'react-native'

import type { KuiTheme, ProductTheme, Scheme } from '../../tokens/defaults'

import { EmptyState } from '.'
import { RouterProvider } from '../../router'
import { ThemeScope } from '../../theme-scope'
import { scopeFor, useTheme } from '../../theme/scope'
import { demoProductThemes, demoThemes } from '../../theming/themes'
import { Link } from '../link'

// A list done's second line: what it draws and where, what a call site can
// put in it, what refuses it, and its colours in every scheme the library is
// shown in. The layout, which Jest cannot measure, is pinned in
// ./detail.browser.test.tsx.

const { theme } = scopeFor('light', {})
const { colors, sizing, typography } = theme

const PRODUCT = demoProductThemes.violet.productTheme

// The library's own light and dark, the sample product colour over each, and
// every demo scheme the Theming pages draw the library in.
const SCHEMES: readonly (readonly [
  string,
  Scheme,
  ProductTheme | undefined,
  KuiTheme,
])[] = [
  ['light', 'light', undefined, {}],
  ['dark', 'dark', undefined, {}],
  ['the sample product colour in light', 'light', PRODUCT, {}],
  ['the sample product colour in dark', 'dark', PRODUCT, {}],
  ...Object.entries(demoThemes).map(
    ([name, { theme: map }]) =>
      [`the ${name} demo scheme`, 'light', undefined, map] as const,
  ),
]

// The two grounds a list is drawn on: the page, and a surface such as a
// card.
const GROUNDS = ['paper', 'kansoSurface'] as const

// Spread rather than written out, so only `detail?: never` refuses it.
const INLINE_WITH_DETAIL = {
  description: 'Supporting line',
  detail: 'Detail',
  size: 'inline' as const,
}

const LINKED_DETAIL = (
  <>
    Next: <Link href="/next">Label</Link>
  </>
)

function contrastOf(one: unknown, two: unknown) {
  const a = luminanceOf(String(one))
  const b = luminanceOf(String(two))

  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

function fillOf(backgroundColor: string): ViewStyle {
  return { backgroundColor }
}

// A view filled with one of the scope's grounds, which a case reads the
// colour behind the lines from.
function Ground({
  children,
  ground,
}: {
  readonly children: ReactNode
  readonly ground: (typeof GROUNDS)[number]
}) {
  const { colors: scoped } = useTheme()

  return (
    <View style={fillOf(scoped[ground])} testID="ground">
      {children}
    </View>
  )
}

function luminanceOf(colour: string) {
  if (!/^#[\da-f]{6}$/iu.test(colour)) {
    throw new Error(`expected an opaque #rrggbb colour, got ${colour}`)
  }

  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((start) => {
    const channel = Number.parseInt(colour.slice(start, start + 2), 16) / 255

    return channel <= 0.039_28
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4
  })

  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function root() {
  return screen.getByTestId('state')
}

function styleOf(element: {
  props: { style?: StyleProp<TextStyle | ViewStyle> }
}): TextStyle & ViewStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

// Every text the row draws, each a host Text of its own, nested ones apart.
function texts() {
  return root().queryAll(
    (each) => each.type === 'Text' && each.parent?.type !== 'Text',
  )
}

describe("EmptyState's done kind with a detail line", () => {
  it('draws `detail` under the line, in t-body-small on ink-muted, in the 72dp row', async () => {
    await render(
      <EmptyState
        description="Supporting line"
        detail="Detail line"
        kind="done"
        testID="state"
      />,
    )
    const line = screen.getByText('Supporting line')
    const detail = screen.getByText('Detail line')
    const lines = line.parent

    expect(styleOf(root()).minHeight).toBe(sizing.rowMd)
    expect(lines).toBe(detail.parent)
    expect(lines?.children).toEqual([line, detail])
    expect(styleOf(lines ?? line).flexDirection ?? 'column').toBe('column')
    expect(styleOf(detail)).toMatchObject({
      color: colors.inkMuted,
      fontSize: typography.tBodySmallSize,
      lineHeight: typography.tBodySmallLineHeight,
    })
    expect(styleOf(line)).toMatchObject({
      color: colors.inkMuted,
      fontSize: typography.tBodySize,
    })
  })

  // A call site writes `detail={next && …}`, so each of the values React
  // draws nothing for keeps the one-line row.
  it.each(['', null, false, undefined])(
    'keeps the one-line 56dp row when `detail` is %p',
    async (detail) => {
      await render(
        <EmptyState
          description="Supporting line"
          detail={detail}
          kind="done"
          testID="state"
        />,
      )

      expect(styleOf(root()).minHeight).toBe(sizing.rowSm)
      expect(texts()).toHaveLength(1)
    },
  )

  it('sets no line limit on either line, so a large text size wraps them', async () => {
    await render(
      <EmptyState
        description="Supporting line"
        detail="Detail line"
        kind="done"
        testID="state"
      />,
    )

    for (const text of texts()) {
      expect(text.props.numberOfLines).toBeUndefined()
    }
    expect(texts()).toHaveLength(2)
  })

  it('holds a working Link, read as a link by its name', async () => {
    const navigate = jest.fn()
    await render(
      <RouterProvider navigate={navigate}>
        <EmptyState
          description="Supporting line"
          detail={LINKED_DETAIL}
          kind="done"
          testID="state"
        />
      </RouterProvider>,
    )

    const link = screen.getByRole('link', { name: 'Label' })
    await userEvent.setup().press(link)

    expect(navigate).toHaveBeenCalledWith('/next')
    expect(
      texts()
        .at(1)
        ?.queryAll((each) => each === link),
    ).toHaveLength(1)
  })

  it('compiles on `done` alone', async () => {
    await render(
      <View>
        {/* @ts-expect-error -- only `done` draws a second line */}
        <EmptyState description="Supporting line" detail="Detail line" />
        {/* @ts-expect-error -- only `done` draws a second line */}
        <EmptyState detail="Detail line" kind="status" title="Headline" />
        <EmptyState
          description="Supporting line"
          detail="Detail"
          // @ts-expect-error -- only `done` draws a second line, which the
          // checker reports against the member `size` picks
          size="inline"
        />
        {/* @ts-expect-error -- a spread escapes the excess-property check */}
        <EmptyState {...INLINE_WITH_DETAIL} />
        <EmptyState
          description="Supporting line"
          detail="Detail line"
          kind="done"
        />
      </View>,
    )

    expect(screen.getAllByText('Detail line')).toHaveLength(1)
  })
})

describe("a done EmptyState's detail line in every scheme", () => {
  describe.each(SCHEMES)('in %s', (_name, scheme, product, map) => {
    it.each(GROUNDS)(
      'holds the detail at 4.5:1 and its Link at 4.5:1 on %s',
      async (ground) => {
        await render(
          <ThemeScope productTheme={product} scheme={scheme} theme={map}>
            <Ground ground={ground}>
              <EmptyState
                description="Supporting line"
                detail={LINKED_DETAIL}
                kind="done"
                testID="state"
              />
            </Ground>
          </ThemeScope>,
        )
        const behind = styleOf(screen.getByTestId('ground')).backgroundColor
        const detail = screen.getByText(/^Next: /u)
        const link = screen.getByRole('link', { name: 'Label' })

        expect(
          contrastOf(styleOf(detail).color, behind),
        ).toBeGreaterThanOrEqual(4.5)
        expect(contrastOf(styleOf(link).color, behind)).toBeGreaterThanOrEqual(
          4.5,
        )
      },
    )
  })
})
