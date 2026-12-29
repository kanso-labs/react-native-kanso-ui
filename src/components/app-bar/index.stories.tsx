import type { Meta, StoryObj } from '@storybook/react'
import type { ViewStyle } from 'react-native'

import { useCallback, useEffect, useState } from 'react'
import { Platform, RefreshControl, StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'

import type { AppBarProps } from '.'
import type { KuiTheme } from '../../tokens/defaults'

import { AppBar } from '.'
import {
  ArrowBackGlyph,
  ChevronEndGlyph,
  PlusGlyph,
  SearchGlyph,
} from '../../glyphs'
import { useAppBarCollapse } from '../../hooks/useAppBarCollapse'
import { ThemeScope } from '../../theme-scope'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { Button } from '../button'
import { IconButton } from '../icon-button'
import { Link } from '../link'
import { Stack } from '../stack'
import { Text } from '../text'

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

// Buttons that leave a figure little room in the row, and too little.
const NARROWING = <Button size="xs">Add an item</Button>
const WIDE = <Button>Add another item to this</Button>

// The same action where it may give up its label, and one whose label is wider
// than the row's room.
const ACTION = (
  <Button collapsesLabel icon={<PlusGlyph />} key="action">
    Add item
  </Button>
)
const LONG_ACTION = (
  <Button collapsesLabel icon={<PlusGlyph />} key="long">
    Add another item to this list of them
  </Button>
)

// A kicker naming the parent a detail screen opened from, as a link back to
// it.
const PARENT = <Link href="/parent">Parent</Link>

// A headline that is a link itself, which a collapsing bar draws twice.
const LINKED_HEADLINE = <Link href="/headline">Headline</Link>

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
// collapse into, and few enough that they overflow by less than its head.
const PARAGRAPHS = Array.from({ length: 24 }, (_unused, index) => index)
const SHORT = PARAGRAPHS.slice(0, 5)

// How far a large bar with no more than a headline has collapsed as the headline
// is halfway up, and as it is where the title is, in dp.
const HALFWAY = 40
const DOCKED = 72

const LARGE_TEXT: KuiTheme = {
  '--kui-typography-t-body-small-line-height': '30px',
  '--kui-typography-t-body-small-size': '21px',
  '--kui-typography-t-display-line-height': '78px',
  '--kui-typography-t-display-size': '66px',
  '--kui-typography-t-section-line-height': '39px',
  '--kui-typography-t-section-size': '31px',
}

// How long the screen takes to refresh, in ms.
const REFRESH = 1000

const styles = StyleSheet.create({
  mirrored: {
    direction: 'rtl',
    width: 360,
  },
  // Narrow enough to make the headline wrap, which a page head grows to
  // hold.
  narrow: {
    width: 320,
  },
  phone: {
    width: 360,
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
      paddingHorizontal: spacing.kansoLg,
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

// The circle a pull draws, `top` below the scroll view's top edge: at the
// expanded bar's foot.
function refresherAt(top: number, refreshing: boolean, refresh: () => void) {
  return (
    <RefreshControl
      onRefresh={refresh}
      progressViewOffset={top}
      refreshing={refreshing}
    />
  )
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

// The bar and the scroll view come off one hook, which moves the bar by the
// scroll view's own offset. The two paddings are the hook's, added to the
// screen's: the expanded bar is drawn over the top of the scroll view.
function ScrollingScreen({
  opensAt = 0,
  paragraphs = PARAGRAPHS,
  ...props
}: Partial<AppBarProps> & {
  readonly opensAt?: number
  readonly paragraphs?: readonly number[]
}) {
  const theme = useTheme()
  const own = stylesOf(theme)
  const { bar, contentInset, scrollView } = useAppBarCollapse({
    initialOffset: opensAt,
  })
  const padding = theme.spacing.kansoLg
  // Pulled past its top the screen refreshes, its circle under the bar.
  const [refreshing, setRefreshing] = useState(false)
  useEffect(() => {
    if (!refreshing) {
      return undefined
    }
    const done = setTimeout(() => {
      setRefreshing(false)
    }, REFRESH)
    return () => {
      clearTimeout(done)
    }
  }, [refreshing])
  const refresh = useCallback(() => {
    setRefreshing(true)
  }, [])
  // React Native Web's scroll view does not read `contentOffset`.
  const { ref } = scrollView
  useEffect(() => {
    if (Platform.OS === 'web' && opensAt > 0) {
      ref.current?.scrollTo({ animated: false, y: opensAt })
    }
  }, [opensAt, ref])

  return (
    <View style={composeStyles<ViewStyle>(own.frame, styles.screen)}>
      <AppBar
        headline="Headline"
        kicker="Kicker"
        leading={LEADING}
        size="lg"
        subtitle="Supporting line"
        trailing={TRAILING}
        {...props}
        {...bar}
      />
      {/* Focusable, so a keyboard can scroll it: its content holds nothing a
          keyboard can reach otherwise. */}
      <Animated.ScrollView
        {...scrollView}
        contentContainerStyle={composeStyles<ViewStyle>(own.body, {
          paddingBottom: padding + contentInset.bottom,
          paddingTop: padding + contentInset.top,
        })}
        contentOffset={startAt(opensAt)}
        focusable
        refreshControl={refresherAt(contentInset.top, refreshing, refresh)}
        style={styles.scroller}
        testID="scroller"
      >
        {paragraphs.map((index) => (
          <Text key={index} tone="muted">
            Supporting line. Scroll this screen to watch the bar give its height
            back to the content.
          </Text>
        ))}
      </Animated.ScrollView>
    </View>
  )
}

function startAt(y: number) {
  return { x: 0, y }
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

// The one bar that has to be scrolled rather than described: its page head
// leaves with the content, pixel for pixel, and the headline travels with it,
// shrinking on its way, to the title of the top bar. In the web Storybook it
// crosses into the top bar as it goes under it instead. The device Storybook draws a story in a scroll
// view of its own, which a screen scrolling by itself must not sit inside, so
// these opt out of it.
const Collapsing: Story = {
  parameters: { scrolls: true },
  render: () => <ScrollingScreen />,
}

// Links in the page head, on the collapsed bar: the kicker's has gone with the
// head, and of the headline's two only the top bar's can be reached.
const CollapsingLinks: Story = {
  parameters: { scrolls: true },
  render: () => (
    <ScrollingScreen
      headline={LINKED_HEADLINE}
      kicker={PARENT}
      opensAt={400}
      subtitle={undefined}
    />
  ),
}

// A headline of three lines, whose bar is as tall as they are and collapses to
// one line of it, cut at its end.
const CollapsingLongHeadline: Story = {
  parameters: { scrolls: true },
  render: () => (
    <View style={styles.narrow}>
      <ScrollingScreen
        headline="A headline long enough to need three lines of a narrow window"
        kicker={undefined}
        subtitle={undefined}
      />
    </View>
  ),
}

// A headline that holds a figure, which the row would cut: collapsed, the bar
// shows the figure alone, and a screen reader still reads the whole headline.
// The first screen is at its top and the second opens scrolled.
const CollapsedHeadline: Story = {
  parameters: { scrolls: true },
  render: () => (
    <Stack gap="lg" style={styles.phone}>
      {[0, 400].map((opensAt) => (
        <ScrollingScreen
          collapsedHeadline="$1,245.32"
          headline="A headline that holds $1,245.32 overall"
          key={opensAt}
          kicker={undefined}
          opensAt={opensAt}
          subtitle={undefined}
        />
      ))}
    </Stack>
  ),
}

// A short headline in less room than it takes. It is set smaller to stay whole
// in the first screen. In the second, beside a wider button, it does not fit at
// the library's smallest type, so the bar shows the headline, cut at its end,
// and in the third the words given for that.
const CollapsedHeadlineTooWide: Story = {
  parameters: { scrolls: true },
  render: () => (
    <Stack gap="lg" style={styles.phone}>
      {[
        { name: 'smaller', trailing: NARROWING },
        { name: 'headline', trailing: WIDE },
        {
          collapsedHeadlineFallback: 'Overall…',
          name: 'fallback',
          trailing: WIDE,
        },
      ].map(({ name, ...props }) => (
        <ScrollingScreen
          collapsedHeadline="US$ 1,234,567.89"
          headline="Overall it holds US$ 1,234,567.89"
          key={name}
          kicker={undefined}
          opensAt={400}
          subtitle={undefined}
          {...props}
        />
      ))}
    </Stack>
  ),
}

// A button that gives up its label as the bar collapses, for the room the
// headline then has. The first screen is at its top and the second opens
// scrolled; in the third the row has no room for the label at either.
const CollapsingAction: Story = {
  parameters: { scrolls: true },
  render: () => (
    <Stack gap="lg" style={styles.phone}>
      {[
        { opensAt: 0, trailing: ACTION },
        { opensAt: 400, trailing: ACTION },
        { opensAt: 0, trailing: LONG_ACTION },
      ].map((props) => (
        <ScrollingScreen
          collapsedHeadline="US$ 1,234,567.89"
          headline="Overall it holds US$ 1,234,567.89"
          key={`${props.opensAt} ${props.trailing.key}`}
          kicker={undefined}
          subtitle={undefined}
          {...props}
        />
      ))}
    </Stack>
  ),
}

// A headline of two lines and a subtitle under them: the first line becomes the
// title, the second has gone before the bar would cut it, and the subtitle comes
// in where the page's own goes under the bar.
const CollapsingTwoLines: Story = {
  parameters: { scrolls: true },
  render: () => (
    <View style={styles.phone}>
      <ScrollingScreen headline="A headline of two lines" kicker={undefined} />
    </View>
  ),
}

// A headline the page head holds whole and the row does not: what goes past the
// room fades out behind a soft edge on the way, and is an ellipsis at its end.
const CollapsingTooWide: Story = {
  parameters: { scrolls: true },
  render: () => (
    <View style={styles.phone}>
      <ScrollingScreen
        headline="Headline of more"
        kicker={undefined}
        size="md"
        subtitle={undefined}
        trailing={WIDE}
      />
    </View>
  ),
}

// A button that gives up its label beside a headline that travels, which stands
// in the title's place until the label has gone.
const CollapsingHeadlineAction: Story = {
  parameters: { scrolls: true },
  render: () => (
    <View style={styles.phone}>
      <ScrollingScreen kicker={undefined} trailing={ACTION} />
    </View>
  ),
}

// Two screens that open partway through the collapse and rest there, one halfway
// and one where the headline has reached the title's place.
const CollapsingPartway: Story = {
  parameters: { scrolls: true },
  render: () => (
    <Stack gap="lg" style={styles.phone}>
      {[HALFWAY, DOCKED].map((opensAt) => (
        <ScrollingScreen
          key={opensAt}
          kicker={undefined}
          opensAt={opensAt}
          subtitle={undefined}
        />
      ))}
    </Stack>
  ),
}

// The same bar mirrored: Back is on the right, and the headline shrinks towards
// that side and moves left to clear it.
const CollapsingRightToLeft: Story = {
  parameters: { scrolls: true },
  render: () => (
    <View style={styles.mirrored}>
      <ScrollingScreen headline="כותרת" kicker="שורה" subtitle="שורת משנה" />
    </View>
  ),
}

// Type half as large again, as a reader's text size makes it.
const CollapsingLargeText: Story = {
  parameters: { scrolls: true },
  render: () => (
    <ThemeScope theme={LARGE_TEXT}>
      <View style={styles.phone}>
        <ScrollingScreen />
      </View>
    </ThemeScope>
  ),
}

// A screen that opens already scrolled opens on its collapsed bar.
const CollapsingScrolled: Story = {
  parameters: { scrolls: true },
  render: () => <ScrollingScreen opensAt={400} />,
}

// A screen that overflows by less than the page head, which is given the room
// to collapse it whole, so the bar neither stops halfway nor covers content.
const CollapsingShort: Story = {
  parameters: { scrolls: true },
  render: () => <ScrollingScreen paragraphs={SHORT} />,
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

export {
  Centered,
  CollapsedHeadline,
  CollapsedHeadlineTooWide,
  Collapsing,
  CollapsingAction,
  CollapsingHeadlineAction,
  CollapsingLargeText,
  CollapsingLinks,
  CollapsingLongHeadline,
  CollapsingPartway,
  CollapsingRightToLeft,
  CollapsingScrolled,
  CollapsingShort,
  CollapsingTooWide,
  CollapsingTwoLines,
  Default,
  Kicker,
  Large,
  LongHeadline,
  Sizes,
}

export default meta
