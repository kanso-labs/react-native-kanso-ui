import type { Meta, StoryObj } from '@storybook/react'
import type { ViewStyle } from 'react-native'

import { ScrollView, StyleSheet, View } from 'react-native'

import type { AppBarProps } from '.'

import { AppBar } from '.'
import { ArrowBackGlyph, ChevronEndGlyph, SearchGlyph } from '../../glyphs'
import { useAppBarScroll } from '../../hooks/useAppBarScroll'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { IconButton } from '../icon-button'
import { Link } from '../link'
import { Stack } from '../stack'
import { Text } from '../text'

// How far the screen scrolls before the bar collapses. The figure is the
// call site's to choose.
const COLLAPSE_AFTER = 24

// The slots, hoisted so neither is a new element on every render, which is
// what react-perf's JSX rule is after. Each glyph is the library's own, at
// the 24dp the bar's layout centres in each button's target.
const LEADING = (
  <IconButton aria-label="Back">
    <ArrowBackGlyph />
  </IconButton>
)
const TRAILING = (
  <IconButton aria-label="Search">
    <SearchGlyph />
  </IconButton>
)

// A kicker naming the parent a detail screen opened from, as a link back to
// it.
const PARENT = <Link href="/parent">Parent</Link>

// A kicker of controls, stepping between days either side of the day itself.
const DAY_STEPS = (
  <>
    <IconButton aria-label="Day before" size="xs">
      <ArrowBackGlyph />
    </IconButton>
    <Text tone="muted" variant="tLabel">
      Thu, Nov 19
    </Text>
    <IconButton aria-label="Day after" size="xs">
      <ChevronEndGlyph />
    </IconButton>
  </>
)

// One German word, as wide as a headline gets without a space to break at.
const LONG_WORD = 'Unterstützungszeilenüberschrift'

// The scrolling screen's paragraphs, enough that the bar has somewhere to
// collapse into.
const PARAGRAPHS = Array.from({ length: 12 }, (_unused, index) => index)

const styles = StyleSheet.create({
  // Narrow enough to make the headline wrap, which a page head grows to
  // hold.
  narrow: {
    width: 320,
  },
  // The scrolling screen's height, which the bar and the scroll view share.
  screen: {
    height: 420,
  },
  scroller: {
    flex: 1,
  },
})

const stylesOf = themedStyles(({ colors, radii, spacing }) =>
  StyleSheet.create({
    body: {
      gap: spacing.kansoMd,
      padding: spacing.kansoLg,
    },
    // A frame around each sample, so a bar's own paper shows against the
    // page rather than blending into it.
    frame: {
      borderColor: colors.divider,
      borderRadius: radii.kansoMd,
      borderWidth: 1,
      overflow: 'hidden',
    },
  }),
)

type SampleProps = AppBarProps & {
  readonly label: string
}

function Sample({ label, ...props }: SampleProps) {
  const own = stylesOf(useTheme())

  return (
    <Stack gap="xs">
      <View style={own.frame}>
        <AppBar {...props} />
      </View>
      <Text tone="muted" variant="labelSmall">
        {label}
      </Text>
    </Stack>
  )
}

// Both props come off one hook, because both answer the same scroll. The
// bar is pinned: drawn above the scroll view, which its content scrolls
// beneath.
function ScrollingScreen() {
  const own = stylesOf(useTheme())
  const { collapsed, onLayout, onScroll, scrolled } = useAppBarScroll({
    collapseAfter: COLLAPSE_AFTER,
  })

  return (
    <View style={composeStyles<ViewStyle>(own.frame, styles.screen)}>
      <AppBar
        collapsed={collapsed}
        headline="Headline"
        leading={LEADING}
        onLayout={onLayout}
        pinned
        scrolled={scrolled}
        size="lg"
        subtitle="Supporting line"
        trailing={TRAILING}
      />
      {/* Focusable, so a keyboard can scroll it: its content holds nothing a
          keyboard can reach otherwise. */}
      <ScrollView
        contentContainerStyle={own.body}
        focusable
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={styles.scroller}
      >
        {PARAGRAPHS.map((index) => (
          <Text key={index} tone="muted">
            Supporting line. Scroll this screen to watch the bar give its height
            back to the content.
          </Text>
        ))}
      </ScrollView>
    </View>
  )
}

const meta = {
  args: {
    headline: 'Headline',
    leading: LEADING,
    trailing: TRAILING,
  },
  component: AppBar,
  title: 'Navigation/AppBar',
} satisfies Meta<typeof AppBar>

