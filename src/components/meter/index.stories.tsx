import type { Meta, StoryObj } from '@storybook/react'

import { StyleSheet, View } from 'react-native'

import { Meter } from '.'
import { I18nProvider } from '../../i18n/provider'
import { ThemeScope } from '../../theme-scope'
import { atWidth, largeText, rightToLeft } from '../../theming/samples'
import { demoProductThemes } from '../../theming/themes'
import { Stack } from '../stack'

const styles = StyleSheet.create({
  // A meter's half of the row.
  half: {
    flexBasis: '40%',
    flexGrow: 1,
    minWidth: 0,
  },
  // Narrower than the label's one word, so it has to break.
  narrow: {
    width: 200,
  },
})

const BYTES = {
  notation: 'compact',
  style: 'unit',
  unit: 'gigabyte',
} as const

const meta = {
  args: {
    label: 'Label',
    value: 40,
  },
  component: Meter,
  title: 'Components/Meter',
} satisfies Meta<typeof Meter>

type Story = StoryObj<typeof meta>

const Default: Story = {}

const WithoutValue: Story = {
  args: {
    showValue: false,
  },
}

// Kanso's ink fill, for a bar that compares people rather than counting
// towards a goal.
const Ink: Story = {
  args: {
    caption: 'Supporting line',
    tone: 'ink',
  },
}

// Each ranked tone says what it means in words and a glyph as well as in its
// colour.
const Positive: Story = {
  args: {
    caption: 'Within range',
    tone: 'positive',
  },
}

const Negative: Story = {
  args: {
    caption: 'Over the limit',
    tone: 'negative',
    value: 94,
  },
}

// One segment per item, for a count up to eight. The value is drawn as the
// count, done out of the total, and a screen reader hears it in words, "2 of
// 4", without a `valueLabel`.
const Segmented: Story = {
  args: {
    maxValue: 4,
    segments: 4,
    value: 2,
  },
}

// A late item is hatched, and the meter writes "1 late" under it in words,
// so neither the colour nor the pattern has to carry it alone. A screen
// reader hears the same in the value, "2 of 4, 1 late", and not twice.
const Late: Story = {
  args: {
    late: 1,
    maxValue: 4,
    segments: 4,
    value: 2,
  },
}

// The product's own words for what a screen reader hears, beside the same
// figures drawn: "2 of 4 steps, 1 late". Nothing drawn changes.
const OwnWords: Story = {
  args: {
    late: 1,
    maxValue: 4,
    segments: 4,
    value: 2,
    valueText: '2 of 4 steps, 1 late',
  },
}

// A segmented count at each of its states, none done, some, some with one
// late, all, beside a continuous meter, as a summary of a few counts lays
// them out. Shared by the stories that show the same set somewhere else.
function Glance() {
  return (
    <Stack direction="row" gap="lg" wrap>
      <View style={styles.half}>
        <Meter label="First item" maxValue={4} segments={4} value={0} />
      </View>
      <View style={styles.half}>
        <Meter label="Second item" maxValue={4} segments={4} value={2} />
      </View>
      <View style={styles.half}>
        <Meter
          label="Third item"
          late={1}
          maxValue={4}
          segments={4}
          value={2}
        />
      </View>
      <View style={styles.half}>
        <Meter label="Fourth item" maxValue={4} segments={4} value={4} />
      </View>
      <View style={styles.half}>
        <Meter label="Fifth item" value={72} />
      </View>
      <View style={styles.half}>
        <Meter
          label="Sixth item"
          late={2}
          maxValue={6}
          segments={6}
          tone="ink"
          value={3}
        />
      </View>
    </Stack>
  )
}

// The segmented counts at each state, across a tablet's column and a
// phone's.
const Counts: Story = {
  decorators: [atWidth('tablet')],
  render: () => <Glance />,
}

const CountsOnAPhone: Story = {
  decorators: [atWidth('phone')],
  render: () => <Glance />,
}

// Under the sample product colour, which every accent fill takes and the
// hatch and the track do not. Inside a `ThemeScope` rather than pinned
// through the toolbar, so it follows the light and dark schemes as a
// product's screens do.
const ProductColour: Story = {
  decorators: [atWidth('tablet')],
  render: () => (
    <ThemeScope productTheme={demoProductThemes.violet.productTheme}>
      <Glance />
    </ThemeScope>
  ),
}

// Right to left, in Arabic: the segments fill from the right, and the
// library's words, "متأخر واحد", are Arabic's.
const RightToLeft: Story = {
  decorators: [atWidth('tablet'), rightToLeft],
  render: () => (
    <I18nProvider locale="ar-AE">
      <Glance />
    </I18nProvider>
  ),
}

// German's long compound words, in a label with nowhere to break and in the
// library's own words, at a phone's width.
const LongWords: Story = {
  decorators: [atWidth('phone')],
  render: () => (
    <I18nProvider locale="de-DE">
      <Stack direction="row" gap="lg" wrap>
        <View style={styles.half}>
          <Meter
            label="Unterstützungszeilenüberschrift"
            late={1}
            maxValue={4}
            segments={4}
            value={2}
          />
        </View>
        <View style={styles.half}>
          <Meter
            label="Dokumentationsverwaltungsbereich"
            maxValue={8}
            segments={8}
            value={5}
          />
        </View>
      </Stack>
    </I18nProvider>
  ),
}

// At a large text size on a phone: the label breaks inside itself, the
// figures keep their place at the end of the row, and the caption wraps
// rather than being cut off.
const LargeText: Story = {
  decorators: [atWidth('phone'), largeText],
  render: () => <Glance />,
}

// Kanso's thick meter with a marker at the target, for a share against a
// goal. A screen reader hears no marker, so the caption, which describes the
// meter, names the target in words.
const Target: Story = {
  args: {
    caption: 'Target 50%',
    size: 'lg',
    target: 50,
    tone: 'ink',
    value: 64,
  },
}

// A target the value has reached: the marker lies wholly inside the fill's
// end, in the fill's content colour, rather than across it.
const TargetReached: Story = {
  args: {
    caption: 'Target 64%',
    size: 'lg',
    target: 64,
    tone: 'ink',
    value: 64,
  },
}

const OnItsOwnScale: Story = {
  args: {
    formatOptions: BYTES,
    maxValue: 512,
    value: 318,
  },
}

// Its own story because a label with nowhere to break, a file name or a long
// compound, breaks inside itself, and the value keeps its place at the end of
// the row rather than being pushed out of it.
const LongLabel: Story = {
  args: {
    label: 'Unterstützungszeilenüberschrift',
  },
  render: function Render(args) {
    return (
      <View style={styles.narrow}>
        <Meter {...args} />
      </View>
    )
  },
}

export {
  Counts,
  CountsOnAPhone,
  Default,
  Ink,
  LargeText,
  Late,
  LongLabel,
  LongWords,
  Negative,
  OnItsOwnScale,
  OwnWords,
  Positive,
  ProductColour,
  RightToLeft,
  Segmented,
  Target,
  TargetReached,
  WithoutValue,
}

export default meta
