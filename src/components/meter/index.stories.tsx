import type { Meta, StoryObj } from '@storybook/react'

import { StyleSheet, View } from 'react-native'

import { Meter } from '.'

const styles = StyleSheet.create({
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

// One segment per item, for a count up to eight. The value reads as the
// count, done out of the total, without a `valueLabel`.
const Segmented: Story = {
  args: {
    maxValue: 4,
    segments: 4,
    value: 2,
  },
}

// A late item is hatched, and the caption says so in words, so neither the
// colour nor the pattern has to carry it alone. The caption describes the
// meter, so a screen reader hears it after the value.
const Late: Story = {
  args: {
    caption: '1 late',
    late: 1,
    maxValue: 4,
    segments: 4,
    value: 2,
    valueLabel: '2 of 4 done',
  },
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
  Default,
  Ink,
  Late,
  LongLabel,
  Negative,
  OnItsOwnScale,
  Positive,
  Segmented,
  Target,
  TargetReached,
  WithoutValue,
}

export default meta