type Story = StoryObj<typeof meta>

const Default: Story = {}

// Kanso's page head under the top bar, which a capture of the default never
// reaches: the date line, the headline in `t-display` and a subtitle.
const Large: Story = {
  args: {
    kicker: 'Supporting line',
    size: 'lg',
    subtitle: 'Supporting line',
  },
}

// The three sizes, each with a subtitle. `sm` is the 56dp top bar and stacks
// the two lines between its slots; `md` and `lg` add Kanso's page head under
// the slots, in `t-headline` and `t-display`, and grow to 150dp and 162dp to
// hold them.
const Sizes: Story = {
  render: () => (
    <Stack gap="lg">
      <Sample
        headline="Headline"
        label="sm"
        leading={LEADING}
        subtitle="Supporting line"
        trailing={TRAILING}
      />
      <Sample
        headline="Headline"
        label="md"
        leading={LEADING}
        size="md"
        subtitle="Supporting line"
        trailing={TRAILING}
      />
      <Sample
        headline="Headline"
        label="lg"
        leading={LEADING}
        size="lg"
        subtitle="Supporting line"
        trailing={TRAILING}
      />
      <Sample
        headline="Headline"
        label="sm, over scrolled content"
        leading={LEADING}
        scrolled
        trailing={TRAILING}
      />
    </Stack>
  ),
}

// The one story that has to be driven rather than described: both props are
// controlled, so what a reader needs to see is the wiring. The device
// Storybook draws a story in a scroll view of its own, which a screen
// scrolling by itself must not sit inside, so this one opts out of it.
const Collapsing: Story = {
  parameters: { scrolls: true },
  render: () => <ScrollingScreen />,
}

// Its own story because the heights are minimums rather than fixed: in a
// window too narrow for the headline the bar grows to a second line rather
// than cutting it off, and a word wider than the room breaks inside itself
// rather than running under the trailing slot.
const LongHeadline: Story = {
  render: () => (
    <Stack gap="lg" style={styles.narrow}>
      <Sample
        headline="A headline long enough to need more than one line"
        label="lg, in a narrow window"
        leading={LEADING}
        size="lg"
      />
      <Sample
        headline={LONG_WORD}
        label="sm, one word wider than the room"
        leading={LEADING}
        trailing={TRAILING}
      />
    </Stack>
  ),
}

// `align="center"` is deprecated, since Kanso's bars start their text at the
// start, and keeps working, saying so once in development. Its own story so a
// call site still on it can see what it draws.
const Centered: Story = {
  render: () => (
    <Stack gap="lg">
      <Sample
        // oxlint-disable-next-line typescript/no-deprecated -- the deprecated prop, still drawn
        align="center"
        headline="Headline"
        label="sm, centered"
        leading={LEADING}
        trailing={TRAILING}
      />
      <Sample
        // oxlint-disable-next-line typescript/no-deprecated -- the deprecated prop, still drawn
        align="center"
        headline="Headline"
        label="md, centered, with a subtitle"
        leading={LEADING}
        size="md"
        subtitle="Supporting line"
        trailing={TRAILING}
      />
    </Stack>
  ),
}

// Kanso's date line over the headline in a page head, as text and as a link
// back to the parent screen, each bar growing by its line, and a collapsed
// bar, which drops it and keeps the headline alone.
const Kicker: Story = {
  render: () => (
    <Stack gap="lg">
      <Sample
        headline="Headline"
        kicker="Kicker"
        label="md, with a kicker"
        leading={LEADING}
        size="md"
        trailing={TRAILING}
      />
      <Sample
        headline="Headline"
        kicker="Kicker"
        label="lg, with a kicker and a subtitle"
        leading={LEADING}
        size="lg"
        subtitle="Supporting line"
        trailing={TRAILING}
      />
      <Sample
        headline="Headline"
        kicker={PARENT}
        label="md, a kicker holding a link"
        leading={LEADING}
        size="md"
        trailing={TRAILING}
      />
      <Sample
        headline="Headline"
        kicker={DAY_STEPS}
        kickerLayout="row"
        label="md, a kicker of controls in a row"
        leading={LEADING}
        size="md"
        trailing={TRAILING}
      />
      <Sample
        collapsed
        headline="Headline"
        kicker="Kicker"
        label="md, collapsed"
        leading={LEADING}
        size="md"
        trailing={TRAILING}
      />
    </Stack>
  ),
}

export { Centered, Collapsing, Default, Kicker, Large, LongHeadline, Sizes }

export default meta
