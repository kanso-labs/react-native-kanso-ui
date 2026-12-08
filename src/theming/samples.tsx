import type { Decorator } from '@storybook/react'
import type { ViewProps } from 'react-native'

import { Platform, StyleSheet, View } from 'react-native'

import type { KuiTheme } from '../tokens/defaults'

import { ThemeScope } from '../theme-scope'
import { light } from '../tokens/defaults'

// The conditions a component's stories draw it under, beside the schemes the
// toolbar picks: a phone's and a tablet's width, right to left, and a large
// text size. Storybook material, as the rest of this directory is: nothing
// under src/index.ts reaches it.

// A writing direction set on a view, which every view inside lays out by, as
// an app under I18nManager's right-to-left lays out everything. React Native
// reads a `direction` style, and React Native Web the `dir` attribute, which
// its View takes as a prop React Native's types do not name.
const RIGHT_TO_LEFT = Platform.select<ViewProps & { readonly dir?: 'rtl' }>({
  default: { style: { direction: 'rtl' } },
  web: { dir: 'rtl' },
})

/**
 * Every type role's size and line height at `factor` times the library's,
 * as a device's text size setting scales them.
 */
function textAt(factor: number): KuiTheme {
  return Object.fromEntries(
    Object.entries(light).flatMap(([property, value]) => {
      const px = /^(\d+(?:\.\d+)?)px$/u.exec(value)
      return /^--kui-typography-.+-(?:line-height|size)$/u.test(property) &&
        px !== null
        ? [[property, `${String(Number(px[1]) * factor)}px`]]
        : []
    }),
  )
}

// Twice every type role's size and line height, the step the platforms'
// largest text sizes reach. A device scales text by its own setting, which
// React Native Web has no counterpart for, so the web Storybook reads a large
// text size through the theme instead. On a device the story's text is
// scaled by the device's setting on top.
const LARGE_TEXT: KuiTheme = textAt(2)

// A phone's width and a tablet's, either side of the medium window size
// class's 600dp.
const WIDTHS = { phone: 360, tablet: 768 } as const

const styles = StyleSheet.create({
  phone: { maxWidth: WIDTHS.phone, width: '100%' },
  tablet: { maxWidth: WIDTHS.tablet, width: '100%' },
})

/** Draws the story at a phone's width, or a tablet's. */
function atWidth(width: keyof typeof WIDTHS): Decorator {
  function AtWidth(Story: Parameters<Decorator>[0]) {
    return (
      <View style={styles[width]}>
        <Story />
      </View>
    )
  }
  return AtWidth
}

/** Draws the story at a large text size; see `LARGE_TEXT`. */
const largeText: Decorator = (Story) => (
  <ThemeScope theme={LARGE_TEXT}>
    <Story />
  </ThemeScope>
)

/** Draws the story right to left. */
const rightToLeft: Decorator = (Story) => (
  <View {...RIGHT_TO_LEFT}>
    <Story />
  </View>
)

export {
  atWidth,
  LARGE_TEXT,
  largeText,
  RIGHT_TO_LEFT,
  rightToLeft,
  textAt,
  WIDTHS,
}
